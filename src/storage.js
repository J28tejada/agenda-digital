// Guardado del planner. Con Supabase configurado, cada persona guarda en su cuenta;
// sin configurar, todo queda en este navegador (localStorage).
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const clave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase = url && clave ? createClient(url, clave) : null;

const PREFIJO = "you-set-the-limits:";
const leer = (coleccion) => JSON.parse(localStorage.getItem(PREFIJO + coleccion) || "[]");
const escribir = (coleccion, registros) =>
  localStorage.setItem(PREFIJO + coleccion, JSON.stringify(registros));

const comprobar = ({ data, error }) => {
  if (error) throw error;
  return data;
};

export async function cargarValores() {
  if (supabase) {
    const fila = comprobar(await supabase.from("planner_valores").select("valores").maybeSingle());
    return fila?.valores ?? null;
  }
  return leer("planner-values")[0]?.value?.values ?? null;
}

// Recibe solo los campos que cambiaron.
export async function guardarValores(cambios) {
  if (supabase) {
    comprobar(await supabase.rpc("guardar_valores", { cambios }));
    return;
  }
  const values = { ...leer("planner-values")[0]?.value?.values, ...cambios };
  escribir("planner-values", [{ id: "planner-main-v1", value: { values } }]);
}

export async function listarEntradas() {
  if (supabase) {
    const filas = comprobar(
      await supabase
        .from("puente_entradas")
        .select("id, datos")
        .order("creado", { ascending: false }),
    );
    return filas.map((f) => ({ id: f.id, value: f.datos }));
  }
  return leer("puente-entries");
}

export async function crearEntrada(id, value) {
  if (supabase) {
    comprobar(await supabase.from("puente_entradas").insert({ id, datos: value }));
    return;
  }
  escribir("puente-entries", [{ id, value }, ...leer("puente-entries")]);
}

export async function actualizarEntrada(id, value) {
  if (supabase) {
    comprobar(await supabase.from("puente_entradas").update({ datos: value }).eq("id", id));
    return;
  }
  escribir(
    "puente-entries",
    leer("puente-entries").map((r) => (r.id === id ? { id, value } : r)),
  );
}

export async function borrarEntrada(id) {
  if (supabase) {
    comprobar(await supabase.from("puente_entradas").delete().eq("id", id));
    return;
  }
  escribir(
    "puente-entries",
    leer("puente-entries").filter((r) => r.id !== id),
  );
}
