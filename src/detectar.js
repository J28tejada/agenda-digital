// Convierte lo escrito en un campo de dinero a número: "45,000", "RD$ 45,000" y "45.000" son 45000.
export function leerMonto(v) {
  let t = String(v ?? "").replace(/RD\$|US\$|\$|,|\s/gi, "");
  if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, "");
  }
  return Number(t) || 0;
}

// Busca el monto en una frase. Descarta días y fechas ("el 15", "3/4") y, si quedan varias cifras,
// prefiere la que lleva símbolo de dinero y después la mayor: en "2 pizzas 900" es 900.
function buscarMonto(frase) {
  const cifras = [...frase.matchAll(/(RD\$|US\$|\$)?\s*(\d[\d.,]*)(\s*mil\b)?(\s*pesos\b)?/gi)]
    .map((m) => ({
      inicio: m.index,
      texto: m[0],
      valor: leerMonto(m[2].replace(/[.,]+$/, "")) * (m[3] ? 1000 : 1),
      marcado: Boolean(m[1] || m[4]),
      esFecha:
        /(?:^|\s)(?:el|d[ií]a)\s*$/i.test(
          frase.slice(0, m.index + (m[0].length - m[0].trimStart().length)),
        ) ||
        /\/$/.test(frase.slice(0, m.index)) ||
        /^\//.test(frase.slice(m.index + m[0].length)),
    }))
    .filter((c) => c.valor > 0 && (c.marcado || !c.esFecha));
  const marcadas = cifras.filter((c) => c.marcado);
  return (marcadas.length ? marcadas : cifras).reduce(
    (mayor, c) => (!mayor || c.valor > mayor.valor ? c : mayor),
    null,
  );
}

const palabras = (lista) => new RegExp(`(?<![a-zñ])(?:${lista})(?![a-zñ])`);
const INGRESO = palabras(
  "sueldo|salario|quincena|ingresos?|cobre|me pagaron|me depositaron|propinas?|vendi|ventas?",
);
const CATEGORIA = [
  [
    "Salud",
    "farmacia|medicos?|medica|doctora?|clinica|hospital|medicinas?|pastillas|dentista|laboratorio|terapia",
  ],
  [
    "Comida",
    "supermercado|colmado|super|mercado|comida|restaurante|delivery|cafes?|almuerzo|cena|desayuno|pizzas?|burger|hamburguesas?|helados?|empanadas?",
  ],
  ["Transporte", "gasolina|uber|taxi|transporte|pasajes?|metro|guagua|combustible|peaje"],
  ["Casa", "alquiler|renta|hipoteca|luz|agua|internet|telefono|condominio|gas"],
  ["Belleza", "salon|uñas|peluqueria|peluquera|belleza|spa|manicure|pedicure|maquillaje"],
  ["Gustitos", "ropa|zapatos|tenis|cartera|tienda|gustitos?|antojos?"],
  ["Deudas", "tarjeta|deudas?|prestamo|banco|cuota"],
  ["Ocio", "cine|ocio|fiesta|netflix|concierto|viaje|paseo|juegos?"],
  ["Casa", "casa|hogar"],
].map(([nombre, lista]) => [nombre, palabras(lista)]);

export function detectarGasto(frase) {
  // Quita las tildes, pero conserva la ñ.
  const t = frase
    .toLowerCase()
    .replace(/ñ/g, "\0")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\0/g, "ñ");
  const monto = buscarMonto(frase);
  const ingreso = INGRESO.test(t);
  return {
    amount: monto?.valor ?? null,
    category: ingreso ? "Sueldo" : (CATEGORIA.find(([, patron]) => patron.test(t))?.[0] ?? null),
    type: ingreso ? "Ingreso" : "Gasto",
    // La frase sin el monto, para usarla de concepto.
    concept: (monto
      ? frase.slice(0, monto.inicio) + " " + frase.slice(monto.inicio + monto.texto.length)
      : frase
    )
      .replace(/\s+/g, " ")
      .trim(),
  };
}
