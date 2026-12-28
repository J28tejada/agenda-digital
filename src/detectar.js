// Convierte lo escrito en un campo de dinero a número: "45,000", "RD$ 45,000" y "45.000" son 45000.
export function leerMonto(v) {
  let t = String(v ?? "").replace(/RD\$|US\$|\$|,|\s/gi, "");
  if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, "");
  }
  return Number(t) || 0;
}
export function detectarMonto(e) {
  let n = e.match(/(\d[\d.,]*)/);
  if (!n) {
    return null;
  }
  let t = n[1];
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, "");
  } else if (/^\d{1,3}(,\d{3})+$/.test(t)) {
    t = t.replace(/,/g, "");
  } else {
    t = t.replace(/,/g, "");
  }
  let r = Number(t);
  return Number.isFinite(r) && r > 0 ? r : null;
}
export function detectarGasto(e) {
  let n = e.toLowerCase();
  let t = detectarMonto(e);
  let r = null;
  let l = null;
  if (/(sueldo|salario|cobr|ingreso|me pagaron|venta|propina)/.test(n)) {
    r = "Sueldo";
    l = "Ingreso";
  } else if (
    /(supermercado|colmado|super|comida|restaurante|delivery|caf[eé]|almuerzo|cena|desayuno|pizza|burger|helado)/.test(
      n,
    )
  ) {
    r = "Comida";
  } else if (/(gasolina|uber|taxi|transporte|pasaje|metro|guagua|combustible)/.test(n)) {
    r = "Transporte";
  } else if (
    /(alquiler|renta|alquiler|hipoteca|luz|agua|internet|tel[eé]fono|condominio)/.test(n)
  ) {
    r = "Casa";
  } else if (/(sal[oó]n|u[nñ]as|peluquer|belleza|spa|manicure|pedicure|maquillaje)/.test(n)) {
    r = "Belleza";
  } else if (/(ropa|zapatos|tenis|cartera|tienda|gustito|antojo)/.test(n)) {
    r = "Gustitos";
  } else if (/(tarjeta|deuda|pr[eé]stamo|banco|cuota)/.test(n)) {
    r = "Deudas";
  } else if (/(cine|ocio|fiesta|netflix|concierto|viaje|paseo|juego)/.test(n)) {
    r = "Ocio";
  } else if (/(casa|hogar)/.test(n)) {
    r = "Casa";
  }
  if (!l) {
    l = r === "Sueldo" ? "Ingreso" : "Gasto";
  }
  return {
    amount: t,
    category: r,
    type: l,
  };
}
