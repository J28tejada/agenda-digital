// Función de servidor (Vercel): recibe una foto (página, nota, recibo…), se la pasa a Gemini
// y devuelve a qué parte de la agenda va cada cosa. La clave de Gemini solo existe aquí.
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { ordenarLectura } from "../src/mapaCampos.js";
import { ESQUEMA, INSTRUCCIONES } from "./_instrucciones.js";

// Se prueban en orden: si uno está saturado o agotó su límite, se pasa al siguiente.
const MODELOS = [
  ...new Set([
    process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    "gemini-helium",
    "gemini-4-hydrogen",
    "gemini-3.8-flash",
  ]),
];
const TIPOS = ["image/jpeg", "image/png", "image/webp"];
const MAX_BASE64 = 4_000_000; // Vercel admite 4.5 MB por petición.

const error = (status, mensaje) => Response.json({ error: mensaje }, { status });

// Devuelve una respuesta de error si la persona no puede usar el lector, o null si puede.
async function comprobarAcceso(request) {
  const url = process.env.VITE_SUPABASE_URL;
  const clave = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !clave) {
    // Sin cuentas solo se permite en tu propio ordenador; publicado, cualquiera gastaría tu clave.
    return process.env.VERCEL ? error(503, "El lector de fotos aún no está configurado.") : null;
  }
  const token = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!token) return error(401, "Inicia sesión para leer fotos.");
  const supabase = createClient(url, clave, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error: fallo } = await supabase.auth.getUser(token);
  if (fallo || !data.user) return error(401, "Tu sesión caducó. Vuelve a iniciar sesión.");
  const { data: permitido, error: falloCupo } = await supabase.rpc("registrar_lectura");
  if (falloCupo) {
    console.error("registrar_lectura", falloCupo.message);
    return error(503, "No se pudo comprobar tu cupo de fotos. Inténtalo de nuevo.");
  }
  return permitido ? null : error(429, "Llegaste al máximo de fotos por hoy. Sigue mañana.");
}

const TOPE = 100_000; // Vercel corta la función a los 120 s (vercel.json).
const esLimiteDiario = (e) => e?.status === 429 && /per day/i.test(`${e.message} ${e.body}`);

async function interpretar(imagen, tipo) {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const leer = (model, timeout_ms) =>
    ai.interactions.create(
      {
        model,
        store: false, // que Google no conserve la foto como historial
        system_instruction: INSTRUCCIONES,
        input: [
          { type: "text", text: "Interpreta esta foto y ubica en la agenda lo que contiene." },
          { type: "image", data: imagen, mime_type: tipo, resolution: "high" },
        ],
        generation_config: { thinking_level: "medium" },
        response_format: { type: "text", mime_type: "application/json", schema: ESQUEMA },
      },
      { timeout_ms, retries: { strategy: "none" } },
    );
  const fin = Date.now() + TOPE;
  let disponibles = MODELOS;
  let ultimo;
  while (disponibles.length) {
    for (const modelo of disponibles) {
      const queda = fin - Date.now();
      if (queda < 8000) throw ultimo;
      try {
        return await leer(modelo, Math.min(40_000, queda));
      } catch (e) {
        console.error("Gemini", modelo, e?.status ?? e?.name);
        // Una petición o una clave mala no se arregla cambiando de modelo.
        if ([400, 401, 403].includes(e?.status)) throw e;
        if (esLimiteDiario(e) || e?.status === 404) {
          disponibles = disponibles.filter((m) => m !== modelo);
        }
        ultimo = e;
      }
    }
    if (disponibles.length) await new Promise((r) => setTimeout(r, 6000));
  }
  throw ultimo;
}

export async function POST(request) {
  let cuerpo;
  try {
    cuerpo = await request.json();
  } catch {
    return error(400, "La foto no llegó bien. Inténtalo de nuevo.");
  }
  const { imagen, tipo } = cuerpo ?? {};
  if (typeof imagen !== "string" || !imagen || !TIPOS.includes(tipo)) {
    return error(400, "Ese archivo no es una foto que pueda leer.");
  }
  if (imagen.length > MAX_BASE64) return error(413, "La foto pesa demasiado.");
  if (!process.env.GEMINI_API_KEY) {
    return error(503, "Falta configurar la clave de Gemini (GEMINI_API_KEY).");
  }
  const sinAcceso = await comprobarAcceso(request);
  if (sinAcceso) return sinAcceso;

  try {
    const lectura = await interpretar(imagen, tipo);
    if (lectura.status !== "completed" || !lectura.output_text) {
      console.error("Gemini terminó con estado", lectura.status);
      return error(502, "No pude terminar de leer la foto. Inténtalo otra vez.");
    }
    return Response.json(ordenarLectura(JSON.parse(lectura.output_text)));
  } catch (e) {
    // Nunca se registra la foto ni el texto leído.
    console.error("Lectura fallida:", e?.status ?? "", e?.name);
    if (esLimiteDiario(e)) {
      return error(429, "Se acabaron las lecturas de hoy del plan de Gemini. Prueba mañana.");
    }
    if (e?.status === 429) {
      return error(
        429,
        "Gemini está al límite de lecturas por minuto. Espera un momento y reintenta.",
      );
    }
    if (e?.status === 401 || e?.status === 403) {
      return error(503, "Gemini rechazó la clave. Revisa GEMINI_API_KEY.");
    }
    if (!e?.status || e.status >= 500) {
      return error(503, "Gemini está saturado en este momento. Reintenta en unos minutos.");
    }
    return error(502, "No pude leer la foto ahora. Inténtalo otra vez.");
  }
}
