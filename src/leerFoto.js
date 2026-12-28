// Prepara la foto en el dispositivo y la envía al lector (api/leer-pagina.js).
import { supabase } from "./storage";

const LADO_MAXIMO = 2400;
const MAX_BASE64 = 3_900_000;

async function prepararFoto(archivo) {
  let imagen;
  try {
    imagen = await createImageBitmap(archivo);
  } catch {
    throw new Error("No puedo abrir ese archivo. Prueba con una foto en JPG o PNG.");
  }
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  lienzo.getContext("2d").drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close();
  for (const calidad of [0.88, 0.75, 0.6]) {
    const url = lienzo.toDataURL("image/jpeg", calidad);
    if (url.length <= MAX_BASE64) return url;
  }
  throw new Error("La foto pesa demasiado. Acércate más a una sola página.");
}

export async function leerFoto(archivo, alPreparar) {
  const url = await prepararFoto(archivo);
  alPreparar(url);
  const headers = { "Content-Type": "application/json" };
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  let respuesta, datos;
  try {
    respuesta = await fetch("/api/leer-pagina", {
      method: "POST",
      headers,
      body: JSON.stringify({ imagen: url.slice(url.indexOf(",") + 1), tipo: "image/jpeg" }),
    });
    datos = await respuesta.json();
  } catch {
    throw new Error("No pude conectar con el lector de fotos. Revisa tu conexión.");
  }
  if (!respuesta.ok) throw new Error(datos.error || "No pude leer la foto ahora.");
  return datos;
}
