// Función de servidor (Vercel): recibe una foto (página, nota, recibo…), se la pasa a Gemini
// y devuelve a qué parte de la agenda va cada cosa. La clave de Gemini solo existe aquí.
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { ordenarLectura } from "../src/mapaCampos.js";
import { ESQUEMA, INSTRUCCIONES } from "./_instrucciones.js";

// Si el primero está saturado o llegó a su límite por minuto, se usa el segundo.
const MODELOS = [process.env.GEMINI_MODEL || "gemini-helium", "gemini-3.8-flash"];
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

const TOPE = 108_000; // Vercel corta la función a los 120 s (vercel.json).
const esperar = (timeout_ms, maxElapsedTime) => ({
  timeout_ms,
  retries: {
    strategy: "backoff",
    backoff: { initialInterval: 3000, maxInterval: 12_000, exponent: 1.3, maxElapsedTime },
  },
});

async function interpretar(imagen, tipo) {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const leer = (model, opciones) =>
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
      opciones,
    );
  const inicio = Date.now();
  try {
    return await leer(MODELOS[0], esperar(48_000, 2000));
  } catch (e) {
    // Un 4xx distinto de 429 es un problema de la petición o de la clave: otro modelo no lo arregla.
    if (e?.status >= 400 && e.status < 500 && e.status !== 429) throw e;
    console.error("Gemini", MODELOS[0], e?.status ?? e?.name, "→", MODELOS[1]);
    const queda = TOPE - (Date.now() - inicio);
    const lectura = Math.min(45_000, queda);
    return await leer(MODELOS[1], esperar(lectura, Math.max(0, queda - lectura - 12_000)));
  }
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
    console.error("Gemini", e?.status ?? "", e?.name);
    if (e?.status === 429) {
      if (/per day/i.test(`${e.message} ${e.body}`)) {
        return error(429, "Se acabaron las lecturas de hoy del plan de Gemini. Prueba mañana.");
      }
      return error(
        429,
        "Gemini está al límite de lecturas por minuto. Espera un momento y reintenta.",
      );
    }
    if (e?.status === 401 || e?.status === 403) {
      return error(503, "Gemini rechazó la clave. Revisa GEMINI_API_KEY.");
    }
    if (e?.status === 503) {
      return error(503, "Gemini está saturado en este momento. Reintenta en unos minutos.");
    }
    return error(502, "No pude leer la foto ahora. Inténtalo otra vez.");
  }
}
