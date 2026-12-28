// Une lo que se leyó en las fotos con lo que ya hay en el planner.
import { leerMonto } from "./detectar.js";
import { claveDe, PAGINAS } from "./mapaCampos.js";

export const vacio = (v) => v === undefined || v === null || v === "" || v === false;
const norma = (v) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const defDe = (p, campo) => PAGINAS[p.pagina].campos.find((d) => d.id === campo);
const sinMes = (p) => PAGINAS[p.pagina].porMes && p.mes === null;

// Lo interpretado de una nota suelta no trae número de fila: se le busca la que ya habla de lo
// mismo o, si no hay, la primera libre. Las páginas de la agenda conservan su fila.
// Devuelve, para cada página, una función que dice a qué campo va cada cosa.
function asignarFilas(paginas, valores) {
  const zonas = new Map();
  const zona = (p, grupo) => {
    const k = `${p.pagina}|${p.mes}|${grupo}`;
    if (!zonas.has(k)) zonas.set(k, new Map());
    return zonas.get(k); // fila usada → nombre de lo que lleva
  };
  for (const p of paginas) {
    if (p.interpretada) continue;
    for (const c of p.campos) {
      const d = defDe(p, c.campo);
      if (d.grupo) zona(p, d.grupo).set(d.fila, "");
    }
  }
  return paginas.map((p) => {
    const destino = new Map();
    for (const c of p.interpretada && !sinMes(p) ? p.campos : []) {
      const d = defDe(p, c.campo);
      const leida = `${d.grupo}${d.fila}`;
      if (!d.grupo || destino.has(leida)) continue;
      const delGrupo = PAGINAS[p.pagina].campos.filter((x) => x.grupo === d.grupo);
      const filas = [...new Set(delGrupo.map((x) => x.fila))];
      const nombreDe = (n) => delGrupo.find((x) => x.fila === n && x.nombra);
      const nombre = norma(p.campos.find((x) => x.campo === nombreDe(d.fila)?.id)?.valor);
      const usadas = zona(p, d.grupo);
      const mismoNombre = (n) =>
        usadas.get(n) === nombre || norma(valores[claveDe(nombreDe(n), p.mes)]) === nombre;
      const libre = (n) =>
        !usadas.has(n) && delGrupo.every((x) => x.fila !== n || vacio(valores[claveDe(x, p.mes)]));
      const fila = (nombre && filas.find(mismoNombre)) || filas.find(libre) || d.fila;
      usadas.set(fila, nombre);
      destino.set(leida, fila);
    }
    return (campo) => {
      const d = defDe(p, campo);
      const fila = destino.get(`${d.grupo}${d.fila}`) ?? d.fila;
      if (fila === d.fila) return d;
      return PAGINAS[p.pagina].campos.find(
        (x) => x.grupo === d.grupo && x.fila === fila && x.parte === d.parte,
      );
    };
  });
}

function prepararFila(fila, def, pagina, valores) {
  const clave = sinMes(pagina) ? null : claveDe(def, pagina.mes);
  const nuevo = def.tipo === "casilla" ? true : fila.valor.trim();
  const actual = clave ? valores[clave] : undefined;
  const distinto = !vacio(actual) && actual !== nuevo;
  const yaEsta = Boolean(def.acumula && distinto && norma(actual).includes(norma(nuevo)));
  const anade = Boolean(def.acumula && distinto && !yaEsta);
  const conflicto = distinto && !yaEsta && !anade;
  // Una cifra que la app no entiende contaría como 0: no se marca hasta corregirla.
  const ilegible =
    def.tipo === "dinero" && leerMonto(fila.valor) === 0 && !/^[\s0.,]*$/.test(fila.valor);
  return {
    ...fila,
    def,
    clave,
    // Dos notas distintas para el mismo campo se juntan; en lo demás solo cabe un valor.
    unico: clave && (def.acumula ? `${clave}|${norma(nuevo)}` : clave),
    nuevo,
    actual,
    yaEsta,
    anade,
    conflicto,
    ilegible,
    incluir: fila.incluir ?? (!conflicto && !ilegible && !yaEsta),
  };
}

// Si dos fotos traen el mismo campo, solo una puede quedar marcada:
// la que eligió la persona o, si no eligió, la primera.
function resolverRepetidos(filas) {
  const grupos = new Map();
  for (const f of filas) {
    if (f.unico) grupos.set(f.unico, [...(grupos.get(f.unico) ?? []), f]);
  }
  for (const grupo of grupos.values()) {
    if (grupo.length < 2) continue;
    const elegida = grupo.find((f) => f.manual === true) ?? grupo.find((f) => f.incluir);
    for (const f of grupo) {
      f.repetido = grupo.find((g) => g !== f && g.nuevo !== f.nuevo) ?? grupo.find((g) => g !== f);
      f.incluir = f === elegida;
    }
  }
}

const firma = (tipo, monto, mes, concepto) => `${tipo}|${monto}|${mes}|${norma(concepto)}`;

function prepararMovimiento(m, foto, entradas, vistos) {
  const cantidad = leerMonto(m.monto);
  const id = firma(m.tipo, cantidad, m.mes, m.concepto);
  const yaGuardado = entradas.some((e) => firma(e.type, e.amount, e.month, e.note) === id);
  const enOtraFoto = vistos.has(id) && vistos.get(id) !== foto.id;
  if (!vistos.has(id)) vistos.set(id, foto.id);
  const otraMoneda = m.moneda !== "RD$";
  return {
    ...m,
    cantidad,
    otraMoneda,
    duplicado: yaGuardado ? "guardado" : enOtraFoto ? "foto" : null,
    incluir: cantidad > 0 && (m.incluir ?? (!otraMoneda && !yaGuardado && !enOtraFoto)),
  };
}

export function prepararLectura(fotos, valores, entradas) {
  const campoFinal = asignarFilas(
    fotos.flatMap((f) => f.paginas),
    valores,
  );
  const vistos = new Map();
  let n = 0;
  const listas = fotos.map((f) => ({
    ...f,
    paginas: f.paginas.map((p) => {
      const def = campoFinal[n++];
      return {
        ...p,
        info: PAGINAS[p.pagina],
        filas: p.campos.map((c) => prepararFila(c, def(c.campo), p, valores)),
      };
    }),
    movimientos: f.movimientos.map((m) => prepararMovimiento(m, f, entradas, vistos)),
  }));
  resolverRepetidos(listas.flatMap((f) => f.paginas).flatMap((p) => p.filas));
  return listas;
}

// Qué se escribe en cada campo a partir de las filas marcadas.
export function cambiosDe(filas) {
  const cambios = {};
  for (const f of filas) {
    const base = f.def.acumula ? (cambios[f.clave] ?? (f.anade ? f.actual : "")) : "";
    cambios[f.clave] = base ? `${base}\n${f.nuevo}` : f.nuevo;
  }
  return cambios;
}

export const claveBalance = (tipo, mes) => `m${mes}-${tipo === "Ingreso" ? "bal-in" : "bal-out"}`;
