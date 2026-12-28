// Une lo que se leyó en las fotos con lo que ya hay en el planner.
import { leerMonto } from "./detectar.js";
import { CATEGORIAS, claveDe, PAGINAS } from "./mapaCampos.js";

export const vacio = (v) => v === undefined || v === null || v === "" || v === false;
const norma = (v) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const PARTES_TRACKER = ["date", "concept", "amt", "cat"];
const claveTracker = (mes, parte, fila) => `m${mes}-track-${parte}${fila}`;

function ultimaFilaTracker(valores, mes) {
  const patron = new RegExp(`^m${mes}-track-(?:date|concept|amt|cat)(\\d+)$`);
  return Math.max(
    -1,
    ...Object.keys(valores).map((k) =>
      vacio(valores[k]) ? -1 : Number(patron.exec(k)?.[1] ?? -1),
    ),
  );
}

// El tracker muestra al menos 6 filas y siempre deja una libre al final.
export const filasTracker = (valores, mes) => Math.max(6, ultimaFilaTracker(valores, mes) + 2);

const filaTrackerLibre = (valores, mes) => {
  let fila = 0;
  while (PARTES_TRACKER.some((p) => !vacio(valores[claveTracker(mes, p, fila)]))) fila++;
  return fila;
};

// Busca sitio en el tracker de su mes para cada gasto: devuelve la fila y lo que se escribe.
export function anotarEnTracker(gastos, valores) {
  const todo = { ...valores };
  return gastos.map((g) => {
    const fila = filaTrackerLibre(todo, g.mes);
    const cambios = Object.fromEntries(
      Object.entries({
        date: g.dia ? String(g.dia) : "",
        concept: g.concepto,
        amt: g.monto,
        cat: g.categoria,
      }).map(([parte, v]) => [claveTracker(g.mes, parte, fila), v]),
    );
    Object.assign(todo, cambios);
    return { fila, cambios };
  });
}

// Los gastos guardados antes de que existiera esta conexión no tienen fila en el tracker: les busca
// la que ya habla de ellos o les abre una. Devuelve las filas asignadas y lo que hay que escribir.
export function completarTracker(entradas, valores) {
  const todo = { ...valores };
  const cambios = {};
  const usadas = new Set(entradas.map((e) => `${e.month}|${e.fila}`));
  const conFila = new Map();
  // De la más antigua a la más nueva, para que queden en orden.
  for (const e of [...entradas].reverse()) {
    if (e.type !== "Gasto" || Number.isInteger(e.fila)) continue;
    const yaAnotada = Array.from({ length: filasTracker(todo, e.month) }, (_, n) => n).find(
      (n) =>
        !usadas.has(`${e.month}|${n}`) &&
        leerMonto(todo[claveTracker(e.month, "amt", n)]) === e.amount &&
        norma(todo[claveTracker(e.month, "concept", n)]) === norma(e.note),
    );
    let fila = yaAnotada;
    if (fila === undefined) {
      const dia = /^2027-(\d\d)-(\d\d)/.exec(e.date);
      const [nueva] = anotarEnTracker(
        [
          {
            mes: e.month,
            dia: dia && Number(dia[1]) === e.month + 1 ? Number(dia[2]) : null,
            concepto: e.note,
            monto: String(e.amount),
            categoria: e.category,
          },
        ],
        todo,
      );
      fila = nueva.fila;
      Object.assign(todo, nueva.cambios);
      Object.assign(cambios, nueva.cambios);
    }
    usadas.add(`${e.month}|${fila}`);
    conFila.set(e.id, fila);
  }
  return { cambios, conFila };
}

// Al borrar una polaroid, vacía su fila del tracker y dice cuánto deja de contar en el Balance.
// Si ahí ya hay otro gasto, o la fila se vació a mano, no hay nada que quitar.
export function quitarDelTracker(entrada, valores) {
  const valor = (parte) => valores[claveTracker(entrada.month, parte, entrada.fila)];
  const monto = leerMonto(valor("amt"));
  const esLaMisma = norma(valor("concept")) === norma(entrada.note) || monto === entrada.amount;
  if (monto === 0 || !esLaMisma) return { cambios: {}, monto: 0 };
  return {
    cambios: Object.fromEntries(
      PARTES_TRACKER.map((p) => [claveTracker(entrada.month, p, entrada.fila), ""]),
    ),
    monto,
  };
}

const centavos = (n) => Math.round(n * 100) / 100;

// Lo que suman o restan al Balance de cada mes unos cambios en los montos del tracker.
export function diferenciaTracker(cambios, valores) {
  const porMes = {};
  for (const [clave, v] of Object.entries(cambios)) {
    const mes = /^m(\d+)-track-amt\d+$/.exec(clave)?.[1];
    if (mes === undefined) continue;
    porMes[mes] = centavos((porMes[mes] ?? 0) + leerMonto(v) - leerMonto(valores[clave]));
  }
  return porMes;
}

// Todos los gastos del año salen del tracker, vengan de una foto, del Puente o escritos a mano.
export function resumenTracker(valores) {
  const porMes = Array(12).fill(0);
  const porCategoria = Object.fromEntries(CATEGORIAS.map((c) => [c, 0]));
  for (const [clave, v] of Object.entries(valores)) {
    const [, mes, fila] = /^m(\d+)-track-amt(\d+)$/.exec(clave) ?? [];
    const monto = mes === undefined ? 0 : leerMonto(v);
    if (!monto || !(mes in porMes)) continue;
    const escrita = norma(valores[claveTracker(mes, "cat", fila)]);
    const categoria = CATEGORIAS.find((c) => norma(c) === escrita) ?? "Otro";
    porMes[mes] = centavos(porMes[mes] + monto);
    porCategoria[categoria] = centavos(porCategoria[categoria] + monto);
  }
  return { porMes, porCategoria };
}

