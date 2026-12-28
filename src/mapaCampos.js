// Mapa entre las páginas de la agenda física y los campos de la app.
// Lo usan el lector de fotos (api/leer-pagina.js) y la pantalla de revisión.
// En "clave", # se cambia por el número de mes (0 = enero).

const c = (id, nombre, clave, tipo = "texto") => ({ id, nombre, clave, tipo });
const dinero = (id, nombre, clave) => c(id, nombre, clave, "dinero");
const casilla = (id, nombre, clave) => c(id, nombre, clave, "casilla");
// Notas largas: lo nuevo se añade a lo que ya había en vez de reemplazarlo.
const nota = (id, nombre, clave) => ({ ...c(id, nombre, clave), acumula: true });
const repetir = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1, i)).flat();
// Filas intercambiables (deudas, metas…): algo suelto puede ir a la primera que esté libre.
const enFila = (grupo, fila, campos) =>
  campos.map((d) => {
    const parte = d.id.slice(`${grupo}${fila}`.length);
    // "nombra": el campo que identifica la fila, como el nombre de la deuda.
    return { ...d, grupo, fila, parte, nombra: ["", "-nombre", "-concepto"].includes(parte) };
  });

export const CATEGORIAS = [
  "Comida",
  "Transporte",
  "Casa",
  "Belleza",
  "Gustitos",
  "Deudas",
  "Ocio",
  "Sueldo",
  "Otro",
];

export const PAGINAS = {
  contraportada: {
    nombre: "Contraportada",
    seccion: "contra",
    campos: [c("nombre", "Nombre de la dueña", "owner-name")],
  },
  "metas-del-ano": {
    nombre: "Metas del año",
    seccion: "metas",
    campos: [
      c("ganar", "¿Cuánto quiero ganar?", "goal-earn"),
      c("ganar-paso", "Ganar · mi primer paso", "goal-earn-step"),
      c("ahorrar", "¿Cuánto quiero ahorrar?", "goal-save"),
      c("ahorrar-paso", "Ahorrar · mi primer paso", "goal-save-step"),
      c("deuda", "¿Deuda que quiero pagar?", "goal-debt"),
      c("deuda-paso", "Deuda · mi primer paso", "goal-debt-step"),
    ],
  },
  "5-goals": {
    nombre: "5 Goals",
    seccion: "goals",
    campos: repetir(5, (n, i) =>
      enFila("meta", n, [
        c(`meta${n}`, `Meta ${n}`, `goal5-${i}-title`),
        c(`meta${n}-compra`, `Meta ${n} · compra importante`, `goal5-${i}-buy`),
        c(`meta${n}-acciones`, `Meta ${n} · acciones para lograrlo`, `goal5-${i}-actions`),
        c(`meta${n}-fecha`, `Meta ${n} · fecha`, `goal5-${i}-date`),
      ]),
    ),
  },
  "mapa-financiero": {
    nombre: "Mapa financiero",
    seccion: "mapa",
    campos: ["enero", "julio", "diciembre"].flatMap((m) => [
      dinero(`${m}-activos`, `${m} · activos`, `map-${m}-a`),
      dinero(`${m}-pasivos`, `${m} · pasivos`, `map-${m}-p`),
      nota(`${m}-nota`, `${m} · qué observo`, `map-${m}-note`),
    ]),
  },
  deudas: {
    nombre: "Control de deudas",
    seccion: "deudas",
    campos: repetir(10, (n, i) =>
      enFila("deuda", n, [
        c(`deuda${n}-nombre`, `Fila ${n} · deuda`, `debt-${i}-name`),
        dinero(`deuda${n}-total`, `Fila ${n} · monto total`, `debt-${i}-total`),
        dinero(`deuda${n}-pago`, `Fila ${n} · pago mensual`, `debt-${i}-pay`),
        c(`deuda${n}-fecha`, `Fila ${n} · fecha libertad`, `debt-${i}-date`),
        casilla(`deuda${n}-pagada`, `Fila ${n} · pagada`, `debt-${i}-done`),
      ]),
    ),
  },
  "metas-de-ahorro": {
    nombre: "Metas de ahorro",
    seccion: "metas-ahorro",
    campos: [
      dinero("emergencia-meta", "Fondo de emergencia · meta", "save-emerg-meta"),
      dinero("emergencia-ahorrado", "Fondo de emergencia · ahorrado", "save-emerg-saved"),
      dinero("viajes-meta", "Viajes o gustos · meta", "save-vac-meta"),
      dinero("viajes-ahorrado", "Viajes o gustos · ahorrado", "save-vac-saved"),
      dinero("invertir-meta", "Dólares para invertir · meta", "save-invert-meta"),
      dinero("invertir-ahorrado", "Dólares para invertir · ahorrado", "save-invert-saved"),
    ],
  },
  "portada-del-mes": {
    nombre: "Portada del mes",
    seccion: "meses",
    pestana: "portada",
    porMes: true,
    campos: [
      nota("reto-nota", "¿Cómo me fue con el reto?", "m#-reto-note"),
      casilla("reto-cumplido", "Cumplí mi reto", "m#-reto-done"),
    ],
  },
  calendario: {
    nombre: "Calendario",
    seccion: "meses",
    pestana: "calendario",
    porMes: true,
    campos: repetir(31, (n) => [nota(`dia${n}`, `Día ${n}`, `cal-#-${n}`)]),
  },
  presupuesto: {
    nombre: "Presupuesto",
    seccion: "meses",
    pestana: "presupuesto",
    porMes: true,
    campos: [
      dinero("ingresos", "Ingresos", "m#-in"),
      dinero("gastos-fijos", "Gastos fijos", "m#-fixed"),
      dinero("ahorro", "Ahorro", "m#-save"),
      dinero("gastos-variables", "Gastos variables", "m#-var"),
      nota("ajuste", "Ajuste que haré el próximo mes", "m#-budget-note"),
    ],
  },
  "tracker-de-gastos": {
    nombre: "Tracker de gastos",
    seccion: "meses",
    pestana: "tracker",
    porMes: true,
    campos: repetir(6, (n, i) =>
      enFila("gasto", n, [
        c(`gasto${n}-fecha`, `Fila ${n} · fecha`, `m#-track-date${i}`),
        c(`gasto${n}-concepto`, `Fila ${n} · concepto`, `m#-track-concept${i}`),
        dinero(`gasto${n}-monto`, `Fila ${n} · monto`, `m#-track-amt${i}`),
        c(`gasto${n}-categoria`, `Fila ${n} · categoría`, `m#-track-cat${i}`),
      ]),
    ),
  },
  balance: {
    nombre: "Balance",
    seccion: "meses",
    pestana: "balance",
    porMes: true,
    campos: [
      dinero("total-ingresos", "Total ingresos", "m#-bal-in"),
      dinero("total-gastos", "Total gastos", "m#-bal-out"),
      dinero("total-ahorro", "Total ahorro", "m#-bal-save"),
      nota("aprendizaje", "Mi aprendizaje del mes", "m#-bal-note"),
    ],
  },
  desahogo: {
    nombre: "Desahogo",
    seccion: "meses",
    pestana: "desahogo",
    porMes: true,
    campos: [nota("texto", "Mi desahogo financiero", "m#-journal")],
  },
  gratitud: {
    nombre: "Gratitud",
    seccion: "meses",
    pestana: "gratitud",
    porMes: true,
    campos: [
      ...repetir(3, (n, i) =>
        enFila("gratitud", n, [c(`gratitud${n}`, `Agradecimiento ${n}`, `m#-grat-${i}`)]),
      ),
      ...repetir(3, (n, i) => [nota(`hoja${n}`, `Hoja de líneas ${n}`, `m#-lines-${i}`)]),
    ],
  },
  "cierre-anual": {
    nombre: "Mi cierre escrito",
    seccion: "cierre",
    campos: [
      dinero("ingresos", "Total ingresos del año", "annual-in"),
      dinero("gastos", "Total gastos del año", "annual-out"),
      dinero("ahorro", "Total ahorro del año", "annual-save"),
      dinero("deudas-saldadas", "Deudas saldadas en el año", "annual-debt"),
      dinero("patrimonio", "Patrimonio final", "annual-pat"),
      c("palabra", "Mi palabra del 2028", "annual-word"),
      nota("categoria-a-bajar", "¿Qué categoría quiero bajar?", "annual-cat-note"),
      nota("carta", "Carta para mi yo del próximo año", "annual-letter"),
    ],
  },
};

