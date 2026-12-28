// Mapa entre las páginas de la agenda física y los campos de la app.
// Lo usan el lector de fotos (api/leer-pagina.js) y la pantalla de revisión.
// En "clave", # se cambia por el número de mes (0 = enero).

const c = (id, nombre, clave, tipo = "texto") => ({ id, nombre, clave, tipo });
const dinero = (id, nombre, clave) => c(id, nombre, clave, "dinero");
const casilla = (id, nombre, clave) => c(id, nombre, clave, "casilla");
const repetir = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1, i)).flat();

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
    campos: repetir(5, (n, i) => [
      c(`meta${n}`, `Meta ${n}`, `goal5-${i}-title`),
      c(`meta${n}-compra`, `Meta ${n} · compra importante`, `goal5-${i}-buy`),
      c(`meta${n}-acciones`, `Meta ${n} · acciones para lograrlo`, `goal5-${i}-actions`),
      c(`meta${n}-fecha`, `Meta ${n} · fecha`, `goal5-${i}-date`),
    ]),
  },
  "mapa-financiero": {
    nombre: "Mapa financiero",
    seccion: "mapa",
    campos: ["enero", "julio", "diciembre"].flatMap((m) => [
      dinero(`${m}-activos`, `${m} · activos`, `map-${m}-a`),
      dinero(`${m}-pasivos`, `${m} · pasivos`, `map-${m}-p`),
      c(`${m}-nota`, `${m} · qué observo`, `map-${m}-note`),
    ]),
  },
  deudas: {
    nombre: "Control de deudas",
    seccion: "deudas",
    campos: repetir(10, (n, i) => [
      c(`deuda${n}-nombre`, `Fila ${n} · deuda`, `debt-${i}-name`),
      dinero(`deuda${n}-total`, `Fila ${n} · monto total`, `debt-${i}-total`),
      dinero(`deuda${n}-pago`, `Fila ${n} · pago mensual`, `debt-${i}-pay`),
      c(`deuda${n}-fecha`, `Fila ${n} · fecha libertad`, `debt-${i}-date`),
      casilla(`deuda${n}-pagada`, `Fila ${n} · pagada`, `debt-${i}-done`),
    ]),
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
      c("reto-nota", "¿Cómo me fue con el reto?", "m#-reto-note"),
      casilla("reto-cumplido", "Cumplí mi reto", "m#-reto-done"),
    ],
  },
  calendario: {
    nombre: "Calendario",
    seccion: "meses",
    pestana: "calendario",
    porMes: true,
    campos: repetir(31, (n) => [c(`dia${n}`, `Día ${n}`, `cal-#-${n}`)]),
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
      c("ajuste", "Ajuste que haré el próximo mes", "m#-budget-note"),
    ],
  },
  "tracker-de-gastos": {
    nombre: "Tracker de gastos",
    seccion: "meses",
    pestana: "tracker",
    porMes: true,
    campos: repetir(6, (n, i) => [
      c(`gasto${n}-fecha`, `Fila ${n} · fecha`, `m#-track-date${i}`),
      c(`gasto${n}-concepto`, `Fila ${n} · concepto`, `m#-track-concept${i}`),
      dinero(`gasto${n}-monto`, `Fila ${n} · monto`, `m#-track-amt${i}`),
      c(`gasto${n}-categoria`, `Fila ${n} · categoría`, `m#-track-cat${i}`),
    ]),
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
      c("aprendizaje", "Mi aprendizaje del mes", "m#-bal-note"),
    ],
  },
  desahogo: {
    nombre: "Desahogo",
    seccion: "meses",
    pestana: "desahogo",
    porMes: true,
    campos: [c("texto", "Mi desahogo financiero", "m#-journal")],
  },
  gratitud: {
    nombre: "Gratitud",
    seccion: "meses",
    pestana: "gratitud",
    porMes: true,
    campos: [
      ...repetir(3, (n, i) => [c(`gratitud${n}`, `Agradecimiento ${n}`, `m#-grat-${i}`)]),
      ...repetir(3, (n, i) => [c(`hoja${n}`, `Hoja de líneas ${n}`, `m#-lines-${i}`)]),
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
      c("categoria-a-bajar", "¿Qué categoría quiero bajar?", "annual-cat-note"),
      c("carta", "Carta para mi yo del próximo año", "annual-letter"),
    ],
  },
};

export const claveDe = (campo, mes) => campo.clave.replace("#", String(mes));

// Convierte la respuesta de la IA en algo seguro de mostrar: solo páginas y campos que existen.
// Lo que no encaja no se pierde: pasa a "sinUbicar" para que la persona lo vea.
export function ordenarLectura(datos) {
  const sinUbicar = (Array.isArray(datos?.sin_ubicar) ? datos.sin_ubicar : [])
    .map((t) => String(t).trim())
    .filter(Boolean);
  const paginas = [];
  for (const p of Array.isArray(datos?.paginas) ? datos.paginas : []) {
    const pagina = Object.hasOwn(PAGINAS, p?.pagina) ? PAGINAS[p.pagina] : null;
    const campos = new Map();
    for (const { campo, valor, seguro } of Array.isArray(p?.campos) ? p.campos : []) {
      const texto = String(valor ?? "").trim();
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
        seguro: seguro === true && !previo,
      });
    }
    if (!campos.size) continue;
    const mes = Number.isInteger(p.mes) && p.mes >= 1 && p.mes <= 12 ? p.mes - 1 : null;
    paginas.push({
      pagina: p.pagina,
      mes: pagina.porMes ? mes : null,
      campos: [...campos.values()],
    });
  }
  return { paginas, sinUbicar };
}