const defDe = (p, campo) => PAGINAS[p.pagina].campos.find((d) => d.id === campo);
const sinMes = (p) => PAGINAS[p.pagina].porMes && p.mes === null;

// Lo interpretado de una nota suelta no trae número de fila: se le busca la que ya habla de lo
// mismo o, si no hay, la primera libre. Las páginas de la agenda conservan su fila, salvo los
// gastos del tracker, que se suman a los que ya haya.
// Devuelve, para cada página, una función que dice a qué campo va cada cosa.
function asignarFilas(paginas, valores) {
  const zonas = new Map();
  const zona = (p, grupo) => {
    const k = `${p.pagina}|${p.mes}|${grupo}`;
    if (!zonas.has(k)) zonas.set(k, new Map());
    return zonas.get(k); // fila usada → { nombre de lo que lleva, página de donde viene }
  };
  for (const p of paginas) {
    if (p.interpretada) continue;
    for (const c of p.campos) {
      const d = defDe(p, c.campo);
      if (d.grupo && d.grupo !== "gasto") zona(p, d.grupo).set(d.fila, { nombre: "", p });
    }
  }
  return paginas.map((p) => {
    const destino = new Map();
    for (const c of sinMes(p) ? [] : p.campos) {
      const d = defDe(p, c.campo);
      if (!p.interpretada && d.grupo !== "gasto") continue;
      const leida = `${d.grupo}${d.fila}`;
      if (!d.grupo || destino.has(leida)) continue;
      const delGrupo = PAGINAS[p.pagina].campos.filter((x) => x.grupo === d.grupo);
      const filas = [...new Set(delGrupo.map((x) => x.fila))];
      const esGasto = d.grupo === "gasto";
      // Un gasto es el mismo si coinciden día, concepto y monto; una deuda o meta, si coincide su nombre.
      const partes = delGrupo.filter(
        (x) => x.fila === d.fila && (esGasto ? x.parte !== "-categoria" : x.nombra),
      );
      const identidad = (valorDe) => {
        const v = partes.map((x) => {
          const crudo = valorDe(x);
          if (x.tipo === "dinero") return leerMonto(crudo);
          // "3", "03" y "3/3" son el mismo día.
          return x.parte === "-fecha" ? Number(norma(crudo).match(/\d+/)?.[0] ?? 0) : norma(crudo);
        });
        return v.some(Boolean) ? v.join("|") : "";
      };
      const nombre = identidad((x) => p.campos.find((y) => y.campo === x.id)?.valor);
      const guardado = (n) =>
        identidad(
          (x) =>
            valores[
              claveDe(
                delGrupo.find((y) => y.fila === n && y.parte === x.parte),
                p.mes,
              )
            ],
        );
      const usadas = zona(p, d.grupo);
      const mismoNombre = (n) => {
        const uso = usadas.get(n);
        // Dos gastos iguales en la misma hoja son dos gastos.
        if (uso) return uso.nombre === nombre && !(esGasto && uso.p === p);
        return guardado(n) === nombre;
      };
      const libre = (n) =>
        !usadas.has(n) && delGrupo.every((x) => x.fila !== n || vacio(valores[claveDe(x, p.mes)]));
      const fila = (nombre && filas.find(mismoNombre)) || filas.find(libre) || d.fila;
      usadas.set(fila, { nombre, p });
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
  const igual =
    !vacio(actual) &&
    (def.tipo === "dinero"
      ? leerMonto(actual) === leerMonto(fila.valor)
      : norma(actual) === norma(nuevo));
  const distinto = !vacio(actual) && !igual;
  const yaEsta = igual || Boolean(def.acumula && distinto && norma(actual).includes(norma(nuevo)));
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

const estaEnTracker = (m, cantidad, valores) =>
  m.tipo === "Gasto" &&
  m.mes !== null &&
  Array.from({ length: filasTracker(valores, m.mes) }).some(
    (_, n) =>
      leerMonto(valores[claveTracker(m.mes, "amt", n)]) === cantidad &&
      norma(valores[claveTracker(m.mes, "concept", n)]) === norma(m.concepto),
  );

function prepararMovimiento(m, foto, valores, entradas, vistos) {
  const cantidad = leerMonto(m.monto);
  const id = firma(m.tipo, cantidad, m.mes, m.concepto);
  const yaGuardado = entradas.some((e) => firma(e.type, e.amount, e.month, e.note) === id);
  const enOtraFoto = vistos.has(id) && vistos.get(id) !== foto.id;
  if (!vistos.has(id)) vistos.set(id, foto.id);
  const enTracker = cantidad > 0 && estaEnTracker(m, cantidad, valores);
  const duplicado = yaGuardado ? "guardado" : enTracker ? "tracker" : enOtraFoto ? "foto" : null;
  const otraMoneda = m.moneda !== "RD$";
  return {
    ...m,
    cantidad,
    otraMoneda,
    duplicado,
    incluir: cantidad > 0 && (m.incluir ?? (!otraMoneda && !duplicado)),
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
    movimientos: f.movimientos.map((m) => prepararMovimiento(m, f, valores, entradas, vistos)),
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