export const claveDe = (campo, mes) => campo.clave.replace("#", String(mes));

// Convierte la respuesta de la IA en algo seguro de mostrar: solo páginas y campos que existen.
// Lo que no encaja no se pierde: pasa a "sinUbicar" para que la persona lo vea.
export function ordenarLectura(datos) {
  const lista = (v) => (Array.isArray(v) ? v : []);
  const limpio = (v) => String(v ?? "").trim();
  const mesDe = (m) => (Number.isInteger(m) && m >= 1 && m <= 12 ? m - 1 : null);
  const sinUbicar = lista(datos?.sin_ubicar).map(limpio).filter(Boolean);

  const paginas = [];
  for (const p of lista(datos?.paginas)) {
    const pagina = Object.hasOwn(PAGINAS, p?.pagina) ? PAGINAS[p.pagina] : null;
    const campos = new Map();
    for (const { campo, valor, original, seguro } of lista(p?.campos)) {
      const texto = limpio(valor);
      if (!texto) continue;
      const def = pagina?.campos.find((d) => d.id === campo);
      if (!def) {
        sinUbicar.push(texto);
        continue;
      }
      const previo = campos.get(campo);
      campos.set(campo, {
        campo,
        valor: previo ? `${previo.valor}\n${texto}` : texto,
        original: [previo?.original, limpio(original) === texto ? "" : limpio(original)]
          .filter(Boolean)
          .join(" / "),
        seguro: seguro === true && !previo,
      });
    }
    if (!campos.size) continue;
    paginas.push({
      pagina: p.pagina,
      interpretada: p.es_pagina_de_la_agenda !== true,
      mes: pagina.porMes ? mesDe(p.mes) : null,
      campos: [...campos.values()],
    });
  }

  const movimientos = [];
  for (const m of lista(datos?.movimientos)) {
    const monto = limpio(m?.monto);
    const concepto = limpio(m?.concepto);
    if (!monto && !concepto) continue;
    movimientos.push({
      tipo: m.tipo === "Ingreso" ? "Ingreso" : "Gasto",
      concepto,
      monto,
      moneda: limpio(m.moneda) || "RD$",
      categoria: CATEGORIAS.includes(m.categoria) ? m.categoria : "Otro",
      dia: Number.isInteger(m.dia) && m.dia >= 1 && m.dia <= 31 ? m.dia : null,
      mes: mesDe(m.mes),
      original: limpio(m.original),
      seguro: m.seguro === true,
    });
  }
  return { paginas, movimientos, sinUbicar };
}
