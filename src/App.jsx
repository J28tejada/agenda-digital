import { useEffect, useRef, useState } from "react";
import {
  CATEGORIAS,
  COLORES,
  DEUDAS_INICIALES,
  FESTIVOS,
  FRASES,
  MESES,
  PEGATINAS,
  RETOS,
  STICKERS,
  VERSICULOS,
} from "./data";
import {
  actualizarEntrada,
  borrarEntrada,
  cargarValores,
  crearEntrada,
  guardarValores,
  listarEntradas,
  supabase,
} from "./storage";
import { detectarGasto, leerMonto } from "./detectar";
import {
  anotarEnTracker,
  claveBalance,
  completarTracker,
  filasTracker,
  quitarDelTracker,
} from "./lectura";
import { ArrowRight, Camera, ChevronLeft, ChevronRight, Lightbulb, Save, Trash2 } from "./icons";
import { Campo, Casilla } from "./components/Campo";
import LectorFoto, { FOTOS_INICIAL } from "./components/LectorFoto";
import Lienzo from "./components/Lienzo";
import NavMovil from "./components/NavMovil";
import ColorearAlcancia from "./components/ColorearAlcancia";

// Fecha de hoy (AAAA-MM-DD) según el reloj del dispositivo, no en hora UTC.
function fechaLocal() {
  const d = new Date();
  const dos = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

// Desplaza una tira horizontal para que se vea su botón activo.
function centrar(boton) {
  if (!boton) return;
  const tira = boton.parentElement;
  const b = boton.getBoundingClientRect();
  const t = tira.getBoundingClientRect();
  tira.scrollLeft += b.left + b.width / 2 - (t.left + t.width / 2);
}

export default function App({ usuario }) {
  let [seccion, setSeccion] = useState("portada");
  let [mes, setMes] = useState(0);
  let [pestana, setPestana] = useState("portada");
  let [valores, setValores] = useState({});
  let [estado, setEstado] = useState("Cargando tu agenda…");
  let [cargado, setCargado] = useState(false);
  let temporizador = useRef(null);
  let valoresRef = useRef(valores);
  valoresRef.current = valores;
  let pendientes = useRef({});
  let [lector, setLector] = useState(FOTOS_INICIAL);
  let [entradas, setEntradas] = useState([]);
  let [nota, setNota] = useState("");
  let [monto, setMonto] = useState("");
  let [categoria, setCategoria] = useState("Comida");
  let [tipo, setTipo] = useState("Gasto");
  let [mesPuente, setMesPuente] = useState(0);
  let [mesGaleria, setMesGaleria] = useState(null); // null: el mes de la última polaroid
  let [categoriaSugerida, setCategoriaSugerida] = useState(null);
  let [tipoSugerido, setTipoSugerido] = useState(null);
  let [mensaje, setMensaje] = useState("");
  let [guardando, setGuardando] = useState(false);
  let [verBalance, setVerBalance] = useState(false);
  let [visionPegadas, setVisionPegadas] = useState([]);
  let [visionElegida, setVisionElegida] = useState(null);
  let [colorPegatina, setColorPegatina] = useState("#22443A");
  let [arrastrando, setArrastrando] = useState(null);
  let visionRef = useRef(null);
  let [creativas, setCreativas] = useState([]);
  let [creativaElegida, setCreativaElegida] = useState(null);
  let creativoRef = useRef(null);
  let [resumenDeudas, setResumenDeudas] = useState(DEUDAS_INICIALES);
  let [celebrando, setCelebrando] = useState(false);
  let [diaElegido, setDiaElegido] = useState(null);
  let [formAbierto, setFormAbierto] = useState(false); // solo en el celular
  // Cada sección se abre desde arriba, no a la altura en que quedó la anterior.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [seccion]);
  useEffect(() => {
    document.querySelectorAll("[data-tira] [aria-current]").forEach(centrar);
  }, [seccion, mes, pestana]);
  useEffect(() => {
    if (!cargado) {
      return;
    }
    try {
      let f = valoresRef.current["vision-placed"];
      if (typeof f === "string" && f) {
        setVisionPegadas(JSON.parse(f));
      }
      let p = valoresRef.current["resumen-deudas"];
      if (typeof p === "string" && p) {
        setResumenDeudas(JSON.parse(p));
      }
    } catch {}
  }, [cargado]);
  function guardarVision(f) {
    setVisionPegadas(f);
    guardar("vision-placed", JSON.stringify(f));
  }
  function pegarEnTablero(f, p, S, R, Q) {
    if (!f || !Q) {
      return;
    }
    let U = f.getBoundingClientRect();
    let ne = Math.max(0, Math.min(88, ((p.clientX - U.left) / U.width) * 100));
    let ot = Math.max(0, Math.min(84, ((p.clientY - U.top) / U.height) * 100));
    R([
      ...S,
      {
        id: `s${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: Q.label,
        emoji: Q.emoji,
        x: ne,
        y: ot,
        color: colorPegatina,
      },
    ]);
  }
  useEffect(() => {
    (async () => {
      let listos = false; // si los valores no cargaron, no se toca el tracker
      try {
        let p = await cargarValores();
        listos = true;
        valoresRef.current = p || {};
        if (p) {
          setValores(p);
          setEstado("Guardado");
        } else {
          setEstado("Lista para escribir");
        }
      } catch {
        setEstado("Guardado no disponible en esta vista");
      }
      try {
        let p = (await listarEntradas()).map((S) => ({
          id: S.id,
          date: S.value?.date || "",
          amount: Number(S.value?.amount || 0) || 0,
          category: S.value?.category || "Otro",
          type: S.value?.type || "Gasto",
          month: Number(S.value?.month || 0) || 0,
          note: S.value?.note || "",
          sumado: S.value?.sumado !== false,
          fila: S.value?.fila,
        }));
        if (listos) {
          let { cambios, conFila } = completarTracker(p, valoresRef.current);
          p = p.map((e) => (conFila.has(e.id) ? { ...e, fila: conFila.get(e.id) } : e));
          if (Object.keys(cambios).length) {
            guardarVarios(cambios);
          }
          // Si alguna no se puede marcar, la próxima vez la reconocerá en el tracker.
          for (let { id, ...datos } of p.filter((e) => conFila.has(e.id))) {
            actualizarEntrada(id, datos).catch(() => {});
          }
        }
        setEntradas(p);
      } catch {}
      setCargado(true);
    })();
  }, []);
  // Guarda uno o varios campos a la vez. Solo se envían los que cambiaron.
  function guardarVarios(cambios) {
    valoresRef.current = { ...valoresRef.current, ...cambios };
    pendientes.current = { ...pendientes.current, ...cambios };
    setValores(valoresRef.current);
    setEstado("Guardando…");
    clearTimeout(temporizador.current);
    temporizador.current = setTimeout(async () => {
      let lote = pendientes.current;
      pendientes.current = {};
      try {
        await guardarValores(lote);
        setEstado("Guardado ✓");
      } catch {
        // Se reintenta junto con el próximo cambio.
        pendientes.current = { ...lote, ...pendientes.current };
        setEstado("No se pudo guardar ahora — tu texto sigue aquí");
      }
    }, 700);
  }
  let guardar = (f, p) => guardarVarios({ [f]: p });
  let texto = (f) => valores[f] || "";
  let numero = (f) => leerMonto(valores[f]);
  let formato = (f) =>
    f.toLocaleString("es-DO", {
      minimumFractionDigits: 0,
    });
  function alEscribirNota(f) {
    setNota(f);
    setVerBalance(false);
    let p = detectarGasto(f);
    if (p.amount !== null) {
      setMonto(String(p.amount));
    }
    if (p.category) {
      setCategoriaSugerida(p.category);
      setTipoSugerido(p.type);
    } else {
      setCategoriaSugerida(null);
      setTipoSugerido(null);
    }
  }
  function confirmarSugerencia(f) {
    if (f && categoriaSugerida) {
      setCategoria(categoriaSugerida);
      if (tipoSugerido) {
        setTipo(tipoSugerido);
      }
    }
    setCategoriaSugerida(null);
    setTipoSugerido(null);
  }
  async function pasarAMiMes() {
    let f = leerMonto(monto);
    if (!nota.trim()) {
      setMensaje("Escribe primero qué anotaste en tu agenda física.");
      return;
    }
    if (tipo !== "Desahogo" && f <= 0) {
      setMensaje(
        "Escribe un monto mayor que 0 para Gasto o Ingreso. Ejemplo: Gasté 1500 en supermercado.",
      );
      return;
    }
    setGuardando(true);
    setMensaje("Guardando en tu mes…");
    let p = {
      note: nota.trim(),
      amount: tipo === "Desahogo" ? 0 : f,
      category: categoria,
      type: tipo,
      month: mesPuente,
      date: fechaLocal(),
    };
    // Los gastos se anotan también en el tracker de su mes.
    let hoy = new Date();
    let [anotado] = anotarEnTracker(
      tipo === "Gasto"
        ? [
            {
              mes: mesPuente,
              dia:
                hoy.getFullYear() === 2027 && hoy.getMonth() === mesPuente ? hoy.getDate() : null,
              concepto: p.note,
              monto: monto.trim(),
              categoria,
            },
          ]
        : [],
      valoresRef.current,
    );
    if (anotado) {
      p.fila = anotado.fila;
    }
    let S = `puente-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      await crearEntrada(S, p);
      let Q = { id: S, ...p };
      setEntradas((U) => [Q, ...U]);
      setMesGaleria(null);
      if (tipo === "Gasto") {
        let U = leerMonto(valoresRef.current[`m${mesPuente}-bal-out`]);
        guardarVarios({ ...anotado.cambios, [`m${mesPuente}-bal-out`]: String(U + f) });
      } else if (tipo === "Ingreso") {
        let U = leerMonto(valoresRef.current[`m${mesPuente}-bal-in`]);
        guardar(`m${mesPuente}-bal-in`, String(U + f));
      } else if (tipo === "Desahogo") {
        let U = valoresRef.current[`m${mesPuente}-journal`] || "";
        guardar(
          `m${mesPuente}-journal`,
          U
            ? `${U}
${nota.trim()}`
            : nota.trim(),
        );
      }
      setMensaje(
        `Listo — quedó guardado en ${MESES[mesPuente]}${anotado ? ", anotado en el Tracker de gastos" : ""} y sumado a tu Balance de ese mes.`,
      );
      setVerBalance(true);
      setNota("");
      setMonto("");
      setCategoriaSugerida(null);
      setTipoSugerido(null);
    } catch {
      setMensaje("No se pudo guardar ahora. Tu texto sigue aquí, inténtalo de nuevo.");
    }
    setGuardando(false);
  }
  // Guarda lo que se revisó en las fotos: campos de la agenda, y gastos e ingresos sueltos, que
  // van a la galería y suman al Balance. Los gastos se anotan además en el tracker de su mes.
  // Devuelve los movimientos que no se pudieron guardar.
  async function guardarFotos(cambios, movimientos) {
    let dos = (n) => String(n).padStart(2, "0");
    let gastos = movimientos.filter((m) => m.tipo === "Gasto");
    let anotados = anotarEnTracker(gastos, { ...valoresRef.current, ...cambios });
    let enTracker = (m) => anotados[gastos.indexOf(m)];
    let nuevas = movimientos.map((m) => ({
      id: `puente-${crypto.randomUUID()}`,
      note: m.concepto,
      amount: m.cantidad,
      category: m.categoria,
      type: m.tipo,
      month: m.mes,
      date: m.dia ? `2027-${dos(m.mes + 1)}-${dos(m.dia)}` : fechaLocal(),
      // Si se guarda también el total de ese mes, ya lo incluye y no se suma dos veces.
      sumado: !(claveBalance(m.tipo, m.mes) in cambios),
      fila: enTracker(m)?.fila,
    }));
    let resultados = await Promise.allSettled(nuevas.map(({ id, ...p }) => crearEntrada(id, p)));
    let hechas = nuevas.filter((_, i) => resultados[i].status === "fulfilled");
    setEntradas((U) => [...hechas, ...U]);
    setMesGaleria(null);
    let sumas = {};
    for (let e of hechas.filter((e) => e.sumado)) {
      let clave = claveBalance(e.type, e.month);
      let previo = sumas[clave] ?? valoresRef.current[clave];
      sumas[clave] = String(Math.round((leerMonto(previo) + e.amount) * 100) / 100);
    }
    let filas = Object.assign(
      {},
      ...movimientos
        .filter((_, i) => resultados[i].status === "fulfilled")
        .map((m) => enTracker(m)?.cambios),
    );
    if (hechas.length || Object.keys(cambios).length) {
      guardarVarios({ ...cambios, ...filas, ...sumas });
    }
    return movimientos.filter((_, i) => resultados[i].status === "rejected");
  }
  async function borrarPolaroid(f) {
    let entrada = entradas.find((p) => p.id === f);
    if (!entrada) {
      return;
    }
    try {
      await borrarEntrada(f);
    } catch {
      setMensaje("No se pudo borrar ahora. Inténtalo de nuevo.");
      return;
    }
    setMesGaleria(entrada.month);
    setEntradas((p) => p.filter((S) => S.id !== f));
    // Quita del tracker y del Balance del mes lo que esta polaroid había puesto.
    let quitar = quitarDelTracker(entrada, valoresRef.current);
    if (entrada.type !== "Desahogo" && entrada.sumado !== false) {
      let clave = claveBalance(entrada.type, entrada.month);
      let resto = Math.round((leerMonto(valoresRef.current[clave]) - entrada.amount) * 100) / 100;
      quitar[clave] = resto > 0 ? String(resto) : "";
    }
    if (Object.keys(quitar).length) {
      guardarVarios(quitar);
    }
  }
  let mesVisible = mesGaleria ?? entradas[0]?.month ?? 0;
  let polaroids = entradas.filter((f) => f.month === mesVisible);
  let entradasDelMes = entradas.filter((f) => f.month === mesPuente);
  let gastosDelMes = entradasDelMes
    .filter((f) => f.type === "Gasto")
    .reduce((f, p) => f + p.amount, 0);
  let ingresosDelMes = entradasDelMes
    .filter((f) => f.type === "Ingreso")
    .reduce((f, p) => f + p.amount, 0);
  let gastosPorCategoria = CATEGORIAS.map((f) => {
    let p = entradas
      .filter((S) => S.type === "Gasto" && S.category === f)
      .reduce((S, R) => S + R.amount, 0);
    return {
      cat: f,
      total: p,
    };
  })
    .filter((f) => f.total > 0)
    .sort((f, p) => p.total - f.total);
  let totalPuente = gastosPorCategoria.reduce((f, p) => f + p.total, 0);
  let balances = MESES.map((f, p) => {
    let S = numero(`m${p}-bal-in`);
    let R = numero(`m${p}-bal-out`);
    let Q = numero(`m${p}-bal-save`);
    return {
      name: f,
      idx: p,
      inn: S,
      out: R,
      save: Q,
      balance: S - R - Q,
      puenteGasto: entradas
        .filter((U) => U.month === p && U.type === "Gasto")
        .reduce((U, ne) => U + ne.amount, 0),
      puenteIngreso: entradas
        .filter((U) => U.month === p && U.type === "Ingreso")
        .reduce((U, ne) => U + ne.amount, 0),
    };
  });
  let totalIngresos = balances.reduce((f, p) => f + p.inn, 0);
  let totalGastos = balances.reduce((f, p) => f + p.out, 0);
  let totalAhorro = balances.reduce((f, p) => f + p.save, 0);
  let balanceFinal = totalIngresos - totalGastos - totalAhorro;
  let deudasOrdenadas = Array.from(
    {
      length: 10,
    },
    (f, p) => ({
      i: p,
      name: String(valores[`debt-${p}-name`] || `Deuda ${p + 1}`),
      total: leerMonto(valores[`debt-${p}-total`]),
      done: valores[`debt-${p}-done`] === true,
    }),
  )
    .filter((f) => f.name.trim() && f.total > 0)
    .sort((f, p) => f.total - p.total);
  // En el celular se ven las deudas usadas y una libre, no las 10 filas vacías.
  let deudasVisibles = Array.from({ length: 10 }, (f, p) => p + 1).reduce(
    (f, p) => (texto(`debt-${p - 1}-name`) || texto(`debt-${p - 1}-total`) ? p + 1 : f),
    2,
  );
  let campo = (f) => ({ value: texto(f), onChange: (p) => guardar(f, p) });
  let casilla = (f) => ({ marcada: valores[f] === true, onChange: (p) => guardar(f, p) });
  let diasDelMes = new Date(2027, mes + 1, 0).getDate();
  let huecosIniciales = (new Date(2027, mes, 1).getDay() + 6) % 7;
  let celdasCalendario = [
    ...Array(huecosIniciales).fill(null),
    ...Array.from(
      {
        length: diasDelMes,
      },
      (f, p) => p + 1,
    ),
  ];
  let presIngresos = numero(`m${mes}-in`);
  let presFijos = numero(`m${mes}-fixed`);
  let presAhorro = numero(`m${mes}-save`);
  let presVariables = numero(`m${mes}-var`);
  let balancePresupuesto = presIngresos - presFijos - presAhorro - presVariables;
  let totalTracker = Array.from(
    {
      length: filasTracker(valores, mes),
    },
    (f, p) => numero(`m${mes}-track-amt${p}`),
  ).reduce((f, p) => f + p, 0);
  let balIngresos = numero(`m${mes}-bal-in`);
  let balGastos = numero(`m${mes}-bal-out`);
  let balAhorro = numero(`m${mes}-bal-save`);
  let MENU = [
    ["portada", "Portada"],
    ["contra", "Contraportada"],
    ["puente", "\uD83D\uDCF8 PUENTE Físico → Digital"],
    ["stickers", "Stickers"],
    ["calendario-2027", "Calendario 2027"],
    ["vision-board", "Vision Board"],
    ["metas", "Metas del Año"],
    ["goals", "5 Goals"],
    ["mapa", "Mapa Financiero"],
    ["deudas", "Control Deudas"],
    ["metas-ahorro", "Metas de Ahorro + Reto"],
    ["mes-0", "Enero"],
    ["mes-1", "Febrero"],
    ["mes-2", "Marzo"],
    ["mes-3", "Abril"],
    ["mes-4", "Mayo"],
    ["mes-5", "Junio"],
    ["mes-6", "Julio"],
    ["mes-7", "Agosto"],
    ["mes-8", "Septiembre"],
    ["mes-9", "Octubre"],
    ["mes-10", "Noviembre"],
    ["mes-11", "Diciembre"],
    ["cierre", "✨ Mi Balance Anual"],
    ["rincon", "Mi Rincón Creativo"],
  ];
  let metasAhorro = [
    {
      id: "emerg",
      title: "Fondo de Emergencia",
      sub: "Mi colchón de tranquilidad · Reto 1",
      metaKey: "save-emerg-meta",
      savedKey: "save-emerg-saved",
      example: "Ej. Meta 3000",
      visual: "jar",
      prefix: "RD$",
      step: 500,
    },
    {
      id: "vac",
      title: "Viajes o Gustos",
      sub: "Ese viaje que me debo · Reto 2",
      metaKey: "save-vac-meta",
      savedKey: "save-vac-saved",
      example: "Ej. Meta 2000",
      visual: "vacation",
      prefix: "RD$",
      step: 500,
    },
    {
      id: "invert",
      title: "Dólares para Invertir",
      sub: "Diversificar mis ingresos · Reto 3",
      metaKey: "save-invert-meta",
      savedKey: "save-invert-saved",
      example: "Ej. Meta 2000",
      visual: "pig",
      prefix: "US$",
      step: 50,
    },
  ];
  let metaTotal = metasAhorro.reduce((f, p) => f + numero(p.metaKey), 0);
  let ahorradoTotal = metasAhorro.reduce((f, p) => f + numero(p.savedKey), 0);
  let mesesPositivos = balances.filter((f) => f.balance > 0).length;
  let mesesNegativos = balances.filter((f) => f.balance < 0).length;
  let mesesConAhorro = balances.filter((f) => f.save > 0).length;
  let categoriaTop = gastosPorCategoria[0]?.cat || "Comida";
  let mejoresMeses = [...balances].sort((f, p) => p.balance - f.balance).slice(0, 3);
  let mesesPorMejorar = balances
    .filter((f) => f.balance < 0)
    .sort((f, p) => f.balance - p.balance)
    .slice(0, 3);
  let etiquetas = {
    Comida: "Comida / Supermercado",
    Gustitos: "Gustitos / Shopping",
    Casa: "Casa / Alquiler / Servicios",
    Transporte: "Transporte",
    Ocio: "Ocio / Salidas",
    Belleza: "Belleza",
    Salud: "Salud",
  };
  let gastosEtiquetados = Object.keys(etiquetas).map((f) => ({
    name: etiquetas[f],
    total: entradas
      .filter((p) => p.type === "Gasto" && p.category === f)
      .reduce((p, S) => p + S.amount, 0),
  }));
  let totalEtiquetado = gastosEtiquetados.reduce((f, p) => f + p.total, 0);
  let top3 = [...gastosEtiquetados].sort((f, p) => p.total - f.total).slice(0, 3);
  return (
    <div
      data-safe-area-inset-root
      style={{
        boxSizing: "border-box",
        paddingTop: "var(--safe-area-inset-top)",
      }}
      className="min-h-screen bg-[#FFF8E8] text-[#1E1E1E] overflow-x-clip"
    >
      <header
        data-safe-area-sticky-top
        style={{
          top: "var(--safe-area-inset-top)",
        }}
        className="sticky z-30 bg-[#22443A] text-[#FFF8E8] shadow-lg"
      >
        <div className="max-w-6xl mx-auto px-4 py-2 md:py-3 flex items-center justify-between gap-3">
          <button onClick={() => setSeccion("portada")} className="text-left">
            <span className="serif block leading-none text-[19px] sm:text-[26px] font-bold tracking-wide whitespace-nowrap">
              YOU SET THE LIMITS
            </span>
            <span className="hidden md:inline text-[11px] tracking-[.22em] text-[#FFD93D]">
              PLANNER FINANCIERO · 2027
            </span>
          </button>
          <div className="hidden md:flex items-center gap-2 text-xs">
            <span className="bg-white/10 rounded-full px-3 py-1.5 flex items-center gap-1">
              <Save size={13} />
              {estado}
            </span>
            <span className="text-[#FFD93D]">By Rosaura Minyety</span>
          </div>
          <div className="md:hidden min-w-0 text-[11px] leading-tight text-right text-white/85">
            {estado}
          </div>
        </div>
        <nav className="hidden md:block border-t border-white/15">
          <div
            data-tira
            className="max-w-6xl mx-auto px-3 flex gap-1 overflow-x-auto no-scrollbar py-2"
          >
            {MENU.map(([f, p]) => {
              let S = f.startsWith("mes-");
              let R = S ? Number(f.replace("mes-", "")) : -1;
              let Q = S
                ? seccion === "meses" && mes === R
                : f === "cierre"
                  ? seccion === "cierre" || seccion === "anual" || seccion === "resumen"
                  : seccion === f;
              let U = () => {
                if (S) {
                  setMes(R);
                  setPestana("portada");
                  setSeccion("meses");
                } else {
                  setSeccion(f);
                }
              };
              if (f === "puente") {
                return (
                  <button
                    key={f}
                    onClick={U}
                    aria-current={Q ? "page" : undefined}
                    className={`whitespace-nowrap px-4 py-2 rounded-full text-[13px] font-extrabold border-2 ${Q ? "bg-[#FFD93D] text-[#1E1E1E] border-white shadow-[0_0_0_2px_#FFD93D]" : "bg-[#FFD93D] text-[#1E1E1E] border-[#1E1E1E] hover:bg-[#FFE066]"}`}
                  >
                    {p}
                  </button>
                );
              }
              if (f === "cierre") {
                return (
                  <button
                    key={f}
                    onClick={U}
                    aria-current={Q ? "page" : undefined}
                    className={`whitespace-nowrap px-4 py-2 rounded-full text-[13px] font-extrabold border-2 ${Q ? "bg-[#FFD93D] text-[#1E1E1E] border-white shadow-[0_0_0_2px_#FFD93D]" : "bg-white text-[#1E1E1E] border-[#FFD93D] hover:bg-[#FFF3B0]"}`}
                  >
                    {p}
                  </button>
                );
              }
              return (
                <button
                  key={f}
                  onClick={U}
                  aria-current={Q ? "page" : undefined}
                  className={`whitespace-nowrap px-3 py-2 rounded-full text-[13px] font-semibold ${Q ? "bg-[#FFD93D] text-[#1E1E1E]" : "text-white/85 hover:bg-white/10"}`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </nav>
      </header>
      <NavMovil seccion={seccion} mes={MESES[mes]} irA={setSeccion} />
      <main className="max-w-6xl mx-auto px-3 sm:px-5 pb-28 md:pb-16">
        {/* ===== SECCIÓN: portada ===== */}
        {seccion === "portada" && (
          <section className="mt-4 sm:mt-6 relative overflow-hidden rounded-[28px] bg-[#22443A] text-[#FFF8E8] min-h-[calc(100svh-9rem)] sm:min-h-[760px] flex flex-col items-center text-center px-5 py-10">
            <div className="absolute left-0 top-0 bottom-0 w-24 sm:w-44 pointer-events-none">
              <i className="branch left-5 top-16 w-24 h-24 rotate-12" />
              <i className="branch left-8 top-48 w-16 h-16" />
              <i className="branch left-3 top-96 w-20 h-20" />
              <span className="absolute left-10 top-24 w-2.5 h-2.5 rounded-full bg-[#FFD93D]" />
              <span className="absolute left-16 top-56 w-2 h-2 rounded-full bg-[#FFD93D]" />
              <span className="absolute left-6 top-[430px] w-3 h-3 rounded-full bg-[#FFD93D]" />
            </div>
            <div className="absolute right-0 top-0 bottom-0 w-24 sm:w-44 pointer-events-none">
              <i className="branch right-5 top-32 w-24 h-24 -rotate-12" />
              <i className="branch right-8 top-72 w-16 h-16" />
              <i className="branch right-3 top-[520px] w-20 h-20" />
              <span className="absolute right-10 top-40 w-2.5 h-2.5 rounded-full bg-[#FFD93D]" />
              <span className="absolute right-16 top-80 w-2 h-2 rounded-full bg-[#FFD93D]" />
            </div>
            <p className="tracking-[.3em] text-[12px] text-[#FFD93D] mt-6">
              EDICIÓN VERDE BOSQUE + MOSTAZA · 2027
            </p>
            <h1 className="serif font-bold leading-[.86] mt-8 text-[clamp(52px,11vw,138px)]">
              YOU SET
              <br />
              THE LIMITS
            </h1>
            <div className="w-20 h-[3px] bg-[#FFD93D] my-7" />
            <p className="serif text-[#FFD93D] text-[clamp(28px,5vw,52px)] leading-none">
              Planner Financiero
            </p>
            <p className="serif text-[clamp(25px,4.5vw,44px)] leading-tight mt-6">
              Ordena tu dinero,
              <br />
              Transforma tu vida.
            </p>
            <p className="mt-8 text-[#FFD93D] tracking-[.18em] text-sm">BY ROSAURA MINYETY</p>
            <button
              onClick={() => setSeccion("puente")}
              className="mt-8 bg-[#FFD93D] text-[#1E1E1E] font-extrabold px-5 py-3 rounded-full text-sm shadow-lg flex items-center gap-2"
            >
              {"📸 PUENTE Físico → Digital "}
              <ArrowRight size={16} />
            </button>
            <p className="mt-2 text-xs text-white/80">
              Tu física es tu corazón, tu digital es tu calculadora
            </p>
            <div className="mt-auto pt-14">
              <p className="text-sm opacity-80 max-w-md mx-auto">
                “The plans of the diligent lead to profit”
              </p>
              <p className="text-[#FFD93D] text-xs tracking-widest mt-2">PROVERBS 21:5</p>
            </div>
          </section>
        )}
        {/* ===== SECCIÓN: contra ===== */}
        {seccion === "contra" && (
          <section className="mt-4 sm:mt-6 rounded-[28px] bg-[#FFF8E8] border border-[#22443A]/15 min-h-[680px] flex flex-col items-center text-center px-5 py-12 shadow-sm">
            <p className="serif text-[#22443A] font-bold text-[clamp(36px,7vw,72px)] leading-none">
              YOU SET
              <br />
              THE LIMITS
            </p>
            <p className="mt-16 text-lg sm:text-2xl max-w-xl leading-relaxed">
              {"Este año, yo "}
              <span className="inline-block min-w-[180px] border-b-2 border-[#1E1E1E] mx-1 align-middle">
                <input
                  value={texto("owner-name")}
                  onChange={(f) => guardar("owner-name", f.target.value)}
                  placeholder=""
                  className="w-full bg-transparent border-0 text-center text-xl py-1"
                />
              </span>
              {" pongo los límites."}
            </p>
            <p className="text-[11px] mt-1 tracking-widest">nombre</p>
            <p className="serif text-3xl sm:text-4xl mt-14">
              Ordena tu dinero,
              <br />
              transforma tu vida
            </p>
            <div className="mt-auto pt-14 text-center">
              <p className="text-sm">“The plans of the diligent lead to profit”</p>
              <p className="text-[#22443A] text-xs font-bold tracking-widest mt-2">PROVERBS 21:5</p>
              <p className="mt-12 tracking-[.2em] text-xs">————— BY ROSAURA MINYETY —————</p>
            </div>
          </section>
        )}
        {/* ===== SECCIÓN: puente ===== */}
        {seccion === "puente" && (
          <section className="mt-3 sm:mt-6 text-[#1E1E1E]">
            <div className="rounded-[28px] bg-[#FFD93D] text-[#1E1E1E] border-2 border-[#1E1E1E] px-5 py-4 sm:p-8 shadow-md">
              <p className="hidden sm:block text-xs font-extrabold tracking-[.25em]">
                TU AGENDA FÍSICA + ESTA AGENDA DIGITAL
              </p>
              <h2 className="serif font-bold leading-none sm:mt-2 text-[25px] sm:text-[clamp(36px,7vw,64px)]">
                📸 Puente Físico → Digital
              </h2>
              <p className="serif text-[clamp(18px,3.5vw,30px)] leading-tight mt-2 sm:mt-3">
                Tu física es tu corazón, tu digital es tu calculadora
              </p>
              <p className="hidden sm:block text-sm mt-3 max-w-2xl font-medium">
                Escribe a mano cuando quieras sentirlo. Pásalo aquí cuando quieras verlo en números
                — sin volver a escribir todo dos veces.
              </p>
            </div>
            <div className="hidden sm:grid sm:grid-cols-3 gap-3 mt-4">
              <article className="bg-white rounded-3xl border-2 border-[#22443A]/15 p-5">
                <span className="w-10 h-10 rounded-full bg-[#22443A] text-[#FFD93D] serif font-bold text-xl flex items-center justify-center">
                  1
                </span>
                <h3 className="serif text-2xl mt-3 leading-tight">Escribes en física</h3>
                <p className="text-sm mt-1">
                  Anota tu gasto, ingreso o desahogo en tu agenda de papel, como siempre. Sin prisa,
                  con tu letra.
                </p>
              </article>
              <article className="bg-white rounded-3xl border-2 border-[#22443A]/15 p-5">
                <span className="w-10 h-10 rounded-full bg-[#22443A] text-[#FFD93D] serif font-bold text-xl flex items-center justify-center">
                  2
                </span>
                <h3 className="serif text-2xl mt-3 leading-tight">Le tomas fotos</h3>
                <p className="text-sm mt-1">
                  A tu agenda, a una nota o a un recibo. Entiendo lo que dice y lo pongo donde va.
                </p>
              </article>
              <article className="bg-[#22443A] text-white rounded-3xl p-5">
                <span className="w-10 h-10 rounded-full bg-[#FFD93D] text-[#1E1E1E] serif font-bold text-xl flex items-center justify-center">
                  3
                </span>
                <h3 className="serif text-2xl mt-3 leading-tight">Revisas y queda guardado</h3>
                <p className="text-sm mt-1 text-white/85">
                  Compruebas lo que leí, corriges si hace falta y lo guardas en tu planner. Tus
                  montos ya quedan sumados.
                </p>
              </article>
            </div>
            <LectorFoto
              lector={lector}
              setLector={setLector}
              valores={valores}
              entradas={entradas}
              guardarFotos={guardarFotos}
              formato={formato}
              irA={(p, m) => {
                if (m !== null) setMes(m);
                if (p.pestana) setPestana(p.pestana);
                setSeccion(p.seccion);
              }}
            />
            <div className="grid lg:grid-cols-5 gap-4 mt-4">
              <div className="hidden sm:block lg:col-span-2">
                <div className="bg-white rounded-3xl border p-5 rotate-[-1deg] shadow-md">
                  <p className="text-center text-xs font-bold tracking-widest mt-3 text-[#22443A]">
                    {"MI AGENDA FÍSICA · "}
                    {MESES[mesPuente].toUpperCase()}
                    {" 2027"}
                  </p>
                  <p className="text-center text-xs mt-1">
                    {"En "}
                    {MESES[mesPuente]}
                    {" ya pasaste: "}
                    <b>
                      {"RD$ "}
                      {formato(gastosDelMes)}
                    </b>
                    {" en gastos · "}
                    <b>
                      {"RD$ "}
                      {formato(ingresosDelMes)}
                    </b>
                    {" en ingresos"}
                  </p>
                </div>
                <div className="mt-3 bg-[#D4E2D4]/70 rounded-2xl p-4 flex gap-2">
                  <Lightbulb size={18} className="shrink-0 mt-0.5 text-[#22443A]" />
                  <p className="text-sm">
                    <b>Ejemplo:</b>
                    {" “Gasté 1500 en supermercado” → detecto "}
                    <b>RD$ 1,500</b>
                    {" y categoría "}
                    <b>Comida</b>. Tú confirmas y lo paso a tu mes.
                  </p>
                </div>
              </div>
              {!formAbierto && (
                <button
                  onClick={() => setFormAbierto(true)}
                  className="md:hidden bg-white rounded-3xl border-2 border-[#22443A]/15 px-5 py-4 text-left font-bold flex items-center justify-between"
                >
                  Escribir un gasto o ingreso a mano
                  <ChevronRight size={20} />
                </button>
              )}
              <article
                className={`lg:col-span-3 bg-white rounded-3xl border-2 border-[#22443A]/15 p-5 sm:p-6 ${formAbierto ? "" : "hidden md:block"}`}
              >
                <p className="text-xs font-extrabold tracking-widest text-[#22443A]">
                  O ESCRÍBELO TÚ · UN GASTO O INGRESO
                </p>
                <h3 className="serif text-3xl mt-1">¿Qué anotaste?</h3>
                <label className="block mt-4">
                  <span className="sr-only">¿Qué anotaste?</span>
                  <textarea
                    value={nota}
                    onChange={(f) => alEscribirNota(f.target.value)}
                    rows={3}
                    placeholder="¿Qué anotaste? Ej: Gasté 1500 en supermercado"
                    className="w-full bg-[#FFF8E8] border border-[#22443A]/25 rounded-2xl p-4 text-[15px] [overflow-wrap:anywhere]"
                  />
                </label>
                {categoriaSugerida && (
                  <div className="mt-3 bg-[#FFD93D]/50 border border-[#22443A]/25 rounded-2xl p-3 flex flex-wrap items-center gap-2 justify-between">
                    <p className="text-sm font-semibold [overflow-wrap:anywhere]">
                      {"Creo que es "}
                      <b>{categoriaSugerida}</b>
                      {tipoSugerido ? (
                        <>
                          {" · "}
                          {tipoSugerido}
                        </>
                      ) : null}
                      {" — ¿correcto?"}
                    </p>
                    <span className="flex gap-2">
                      <button
                        onClick={() => confirmarSugerencia(true)}
                        className="bg-[#22443A] text-white px-4 py-2 rounded-full text-sm font-bold"
                      >
                        Sí
                      </button>
                      <button
                        onClick={() => confirmarSugerencia(false)}
                        className="bg-white border px-4 py-2 rounded-full text-sm font-bold"
                      >
                        No
                      </button>
                    </span>
                  </div>
                )}
                <div className="grid sm:grid-cols-2 gap-4 mt-4">
                  <label className="block min-w-0">
                    <span className="block text-[12px] font-bold tracking-wide uppercase text-[#22443A] mb-1">
                      Monto detectado
                    </span>
                    <div className="flex items-center rounded-xl border border-[#22443A]/25 bg-white px-3">
                      <span className="text-[#22443A] font-bold mr-1">RD$</span>
                      <input
                        value={monto}
                        onChange={(f) => setMonto(f.target.value)}
                        inputMode="decimal"
                        placeholder="Ej. 1500"
                        className="w-full min-w-0 py-2.5 bg-transparent border-0 text-[15px]"
                      />
                    </div>
                    <span className="text-xs text-black/60">
                      Se rellena solo cuando escribes un número.
                    </span>
                  </label>
                  <label className="block min-w-0">
                    <span className="block text-[12px] font-bold tracking-wide uppercase text-[#22443A] mb-1">
                      Categoría
                    </span>
                    <select
                      value={categoria}
                      onChange={(f) => setCategoria(f.target.value)}
                      className="w-full rounded-xl border border-[#22443A]/25 bg-white px-3 py-2.5 text-[15px]"
                    >
                      <option value="">Elige categoría…</option>
                      {CATEGORIAS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block min-w-0">
                    <span className="block text-[12px] font-bold tracking-wide uppercase text-[#22443A] mb-1">
                      Mes
                    </span>
                    <select
                      value={mesPuente}
                      onChange={(f) => setMesPuente(Number(f.target.value))}
                      className="w-full rounded-xl border border-[#22443A]/25 bg-white px-3 py-2.5 text-[15px]"
                    >
                      {MESES.map((f, p) => (
                        <option key={f} value={p}>
                          {f}
                          {" 2027"}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block min-w-0">
                    <span className="block text-[12px] font-bold tracking-wide uppercase text-[#22443A] mb-1">
                      Tipo
                    </span>
                    <select
                      value={tipo}
                      onChange={(f) => setTipo(f.target.value)}
                      className="w-full rounded-xl border border-[#22443A]/25 bg-white px-3 py-2.5 text-[15px]"
                    >
                      <option value="Gasto">Gasto</option>
                      <option value="Ingreso">Ingreso</option>
                      <option value="Desahogo">Desahogo</option>
                    </select>
                  </label>
                </div>
                <p className="text-xs mt-3 text-black/60">
                  Palabras que detecto: supermercado → Comida · gasolina / uber → Transporte ·
                  alquiler → Casa · salón / uñas → Belleza · ropa → Gustitos · tarjeta → Deudas ·
                  cine → Ocio · sueldo → Sueldo.
                </p>
                <button
                  onClick={pasarAMiMes}
                  disabled={guardando}
                  className="mt-4 w-full bg-[#FFD93D] text-[#1E1E1E] border-2 border-[#1E1E1E] font-extrabold px-5 py-3.5 rounded-full text-base flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {guardando ? "Guardando…" : "Pasar a mi mes"} <ArrowRight size={18} />
                </button>
                {mensaje && (
                  <p className="mt-3 text-sm font-semibold bg-[#D4E2D4]/70 rounded-xl p-3 [overflow-wrap:anywhere]">
                    {mensaje}
                  </p>
                )}
                {verBalance && (
                  <button
                    onClick={() => {
                      setMes(mesPuente);
                      setPestana("balance");
                      setSeccion("meses");
                    }}
                    className="mt-3 w-full bg-[#22443A] text-white font-bold px-4 py-3 rounded-full text-sm"
                  >
                    {"Ver mi Balance de "}
                    {MESES[mesPuente]}
                    {" →"}
                  </button>
                )}
              </article>
            </div>
            <div className="mt-8">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[#22443A] tracking-[.25em] text-xs font-bold">TU GALERÍA</p>
                  <h3 className="serif text-2xl sm:text-4xl">Polaroids de tu puente</h3>
                </div>
                <select
                  aria-label="Mes de la galería"
                  value={mesVisible}
                  onChange={(f) => setMesGaleria(Number(f.target.value))}
                  className="rounded-xl border border-[#22443A]/25 bg-white px-3 py-2.5 text-[15px] font-bold"
                >
                  {MESES.map((f, p) => (
                    <option key={f} value={p}>
                      {f} ({entradas.filter((S) => S.month === p).length})
                    </option>
                  ))}
                </select>
              </div>
              {entradas.length === 0 ? (
                <p className="mt-4 bg-white border rounded-2xl p-5 text-sm">
                  Aún no tienes polaroids. Escribe arriba lo que anotaste en tu agenda física y
                  pulsa “Pasar a mi mes” — aquí aparecerá como una polaroid.
                </p>
              ) : polaroids.length === 0 ? (
                <p className="mt-4 bg-white border rounded-2xl p-5 text-sm">
                  No hay polaroids en {MESES[mesVisible]}. Elige otro mes para ver las demás.
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
                  {polaroids.map((f, p) => (
                    <article
                      key={f.id}
                      className={`bg-white rounded-2xl border p-4 shadow-sm ${p % 2 === 0 ? "rotate-[-1deg]" : "rotate-[1deg]"}`}
                    >
                      <div className="bg-[#F5EFE6] rounded-xl min-h-[120px] flex flex-col items-center justify-center p-3 text-center border border-dashed border-[#22443A]/25">
                        <Camera size={26} className="text-[#22443A]" />
                        <p className="text-[11px] font-bold tracking-widest mt-2 text-[#22443A]">
                          {f.date || "SIN FECHA"}
                          {" · "}
                          {MESES[f.month] || ""}
                        </p>
                        <p className="serif text-2xl font-bold mt-1">
                          {f.type === "Desahogo" ? "Desahogo" : `RD$ ${formato(f.amount)}`}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-3">
                        <span className="bg-[#FFD93D] px-2 py-1 rounded-full text-[11px] font-bold">
                          {f.category}
                        </span>
                        <span className="text-[11px] font-bold text-[#22443A] uppercase">
                          {f.type}
                        </span>
                      </div>
                      <p className="text-sm mt-2 leading-relaxed [overflow-wrap:anywhere]">
                        {f.note}
                      </p>
                      <button
                        onClick={() => borrarPolaroid(f.id)}
                        className="mt-3 text-xs font-bold text-[#22443A] underline flex items-center gap-1"
                      >
                        <Trash2 size={13} />
                        {" Borrar polaroid"}
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
        {/* ===== SECCIÓN: cierre ===== */}
        {seccion === "cierre" && (
          <section className="mt-6 text-[#1E1E1E]">
            <div className="rounded-[28px] bg-[#FFD93D] text-[#1E1E1E] border-2 border-[#1E1E1E] p-5 sm:p-8 shadow-md">
              <p className="text-xs font-extrabold tracking-[.25em]">
                CIERRE DE AÑO • 2027 • EDICIÓN PREMIUM CON CATEGORÍAS
              </p>
              <h2 className="serif font-bold leading-none mt-2 text-[clamp(36px,7vw,64px)]">
                Mi Balance Anual
              </h2>
              <p className="serif text-[clamp(20px,3.5vw,30px)] leading-tight mt-3">
                Tu año financiero resumido de forma automática y digital. Ahora con desglose por
                categorías de tus fotos + gastos mensuales. Sin culpa, solo claridad.
              </p>
              <div className="flex flex-wrap gap-2 mt-4">
                <span className="bg-white px-3 py-1 rounded-full text-xs font-extrabold">
                  {mesesPositivos}
                  {" meses en positivo"}
                </span>
                <span className="bg-[#22443A] text-white px-3 py-1 rounded-full text-xs font-extrabold">
                  {mesesNegativos}
                  {" meses para mejorar"}
                </span>
                <span className="bg-white px-3 py-1 rounded-full text-xs font-extrabold">
                  {mesesConAhorro}/12 con ahorro
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
              <div className="bg-white rounded-3xl border p-4 sm:p-5">
                <p className="text-xs font-bold tracking-widest text-[#22443A]">
                  TOTAL INGRESOS AÑO
                </p>
                <p className="serif text-xl sm:text-3xl mt-1 [overflow-wrap:anywhere]">
                  {"RD$ "}
                  {formato(totalIngresos)}
                </p>
                <p className="hidden sm:block text-xs mt-1">
                  {"Promedio RD$ "}
                  {formato(Math.round(totalIngresos / 12))}/mes · Suma de tus 12 Balances
                </p>
              </div>
              <div className="bg-white rounded-3xl border p-4 sm:p-5">
                <p className="text-xs font-bold tracking-widest text-[#22443A]">TOTAL GASTOS AÑO</p>
                <p className="serif text-xl sm:text-3xl mt-1 [overflow-wrap:anywhere]">
                  {"RD$ "}
                  {formato(totalGastos)}
                </p>
                <p className="hidden sm:block text-xs mt-1">
                  Fijos + Variables · Suma de tus 12 Balances
                </p>
              </div>
              <div className="bg-white rounded-3xl border p-4 sm:p-5">
                <p className="text-xs font-bold tracking-widest text-[#22443A]">
                  TOTAL AHORRADO AÑO
                </p>
                <p className="serif text-xl sm:text-3xl mt-1 [overflow-wrap:anywhere]">
                  {"RD$ "}
                  {formato(totalAhorro)}
                </p>
                <p className="hidden sm:block text-xs mt-1">
                  Tu colchoncito · Suma de tus 12 Balances
                </p>
              </div>
              <div className="bg-[#22443A] text-white rounded-3xl p-4 sm:p-5">
                <p className="text-xs font-bold tracking-widest text-[#FFD93D]">BALANCE FINAL</p>
                <p className="serif text-xl sm:text-3xl mt-1 [overflow-wrap:anywhere]">
                  {"RD$ "}
                  {formato(balanceFinal)}
                </p>
                <p className="hidden sm:block text-xs mt-1">
                  Te quedó después de todo · Ingresos − Gastos − Ahorro
                </p>
              </div>
            </div>
            <article className="bg-white rounded-3xl border p-5 sm:p-6 mt-4">
              <h3 className="serif text-3xl">Gráfico · Balance mes por mes</h3>
              <p className="text-sm mt-1">
                Verde Bosque = mes positivo · Mostaza oscuro = mes negativo. Toca un mes en la tabla
                para editar su Balance.
              </p>
              {totalIngresos === 0 && totalGastos === 0 && totalAhorro === 0 ? (
                <p className="text-sm mt-4 bg-[#FFF8E8] border rounded-xl p-4">
                  Aún no hay números en tus Balances mensuales. Ve a un mes → Balance y escribe
                  Total ingresos, Total gastos y Total ahorro.
                </p>
              ) : null}
              <div className="flex items-end gap-2 sm:gap-3 h-44 mt-5 border-b-2 border-[#1E1E1E] px-1">
                {balances.map((f) => {
                  let p = Math.max(1, ...balances.map((R) => Math.abs(R.balance)));
                  let S = Math.max(
                    f.balance === 0 ? 0 : 6,
                    Math.round((Math.abs(f.balance) / p) * 100),
                  );
                  return (
                    <div
                      key={f.idx}
                      className="flex-1 min-w-0 flex flex-col items-center justify-end h-full"
                    >
                      <span className="hidden sm:block text-[11px] font-bold mb-1 [overflow-wrap:anywhere]">
                        {f.balance >= 0 ? `+${formato(f.balance)}` : formato(f.balance)}
                      </span>
                      <div
                        className={`w-full max-w-[44px] rounded-t-lg ${f.balance >= 0 ? "bg-[#22443A]" : "bg-[#B58900]"}`}
                        style={{
                          height: `${S}%`,
                        }}
                        title={`${f.name}: RD$ ${formato(f.balance)}`}
                      />
                      <span className="text-[10px] sm:text-[11px] font-bold mt-2 text-center leading-tight">
                        {f.name.slice(0, 3)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </article>
            <article className="bg-white rounded-3xl border p-5 sm:p-6 mt-4">
              <h3 className="serif text-3xl">Mes por mes</h3>
              <div className="overflow-x-auto mt-4">
                <table className="w-full md:min-w-[720px] text-sm">
                  <thead>
                    <tr className="bg-[#D4E2D4]">
                      <th className="px-1 py-2 md:p-3 text-left">Mes</th>
                      <th className="px-1 py-2 md:p-3 text-left">Ingresos</th>
                      <th className="px-1 py-2 md:p-3 text-left">Gastos</th>
                      <th className="hidden md:table-cell p-3 text-left">Ahorro</th>
                      <th className="px-1 py-2 md:p-3 text-left">Balance</th>
                      <th className="hidden md:table-cell p-3 text-left">Puente · Gastos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {balances.map((f) => (
                      <tr key={f.idx} className="border-t">
                        <td className="px-1 py-2 md:p-2">
                          <button
                            onClick={() => {
                              setMes(f.idx);
                              setPestana("balance");
                              setSeccion("meses");
                            }}
                            className="font-bold text-[#22443A] underline"
                          >
                            {f.name}
                            {" →"}
                          </button>
                        </td>
                        <td className="px-1 py-2 md:p-2">
                          <span className="hidden md:inline">RD$ </span>
                          {formato(f.inn)}
                        </td>
                        <td className="px-1 py-2 md:p-2">
                          <span className="hidden md:inline">RD$ </span>
                          {formato(f.out)}
                        </td>
                        <td className="hidden md:table-cell p-2">
                          <span className="hidden md:inline">RD$ </span>
                          {formato(f.save)}
                        </td>
                        <td
                          className={`px-1 py-2 md:p-2 font-bold ${f.balance >= 0 ? "text-[#22443A]" : "text-[#8A6500]"}`}
                        >
                          <span className="hidden md:inline">RD$ </span>
                          {formato(f.balance)}{" "}
                          <span className="hidden md:inline">
                            {f.balance >= 0 ? "· Positivo" : "· Negativo"}
                          </span>
                        </td>
                        <td className="hidden md:table-cell p-2">
                          <span className="hidden md:inline">RD$ </span>
                          {formato(f.puenteGasto)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 bg-[#FFF8E8] font-bold">
                      <td className="px-1 py-2 md:p-2">TOTAL AÑO</td>
                      <td className="px-1 py-2 md:p-2">
                        <span className="hidden md:inline">RD$ </span>
                        {formato(totalIngresos)}
                      </td>
                      <td className="px-1 py-2 md:p-2">
                        <span className="hidden md:inline">RD$ </span>
                        {formato(totalGastos)}
                      </td>
                      <td className="hidden md:table-cell p-2">
                        <span className="hidden md:inline">RD$ </span>
                        {formato(totalAhorro)}
                      </td>
                      <td
                        className={`px-1 py-2 md:p-2 ${balanceFinal >= 0 ? "text-[#22443A]" : "text-[#8A6500]"}`}
                      >
                        <span className="hidden md:inline">RD$ </span>
                        {formato(balanceFinal)}
                      </td>
                      <td className="hidden md:table-cell p-2">
                        <span className="hidden md:inline">RD$ </span>
                        {formato(totalPuente)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </article>
            <div className="grid md:grid-cols-2 gap-4 mt-4">
              <article className="bg-white rounded-3xl border p-5">
                <h3 className="serif text-3xl">¿En qué se te fue el dinero?</h3>
                <p className="text-sm mt-1">
                  {"Gastos del Puente, por categoría. Total: "}
                  <b>
                    {"RD$ "}
                    {formato(totalPuente)}
                  </b>
                </p>
                {gastosPorCategoria.length === 0 ? (
                  <p className="text-sm mt-4">
                    Aún no tienes gastos en el Puente. Cuando pases una nota con “Pasar a mi mes”,
                    aquí aparecerá por categoría.
                  </p>
                ) : (
                  <div className="space-y-3 mt-4">
                    {gastosPorCategoria.map(({ cat: f, total: p }) => (
                      <div key={f}>
                        <div className="flex justify-between gap-3 text-sm">
                          <span className="font-bold [overflow-wrap:anywhere]">{f}</span>
                          <span>
                            <b>
                              {"RD$ "}
                              {formato(p)}
                            </b>
                            {" · "}
                            {totalPuente > 0 ? Math.round((p / totalPuente) * 100) : 0}%
                          </span>
                        </div>
                        <div className="h-3 bg-[#D4E2D4] rounded-full overflow-hidden mt-1">
                          <div
                            className="h-full bg-[#FFD93D]"
                            style={{
                              width: `${totalPuente > 0 ? (p / totalPuente) * 100 : 0}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <label className="block mt-5 text-xs font-bold uppercase">
                  ¿Qué categoría quiero bajar el próximo año?
                </label>
                <textarea
                  value={texto("annual-cat-note")}
                  onChange={(f) => guardar("annual-cat-note", f.target.value)}
                  rows={2}
                  placeholder="Ej. Quiero bajar Comida fuera y subir mi ahorro…"
                  className="w-full mt-1 bg-white border border-[#22443A]/20 rounded-xl p-3 text-sm [overflow-wrap:anywhere]"
                />
              </article>
              <article className="bg-white rounded-3xl border p-5">
                <h3 className="serif text-3xl">Patrimonio · Enero / Julio / Diciembre</h3>
                <p className="text-sm mt-1">
                  Patrimonio = Activos − Pasivos. Se edita en Mapa financiero.
                </p>
                <div className="space-y-3 mt-4">
                  {[
                    ["enero", "ENERO · Inicio"],
                    ["julio", "JULIO · Mitad"],
                    ["diciembre", "DICIEMBRE · Cierre"],
                  ].map(([f, p]) => {
                    let S = numero(`map-${f}-a`);
                    let R = numero(`map-${f}-p`);
                    return (
                      <div
                        key={f}
                        className="flex flex-wrap items-center justify-between gap-3 bg-[#F5EFE6] rounded-2xl p-4"
                      >
                        <div>
                          <p className="text-xs font-bold tracking-widest text-[#22443A]">{p}</p>
                          <p className="text-xs mt-1">
                            {"Activos RD$ "}
                            {formato(S)}
                            {" · Pasivos RD$ "}
                            {formato(R)}
                          </p>
                        </div>
                        <b className="serif text-2xl">
                          {"RD$ "}
                          {formato(S - R)}
                        </b>
                      </div>
                    );
                  })}
                </div>
                <button
                  onClick={() => setSeccion("mapa")}
                  className="mt-4 bg-white border font-bold px-4 py-2 rounded-full text-sm"
                >
                  Editar en Mapa financiero →
                </button>
              </article>
            </div>
            <div className="grid md:grid-cols-2 gap-4 mt-4">
              <article className="bg-white rounded-3xl border p-5">
                <h3 className="serif text-3xl">Tus mejores meses</h3>
                <p className="text-sm mt-1">Top 3 con más balance positivo.</p>
                <div className="space-y-2 mt-4">
                  {mejoresMeses.map((f, p) => (
                    <div
                      key={f.idx}
                      className="flex justify-between gap-3 bg-[#F5EFE6] rounded-xl px-3 py-2 text-sm"
                    >
                      <span>
                        <b>#{p + 1}</b> {f.name}
                      </span>
                      <b>
                        {"RD$ "}
                        {formato(f.balance)}
                      </b>
                    </div>
                  ))}
                </div>
              </article>
              <article className="bg-white rounded-3xl border p-5">
                <h3 className="serif text-3xl">Meses para mejorar</h3>
                {mesesPorMejorar.length === 0 ? (
                  <p className="text-sm mt-3 font-semibold bg-[#D4E2D4]/70 rounded-xl p-3">
                    ¡Ningún mes en negativo! Lo estás haciendo increíble.
                  </p>
                ) : (
                  <div className="space-y-2 mt-4">
                    {mesesPorMejorar.map((f, p) => (
                      <div
                        key={f.idx}
                        className="flex justify-between gap-3 bg-[#F5EFE6] rounded-xl px-3 py-2 text-sm"
                      >
                        <span>
                          <b>#{p + 1}</b> {f.name}
                        </span>
                        <b>
                          {"RD$ "}
                          {formato(f.balance)}
                        </b>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            </div>
            <article className="bg-white rounded-3xl border p-5 sm:p-6 mt-4">
              <h3 className="serif text-3xl">¿En qué se te fue el dinero?</h3>
              <p className="text-sm mt-1">
                {
                  "Desglose automático por categorías — suma del tracker + Puente. Calculado solo. Total: "
                }
                <b>
                  {"RD$ "}
                  {formato(totalEtiquetado)}
                </b>
              </p>
              {totalEtiquetado === 0 ? (
                <p className="text-sm mt-4">
                  Aún no hay gastos por categoría. Pasa una nota por el Puente y aquí aparecerá.
                </p>
              ) : (
                <div className="space-y-3 mt-4">
                  {gastosEtiquetados.map((f) => (
                    <div key={f.name}>
                      <div className="flex justify-between gap-3 text-sm">
                        <span className="font-bold [overflow-wrap:anywhere]">
                          {f.name} {top3[0]?.name === f.name ? "· Top 3 ⭐" : ""}
                        </span>
                        <span>
                          <b>
                            {"RD$ "}
                            {formato(f.total)}
                          </b>
                          {" · "}
                          {totalEtiquetado > 0 ? Math.round((f.total / totalEtiquetado) * 100) : 0}%
                        </span>
                      </div>
                      <div className="h-3 bg-[#D4E2D4] rounded-full overflow-hidden mt-1">
                        <div
                          className="h-full bg-[#22443A]"
                          style={{
                            width: `${totalEtiquetado > 0 ? (f.total / totalEtiquetado) * 100 : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-xs mt-3">
                {"Top 3 destacados: "}
                {top3.map((f) => f.name).join(" · ")}
              </p>
            </article>
            <article className="bg-white rounded-3xl border p-5 sm:p-6 mt-4">
              <h3 className="serif text-3xl sm:text-4xl">Mi cierre escrito · 2027</h3>
              <p className="text-sm mt-1 mb-5">Escribe tu cierre. Se guarda automáticamente.</p>
              <div className="grid sm:grid-cols-2 gap-4">
                <Campo {...campo("annual-in")} label="Total ingresos del año" moneyPrefix="RD$" />
                <Campo {...campo("annual-out")} label="Total gastos del año" moneyPrefix="RD$" />
                <Campo {...campo("annual-save")} label="Total ahorro del año" moneyPrefix="RD$" />
                <Campo
                  {...campo("annual-debt")}
                  label="Deudas saldadas en el año"
                  moneyPrefix="RD$"
                />
                <Campo {...campo("annual-pat")} label="Patrimonio final" moneyPrefix="RD$" />
                <Campo
                  {...campo("annual-word")}
                  label="Mi palabra del 2028"
                  placeholder="Ej. Libertad"
                />
              </div>
              <button
                onClick={() => {
                  guardarVarios({
                    "annual-in": String(totalIngresos),
                    "annual-out": String(totalGastos),
                    "annual-save": String(totalAhorro),
                  });
                }}
                className="mt-4 bg-[#22443A] text-white font-bold px-4 py-2.5 rounded-full text-sm"
              >
                Usar los totales automáticos en mi cierre ↑
              </button>
              <div className="mt-4 bg-[#22443A] text-white rounded-2xl p-5 flex flex-wrap justify-between gap-3">
                <span>
                  <p className="text-xs tracking-widest text-[#FFD93D]">
                    RESULTADO ANUAL (MI CIERRE)
                  </p>
                  <p className="text-sm mt-1">Ingresos − Gastos − Ahorro</p>
                </span>
                <b className="serif text-4xl">
                  {"RD$ "}
                  {formato(numero("annual-in") - numero("annual-out") - numero("annual-save"))}
                </b>
              </div>
              <label className="block mt-5 text-xs font-bold uppercase">
                Carta para mi yo del próximo año
              </label>
              <textarea
                value={texto("annual-letter")}
                onChange={(f) => guardar("annual-letter", f.target.value)}
                rows={5}
                placeholder="Querida yo…"
                className="w-full mt-1 bg-[#F5EFE6] border rounded-xl p-3 [overflow-wrap:anywhere]"
              />
            </article>
            <div className="mt-4 bg-[#FFD93D] border-2 border-[#1E1E1E] rounded-3xl p-5 sm:p-6">
              <p className="serif text-2xl leading-snug">
                {"Tuviste "}
                {mesesPositivos}
                {" meses en positivo y "}
                {mesesNegativos}
                {" en negativo. Tu balance final es de RD$ "}
                {formato(balanceFinal)}
                {". Tu categoría donde más gastaste fue "}
                {categoriaTop}. Recuerda: cerraste cuidándote, y eso ya es abundancia. — Rosaura
              </p>
              <div className="flex flex-wrap gap-2 mt-4">
                <button
                  onClick={() => {
                    setMes(11);
                    setPestana("portada");
                    setSeccion("meses");
                  }}
                  className="bg-[#22443A] text-white font-bold px-4 py-2.5 rounded-full text-sm"
                >
                  Volver a Diciembre
                </button>
                <button
                  onClick={() => setCelebrando(true)}
                  className="bg-white border-2 border-[#1E1E1E] font-extrabold px-4 py-2.5 rounded-full text-sm"
                >
                  🎉 Celebrar mi año
                </button>
              </div>
              {celebrando && (
                <p className="mt-3 font-bold bg-white rounded-xl p-3 text-sm">
                  ¡Celebramos tu año! 🎉 Guardaste, aprendiste y te cuidaste. Eso ya es abundancia.
                </p>
              )}
            </div>
          </section>
        )}
        {/* ===== SECCIÓN: metas-ahorro ===== */}
        {seccion === "metas-ahorro" && (
          <section className="mt-6 text-[#1E1E1E]">
            <div className="rounded-[28px] bg-[#22443A] text-white p-5 sm:p-8 shadow-md">
              <p className="text-xs font-extrabold tracking-[.25em] text-[#FFD93D]">
                METAS DE AHORRO + RETO DE AHORRO · 2027
              </p>
              <h2 className="serif font-bold leading-none mt-2 text-[clamp(36px,7vw,64px)]">
                Metas de Ahorro + Reto de Ahorro
              </h2>
              <p className="serif text-[clamp(20px,3.5vw,30px)] leading-tight mt-3 text-[#FFF8E8]">
                Cada aporte es una semilla.
              </p>
              <p className="text-sm mt-3 max-w-2xl text-white/85">
                Tres metas, tres retos, una sola hoja. Escribe tu META y lo que ya llevas AHORRADO.
                El % se calcula solo y el dibujo se llena. Toca el dibujo o el botón + para marcar
                tu avance.
              </p>
            </div>
            <div className="grid md:grid-cols-3 gap-4 mt-4">
              {metasAhorro.map((f, p) => {
                let S = numero(f.metaKey);
                let R = numero(f.savedKey);
                let Q = S > 0 ? Math.min(100, Math.round((R / S) * 100)) : 0;
                let U = () => guardar(f.savedKey, String(R + f.step));
                return (
                  <article
                    key={f.id}
                    className="bg-white rounded-3xl border p-5 relative overflow-hidden"
                  >
                    <span className="absolute top-4 right-4 z-10 bg-[#FFD93D] text-[#1E1E1E] px-3 py-1 rounded-full text-sm font-extrabold">
                      {Q}%
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-3xl">
                        {p === 0 ? "\uD83E\uDED9" : p === 1 ? "✈" : "\uD83D\uDC37"}
                      </span>
                      <div>
                        <h3 className="serif text-2xl leading-tight">{f.title}</h3>
                        <p className="text-sm text-black/60">{f.sub}</p>
                      </div>
                    </div>
                    <button
                      onClick={U}
                      aria-label={`Añadir ${f.prefix} ${formato(f.step)} a ${f.title} — el dibujo se llena`}
                      className="block w-full mt-4 bg-[#FFF8E8] border-2 border-dashed border-[#22443A]/30 rounded-2xl p-2 text-left hover:border-[#22443A] focus:outline-none"
                    >
                      {f.visual === "jar" && (
                        <svg
                          viewBox="0 0 180 190"
                          className="w-full h-32 sm:h-44"
                          role="img"
                          aria-label={`Tarro de Fondo de Emergencia lleno al ${Q} por ciento`}
                        >
                          <defs>
                            <clipPath id={`jar-${f.id}`}>
                              <path d="M50 30 h80 v115 a30 30 0 0 1 -30 30 h-20 a30 30 0 0 1 -30 -30 z" />
                            </clipPath>
                          </defs>
                          <rect
                            x="45"
                            y={175 - (Q / 100) * 145}
                            width="90"
                            height="160"
                            fill="#22443A"
                            clipPath={`url(#jar-${f.id})`}
                          />
                          <path
                            d="M50 30 h80 v115 a30 30 0 0 1 -30 30 h-20 a30 30 0 0 1 -30 -30 z"
                            fill="none"
                            stroke="#1E1E1E"
                            strokeWidth="3"
                          />
                          <rect
                            x="58"
                            y="14"
                            width="64"
                            height="12"
                            rx="6"
                            fill="#FFD93D"
                            stroke="#1E1E1E"
                            strokeWidth="2"
                          />
                          <text
                            x="90"
                            y="112"
                            textAnchor="middle"
                            fontSize="22"
                            fontWeight="bold"
                            fill={Q > 45 ? "#FFF8E8" : "#1E1E1E"}
                          >
                            {Q}%
                          </text>
                        </svg>
                      )}
                      {f.visual === "vacation" && (
                        <svg
                          viewBox="0 0 220 170"
                          className="w-full h-32 sm:h-44"
                          role="img"
                          aria-label={`Maleta de Viajes o Gustos llena al ${Q} por ciento`}
                        >
                          <defs>
                            <clipPath id={`vac-${f.id}`}>
                              <rect x="35" y="45" width="150" height="105" rx="14" />
                            </clipPath>
                          </defs>
                          <rect
                            x="35"
                            y={150 - (Q / 100) * 105}
                            width="150"
                            height="110"
                            fill="#FFD93D"
                            clipPath={`url(#vac-${f.id})`}
                          />
                          <rect
                            x="35"
                            y="45"
                            width="150"
                            height="105"
                            rx="14"
                            fill="none"
                            stroke="#1E1E1E"
                            strokeWidth="3"
                          />
                          <rect
                            x="85"
                            y="28"
                            width="50"
                            height="18"
                            rx="9"
                            fill="none"
                            stroke="#1E1E1E"
                            strokeWidth="3"
                          />
                          <rect
                            x="108"
                            y="45"
                            width="4"
                            height="105"
                            fill="#22443A"
                            opacity="0.35"
                          />
                          <text x="110" y="108" textAnchor="middle" fontSize="30">
                            ✈
                          </text>
                          <text
                            x="110"
                            y="140"
                            textAnchor="middle"
                            fontSize="14"
                            fontWeight="bold"
                            fill="#1E1E1E"
                          >
                            {Q}% · 🏖
                          </text>
                        </svg>
                      )}
                      {f.visual === "pig" && (
                        <svg
                          viewBox="0 0 220 170"
                          className="w-full h-32 sm:h-44"
                          role="img"
                          aria-label={`Alcancía cerdito para invertir llena al ${Q} por ciento`}
                        >
                          <defs>
                            <clipPath id={`pig-${f.id}`}>
                              <ellipse cx="105" cy="100" rx="78" ry="52" />
                            </clipPath>
                          </defs>
                          <rect
                            x="20"
                            y={152 - (Q / 100) * 104}
                            width="170"
                            height="110"
                            fill="#FFD93D"
                            clipPath={`url(#pig-${f.id})`}
                          />
                          <ellipse
                            cx="105"
                            cy="100"
                            rx="78"
                            ry="52"
                            fill="none"
                            stroke="#1E1E1E"
                            strokeWidth="3"
                          />
                          <path
                            d="M55 62 L42 32 L82 48 Z"
                            fill="#FFF8E8"
                            stroke="#1E1E1E"
                            strokeWidth="3"
                            strokeLinejoin="round"
                          />
                          <ellipse
                            cx="172"
                            cy="98"
                            rx="22"
                            ry="18"
                            fill="#FFF8E8"
                            stroke="#1E1E1E"
                            strokeWidth="3"
                          />
                          <circle cx="166" cy="98" r="3" fill="#1E1E1E" />
                          <circle cx="178" cy="98" r="3" fill="#1E1E1E" />
                          <circle cx="128" cy="82" r="5" fill="#1E1E1E" />
                          <rect
                            x="62"
                            y="142"
                            width="18"
                            height="20"
                            rx="7"
                            fill="#FFF8E8"
                            stroke="#1E1E1E"
                            strokeWidth="2"
                          />
                          <rect
                            x="128"
                            y="142"
                            width="18"
                            height="20"
                            rx="7"
                            fill="#FFF8E8"
                            stroke="#1E1E1E"
                            strokeWidth="2 "
                          />
                          <text
                            x="105"
                            y="108"
                            textAnchor="middle"
                            fontSize="20"
                            fontWeight="bold"
                            fill="#1E1E1E"
                          >
                            {Q}%
                          </text>
                        </svg>
                      )}
                      <span className="block text-center text-xs font-bold mt-1">
                        {"Toca el dibujo para añadir "}
                        {f.prefix} {formato(f.step)}
                        {" y verlo llenarse"}
                      </span>
                    </button>
                    <div className="grid grid-cols-2 gap-3 mt-4">
                      <label className="block min-w-0">
                        <span className="block text-[12px] font-bold tracking-wide uppercase text-[#22443A] mb-1">
                          META
                        </span>
                        <div className="flex items-center rounded-xl border border-[#22443A]/25 bg-white px-3">
                          <span className="font-bold mr-1 text-[13px]">{f.prefix}</span>
                          <input
                            value={texto(f.metaKey)}
                            onChange={(ne) => guardar(f.metaKey, ne.target.value)}
                            inputMode="decimal"
                            placeholder={f.example}
                            className="w-full min-w-0 py-2.5 bg-transparent border-0 text-[15px]"
                          />
                        </div>
                      </label>
                      <label className="block min-w-0">
                        <span className="block text-[12px] font-bold tracking-wide uppercase text-[#22443A] mb-1">
                          AHORRADO
                        </span>
                        <div className="flex items-center rounded-xl border border-[#22443A]/25 bg-white px-3">
                          <span className="font-bold mr-1 text-[13px]">{f.prefix}</span>
                          <input
                            value={texto(f.savedKey)}
                            onChange={(ne) => guardar(f.savedKey, ne.target.value)}
                            inputMode="decimal"
                            placeholder="Ej. 850"
                            className="w-full min-w-0 py-2.5 bg-transparent border-0 text-[15px]"
                          />
                        </div>
                      </label>
                    </div>
                    <p className="text-sm mt-3">
                      {"Llevas "}
                      <b>
                        {f.prefix} {formato(R)}
                      </b>
                      {" de "}
                      <b>
                        {f.prefix} {formato(S)}
                      </b>
                    </p>
                    <div className="h-3 bg-[#D4E2D4] rounded-full overflow-hidden mt-2">
                      <div
                        className="h-full bg-[#22443A]"
                        style={{
                          width: `${Q}%`,
                        }}
                      />
                      <div
                        className="h-1 bg-[#FFD93D] -mt-1"
                        style={{
                          width: `${Q}%`,
                        }}
                      />
                    </div>
                    <p className="text-xs mt-2 text-black/60">
                      {"Barra Verde Bosque + Mostaza · "}
                      {Q}% completado
                    </p>
                    <div className="flex gap-2 mt-3">
                      <button
                        onClick={U}
                        className="flex-1 bg-[#FFD93D] border-2 border-[#1E1E1E] font-extrabold px-3 py-2 rounded-full text-sm"
                      >
                        {"+ "}
                        {f.prefix} {formato(f.step)}
                      </button>
                      <button
                        onClick={() => guardar(f.savedKey, String(R + f.step * 5))}
                        className="flex-1 bg-white border-2 font-bold px-3 py-2 rounded-full text-sm"
                      >
                        {"+ "}
                        {f.prefix} {formato(f.step * 5)}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
            <div className="mt-4 bg-[#22443A] text-white rounded-3xl p-5 sm:p-6">
              <p className="text-xs font-bold tracking-[.25em] text-[#FFD93D]">TERMÓMETRO ANUAL</p>
              <h3 className="serif text-3xl sm:text-4xl mt-2">
                Llevas ${formato(ahorradoTotal)}
                {" de $"}
                {formato(metaTotal > 0 ? metaTotal : 6500)}. Cada aporte es una semilla.
              </h3>
              <div className="h-4 bg-white/20 rounded-full overflow-hidden mt-4">
                <div
                  className="h-full bg-[#FFD93D]"
                  style={{
                    width: `${metaTotal > 0 ? Math.min(100, Math.round((ahorradoTotal / metaTotal) * 100)) : 0}%`,
                  }}
                />
              </div>
              <p className="text-sm mt-3 text-white/85">
                🌱 Tip Rosaura: automatiza $10 cada lunes. Pequeño y constante gana.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={() => setSeccion("cierre")}
                className="bg-[#FFD93D] text-[#1E1E1E] border-2 border-[#1E1E1E] font-extrabold px-4 py-2.5 rounded-full text-sm"
              >
                ✨ Ver Mi Balance Anual →
              </button>
              <button
                onClick={() => setSeccion("vision-board")}
                className="bg-white border font-bold px-4 py-2.5 rounded-full text-sm"
              >
                Ir a Vision Board →
              </button>
            </div>
          </section>
        )}
        {/* ===== SECCIÓN: vision-board ===== */}
        {seccion === "vision-board" && (
          <section className="mt-6 text-[#1E1E1E]">
            <div className="rounded-[28px] bg-[#22443A] text-white p-5 sm:p-8 shadow-md">
              <p className="text-xs font-extrabold tracking-[.25em] text-[#FFD93D]">
                VISION BOARD FINANCIERO · ARRASTRA STICKERS
              </p>
              <h2 className="serif font-bold leading-none mt-2 text-[clamp(36px,7vw,60px)]">
                Vision Board Financiero
              </h2>
              <p className="text-sm mt-3 max-w-2xl text-white/85">
                Arrastra una pegatina al tablero o, en móvil, mantenla seleccionada y toca el
                destino. Queda pegada en tu agenda y la puedes mover.
              </p>
            </div>
            <div
              ref={visionRef}
              onDragOver={(f) => f.preventDefault()}
              onDrop={(f) => {
                f.preventDefault();
                let p = f.dataTransfer.getData("text/vision-index");
                if (p !== "") {
                  let S = PEGATINAS[Number(p)];
                  if (S) {
                    let R = f.currentTarget.getBoundingClientRect();
                    let Q = Math.max(0, Math.min(88, ((f.clientX - R.left) / R.width) * 100));
                    let U = Math.max(0, Math.min(84, ((f.clientY - R.top) / R.height) * 100));
                    guardarVision([
                      ...visionPegadas,
                      {
                        id: `s${Date.now()}`,
                        label: S.label,
                        emoji: S.emoji,
                        x: Q,
                        y: U,
                        color: colorPegatina,
                      },
                    ]);
                  }
                  return;
                }
                if (arrastrando) {
                  let S = f.currentTarget.getBoundingClientRect();
                  let R = Math.max(0, Math.min(88, ((f.clientX - S.left) / S.width) * 100));
                  let Q = Math.max(0, Math.min(84, ((f.clientY - S.top) / S.height) * 100));
                  guardarVision(
                    visionPegadas.map((U) =>
                      U.id === arrastrando
                        ? {
                            ...U,
                            x: R,
                            y: Q,
                          }
                        : U,
                    ),
                  );
                  setArrastrando(null);
                }
              }}
              onClick={(f) => {
                if (visionElegida) {
                  pegarEnTablero(visionRef.current, f, visionPegadas, guardarVision, visionElegida);
                }
              }}
              className="relative mt-4 min-h-[340px] rounded-3xl border-2 border-dashed border-[#22443A]/50 bg-[#F5EFE6] p-4 overflow-hidden"
            >
              {visionPegadas.length === 0 && (
                <p className="absolute inset-0 flex items-center justify-center text-center px-6 pointer-events-none text-[#22443A] font-semibold">
                  Suelta aquí tus pegatinas de sueños: casita, viaje, libertad.
                  <br />
                  Quedan pegadas en tu agenda.
                </p>
              )}
              {visionPegadas.map((f) => (
                <div
                  key={f.id}
                  draggable
                  onDragStart={(p) => {
                    setArrastrando(f.id);
                    p.dataTransfer.setData("text/vision-move", f.id);
                  }}
                  className="absolute cursor-grab active:cursor-grabbing select-none"
                  style={{
                    left: `${f.x}%`,
                    top: `${f.y}%`,
                  }}
                >
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-sm font-bold shadow border-2 border-[#1E1E1E]"
                    style={{
                      background: f.color === "#FFF8E8" ? "#FFF8E8" : f.color,
                      color: f.color === "#1E1E1E" || f.color === "#22443A" ? "#FFF8E8" : "#1E1E1E",
                    }}
                  >
                    <span className="text-lg">{f.emoji}</span>
                    {f.label}
                  </span>
                  <button
                    onClick={(p) => {
                      p.stopPropagation();
                      guardarVision(visionPegadas.filter((S) => S.id !== f.id));
                    }}
                    aria-label={`Quitar ${f.label}`}
                    className="ml-1 bg-white text-[#1E1E1E] rounded-full w-5 h-5 text-xs font-bold border"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <p className="text-xs mt-2">
              En móvil: elige una pegatina abajo y luego toca el tablero donde quieres pegarla.
            </p>
            <div className="mt-4 bg-white rounded-3xl border p-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h3 className="serif text-3xl">Pegatinas · Arrastra</h3>
                <span className="text-xs font-bold">
                  {visionPegadas.length}
                  {" pegadas"}
                </span>
              </div>
              <div className="flex flex-wrap gap-2 mt-4">
                {PEGATINAS.map((f, p) => (
                  <button
                    key={f.label}
                    draggable
                    onDragStart={(S) => {
                      S.dataTransfer.setData("text/vision-index", String(p));
                      setVisionElegida(f);
                    }}
                    onClick={() => setVisionElegida(f)}
                    className={`px-3 py-2 rounded-full border-2 text-sm font-bold ${visionElegida?.label === f.label ? "bg-[#FFD93D] border-[#1E1E1E]" : "bg-[#FFF8E8] border-[#22443A]/25"}`}
                  >
                    <span className="mr-1">{f.emoji}</span>
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-4">
                <span className="text-xs font-bold uppercase">Colores rápidos:</span>
                {COLORES.map((f) => (
                  <button
                    key={f.hex}
                    onClick={() => setColorPegatina(f.hex)}
                    aria-label={f.name}
                    className={`w-9 h-9 rounded-full border-2 ${colorPegatina === f.hex ? "border-[#1E1E1E] scale-110" : "border-white shadow"}`}
                    style={{
                      background: f.hex,
                    }}
                  />
                ))}
                <span className="text-xs ml-1">
                  {COLORES.find((f) => f.hex === colorPegatina)?.name}
                </span>
                <button
                  onClick={() => {
                    if (visionPegadas.length > 0) {
                      guardarVision(visionPegadas.slice(0, -1));
                    }
                  }}
                  className="ml-2 px-4 py-2 rounded-full text-sm font-bold bg-white border-2"
                >
                  Deshacer
                </button>
                <button
                  onClick={() => guardarVision([])}
                  className="px-4 py-2 rounded-full text-sm font-bold bg-white border-2"
                >
                  Limpiar
                </button>
              </div>
            </div>
            <p className="mt-4 bg-[#FFD93D]/50 border border-[#22443A]/20 rounded-2xl p-4 text-sm font-semibold">
              Rosaura dice: No hay gasto malo si fue consciente. Registra sin culpa, celebra cada
              pagado.
            </p>
          </section>
        )}
        {/* ===== SECCIÓN: rincon ===== */}
        {seccion === "rincon" && (
          <section className="mt-6 text-[#1E1E1E]">
            <div className="rounded-[28px] bg-[#22443A] text-white p-5 sm:p-8 shadow-md">
              <p className="text-xs font-extrabold tracking-[.25em] text-[#FFD93D]">
                MI RINCÓN CREATIVO · DIBUJA · COLOREA · PEGA
              </p>
              <h2 className="serif font-bold leading-none mt-2 text-[clamp(36px,7vw,60px)]">
                Mi Rincón Creativo
              </h2>
              <p className="text-sm mt-3 max-w-2xl text-white/85">
                Tu dinero también se siente. Dibújalo, colorea tu alcancía y pega cómo te sentiste.
              </p>
            </div>
            <article className="bg-white rounded-3xl border p-5 sm:p-6 mt-4">
              <h3 className="serif text-3xl">Lienzo para dibujar</h3>
              <div className="mt-4">
                <Lienzo />
              </div>
            </article>
            <article className="bg-white rounded-3xl border p-5 sm:p-6 mt-4">
              <h3 className="serif text-3xl">Colorea tu alcancía</h3>
              <div className="mt-4">
                <ColorearAlcancia />
              </div>
            </article>
            <article className="bg-white rounded-3xl border p-5 sm:p-6 mt-4">
              <h3 className="serif text-3xl">Pegatinas · Arrastra aquí también</h3>
              <p className="text-sm mt-1">
                Elige una pegatina y toca el tablero para pegarla. Arrastra las pegadas para
                moverlas.
              </p>
              <div className="flex flex-wrap gap-2 mt-4">
                {PEGATINAS.map((f, p) => (
                  <button
                    key={f.label}
                    draggable
                    onDragStart={(S) => {
                      S.dataTransfer.setData("text/creative-index", String(p));
                      setCreativaElegida(f);
                    }}
                    onClick={() => setCreativaElegida(f)}
                    className={`px-3 py-2 rounded-full border-2 text-sm font-bold ${creativaElegida?.label === f.label ? "bg-[#FFD93D] border-[#1E1E1E]" : "bg-[#FFF8E8] border-[#22443A]/25"}`}
                  >
                    <span className="mr-1">{f.emoji}</span>
                    {f.label}
                  </button>
                ))}
              </div>
              <div
                ref={creativoRef}
                onDragOver={(f) => f.preventDefault()}
                onDrop={(f) => {
                  f.preventDefault();
                  let p = f.dataTransfer.getData("text/creative-index");
                  let S = f.currentTarget.getBoundingClientRect();
                  let R = Math.max(0, Math.min(88, ((f.clientX - S.left) / S.width) * 100));
                  let Q = Math.max(0, Math.min(84, ((f.clientY - S.top) / S.height) * 100));
                  if (p !== "") {
                    let U = PEGATINAS[Number(p)];
                    if (U) {
                      setCreativas([
                        ...creativas,
                        {
                          id: `c${Date.now()}`,
                          label: U.label,
                          emoji: U.emoji,
                          x: R,
                          y: Q,
                          color: colorPegatina,
                        },
                      ]);
                    }
                  }
                }}
                onClick={(f) => {
                  if (creativaElegida) {
                    pegarEnTablero(
                      creativoRef.current,
                      f,
                      creativas,
                      setCreativas,
                      creativaElegida,
                    );
                  }
                }}
                className="relative mt-4 min-h-[220px] rounded-3xl border-2 border-dashed border-[#22443A]/40 bg-[#F5EFE6] p-4 overflow-hidden"
              >
                {creativas.length === 0 && (
                  <p className="absolute inset-0 flex items-center justify-center text-center px-6 text-[#22443A] font-semibold pointer-events-none">
                    Pega aquí cómo te sentiste este mes.
                  </p>
                )}
                {creativas.map((f) => (
                  <div
                    key={f.id}
                    className="absolute select-none"
                    style={{
                      left: `${f.x}%`,
                      top: `${f.y}%`,
                    }}
                  >
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-sm font-bold shadow border-2 border-[#1E1E1E]"
                      style={{
                        background: f.color,
                        color:
                          f.color === "#1E1E1E" || f.color === "#22443A" ? "#FFF8E8" : "#1E1E1E",
                      }}
                    >
                      <span className="text-lg">{f.emoji}</span>
                      {f.label}
                    </span>
                    <button
                      onClick={(p) => {
                        p.stopPropagation();
                        setCreativas(creativas.filter((S) => S.id !== f.id));
                      }}
                      aria-label={`Quitar ${f.label}`}
                      className="ml-1 bg-white rounded-full w-5 h-5 text-xs font-bold border"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 mt-3">
                <button
                  onClick={() => {
                    if (creativas.length > 0) {
                      setCreativas(creativas.slice(0, -1));
                    }
                  }}
                  className="px-4 py-2 rounded-full text-sm font-bold bg-white border-2"
                >
                  Deshacer
                </button>
                <button
                  onClick={() => setCreativas([])}
                  className="px-4 py-2 rounded-full text-sm font-bold bg-white border-2"
                >
                  Limpiar
                </button>
              </div>
            </article>
            <p className="mt-4 bg-[#FFD93D]/50 border border-[#22443A]/20 rounded-2xl p-4 text-sm font-semibold">
              Idea Rosaura: Cada mes pega un sticker de cómo te sentiste. Al final del año tendrás
              un collage emocional del dinero.
            </p>
          </section>
        )}
        {/* ===== SECCIÓN: stickers ===== */}
        {seccion === "stickers" && (
          <section className="mt-6">
            <div className="flex items-end justify-between gap-4 mb-4">
              <div>
                <p className="text-[#22443A] tracking-[.25em] text-xs font-bold">
                  RECORTA · PEGA · CELEBRA
                </p>
                <h2 className="serif text-4xl sm:text-5xl">Hoja de stickers</h2>
              </div>
              <span className="bg-[#FFD93D] px-3 py-1 rounded-full text-xs font-bold">
                36 stickers
              </span>
            </div>
            <p className="text-sm mb-5 max-w-2xl">
              Usa estos stickers en tu calendario, presupuesto y tracker para marcar pagos, logros y
              decisiones que te acercan a tu meta.
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              {STICKERS.map(([f, p], S) => (
                <div
                  key={S}
                  className="aspect-square rounded-2xl bg-white border-2 border-dashed border-[#22443A]/40 flex flex-col items-center justify-center gap-1 p-2 text-center"
                >
                  <p size={26} className="text-[#22443A]" />
                  <span className="text-[11px] sm:text-xs font-bold leading-tight [overflow-wrap:anywhere]">
                    {f}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
        {/* ===== SECCIÓN: calendario-2027 ===== */}
        {seccion === "calendario-2027" && (
          <section className="mt-6 text-[#1E1E1E]">
            <div className="rounded-[28px] bg-[#22443A] text-white p-5 sm:p-8 shadow-md">
              <p className="text-xs font-extrabold tracking-[.25em] text-[#FFD93D]">
                REPÚBLICA DOMINICANA · 2027
              </p>
              <h2 className="serif font-bold leading-none mt-2 text-[clamp(36px,7vw,60px)]">
                Calendario 2027
              </h2>
              <p className="serif text-[clamp(20px,3.5vw,30px)] leading-tight mt-3 text-[#FFF8E8]">
                República Dominicana - Tus días festivos
              </p>
              <p className="text-sm mt-3 max-w-2xl text-white/85">
                Tus festivos del año en un solo lugar, para que planifiques tus pagos y tus fechas
                importantes sin sorpresas.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[#22443A] tracking-[.25em] text-xs font-bold">DÍAS FESTIVOS</p>
                <h3 className="serif text-3xl sm:text-4xl mt-1">Tus días festivos</h3>
              </div>
              <span className="bg-[#FFD93D] px-3 py-1 rounded-full text-xs font-bold">
                13 días festivos
              </span>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
              {FESTIVOS.map(([f, p]) => (
                <article
                  key={f}
                  className="bg-white rounded-2xl border border-[#22443A]/15 p-2 sm:p-4 flex gap-3 sm:gap-4 items-center"
                >
                  <div className="bg-[#D4E2D4] rounded-xl w-11 h-11 sm:w-16 sm:h-16 shrink-0 flex flex-col items-center justify-center">
                    <b className="serif text-xl leading-none">{f.split(" ")[0]}</b>
                    <span className="text-[11px] uppercase">{f.split(" ")[1]}</span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold leading-tight [overflow-wrap:anywhere]">{p}</h3>
                    <p className="hidden sm:block text-xs text-black/60 mt-1">
                      Día festivo · República Dominicana
                    </p>
                  </div>
                </article>
              ))}
            </div>
            <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[#22443A] tracking-[.25em] text-xs font-bold">EL AÑO COMPLETO</p>
                <h3 className="serif text-3xl sm:text-4xl mt-1">Los 12 meses de 2027</h3>
              </div>
              <span className="flex items-center gap-2 bg-white border border-[#22443A]/15 px-3 py-1.5 rounded-full text-xs font-bold">
                <span
                  className="w-4 h-4 rounded bg-[#FFD93D] border border-[#1E1E1E] inline-block"
                  aria-hidden="true"
                />
                {" Día festivo en Mostaza"}
              </span>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-3 mt-4">
              {MESES.map((f, p) => {
                let S = new Date(2027, p + 1, 0).getDate();
                let R = (new Date(2027, p, 1).getDay() + 6) % 7;
                let Q = [
                  ...Array(R).fill(null),
                  ...Array.from(
                    {
                      length: S,
                    },
                    (ne, ot) => ot + 1,
                  ),
                ];
                let U =
                  [[1, 6, 21, 26], [27], [25, 26], [], [1, 27], [], [], [16], [24], [], [6], [25]][
                    p
                  ] || [];
                return (
                  <article
                    key={f}
                    className="bg-white rounded-2xl border border-[#22443A]/15 p-2.5 sm:p-4"
                  >
                    <h4 className="serif text-2xl leading-none">
                      {f} <span className="hidden sm:inline text-[#22443A]/50 text-base">2027</span>
                    </h4>
                    <div className="grid grid-cols-7 gap-0.5 sm:gap-1 text-center text-[9px] sm:text-[10px] font-bold text-[#22443A] mt-3">
                      <span>LU</span>
                      <span>MA</span>
                      <span>MI</span>
                      <span>JU</span>
                      <span>VI</span>
                      <span>SA</span>
                      <span>DO</span>
                    </div>
                    <div className="grid grid-cols-7 gap-0.5 sm:gap-1 mt-1">
                      {Q.map((ne, ot) =>
                        ne === null ? (
                          <span key={ot} className="h-5 sm:h-7" />
                        ) : (
                          <span
                            key={ot}
                            className={`h-5 sm:h-7 rounded sm:rounded-md flex items-center justify-center text-[10px] sm:text-xs ${U.includes(ne) ? "bg-[#FFD93D] text-[#1E1E1E] font-extrabold border border-[#1E1E1E]" : "bg-[#F5EFE6] text-[#1E1E1E]"}`}
                          >
                            {ne}
                          </span>
                        ),
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            <div className="mt-6 bg-[#FFD93D]/50 border border-[#22443A]/20 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center gap-3">
              <span className="text-2xl" aria-hidden="true">
                📅
              </span>
              <p className="text-sm sm:text-base font-semibold leading-relaxed [overflow-wrap:anywhere]">
                <b>Nota:</b>
                {" Marca tus días de pago y tus fechas importantes."}
              </p>
            </div>
          </section>
        )}
        {/* ===== SECCIÓN: metas ===== */}
        {seccion === "metas" && (
          <section className="mt-6">
            <h2 className="serif text-4xl sm:text-5xl">Metas del año</h2>
            <p className="text-sm mt-2 mb-6 max-w-xl">
              Escribe tus números con honestidad. No tienen que ser perfectos; tienen que ser tuyos.
            </p>
            <div className="grid md:grid-cols-3 gap-4">
              {[
                ["earn", "¿Cuánto quiero ganar?", "Ej. RD$ 60,000 al mes"],
                ["save", "¿Cuánto quiero ahorrar?", "Ej. RD$ 120,000 en el año"],
                ["debt", "¿Deuda que quiero pagar?", "Ej. Tarjeta · RD$ 45,000"],
              ].map(([f, p, S]) => (
                <div key={f} className="bg-white rounded-3xl border p-5 shadow-sm">
                  <span className="text-3xl serif text-[#22443A]">
                    {f === "earn" ? "01" : f === "save" ? "02" : "03"}
                  </span>
                  <h3 className="serif text-2xl leading-tight mt-2">{p}</h3>
                  <textarea
                    value={texto(`goal-${f}`)}
                    onChange={(R) => guardar(`goal-${f}`, R.target.value)}
                    placeholder={S}
                    rows={4}
                    className="w-full mt-4 bg-[#FFF8E8] border border-[#22443A]/20 rounded-xl p-3 [overflow-wrap:anywhere]"
                  />
                  <label className="block mt-4 text-xs font-bold uppercase">Mi primer paso</label>
                  <input
                    value={texto(`goal-${f}-step`)}
                    onChange={(R) => guardar(`goal-${f}-step`, R.target.value)}
                    placeholder="Un paso pequeño esta semana…"
                    className="w-full mt-1 bg-[#F5EFE6] border border-[#22443A]/20 rounded-xl px-3 py-2.5 [overflow-wrap:anywhere]"
                  />
                </div>
              ))}
            </div>
          </section>
        )}
        {/* ===== SECCIÓN: goals ===== */}
        {seccion === "goals" && (
          <section className="mt-6">
            <h2 className="serif text-4xl sm:text-5xl">5 goals para alcanzar</h2>
            <p className="text-sm mt-2 mb-5">
              Una meta clara, una compra importante y las acciones que la harán realidad.
            </p>
            <div className="space-y-4">
              {Array.from(
                {
                  length: 5,
                },
                (f, p) => (
                  <article key={p} className="bg-white rounded-3xl border p-4 sm:p-5">
                    <div className="flex items-center gap-3 mb-4">
                      <span className="w-10 h-10 rounded-full bg-[#22443A] text-[#FFD93D] serif font-bold text-xl flex items-center justify-center">
                        {p + 1}
                      </span>
                      <input
                        value={texto(`goal5-${p}-title`)}
                        onChange={(S) => guardar(`goal5-${p}-title`, S.target.value)}
                        placeholder={`Meta ${p + 1}: escribe tu meta…`}
                        className="flex-1 min-w-0 serif text-2xl font-bold border-b border-[#22443A]/25 py-1 [overflow-wrap:anywhere]"
                      />
                    </div>
                    <div className="grid sm:grid-cols-3 gap-3">
                      <Campo
                        {...campo(`goal5-${p}-buy`)}
                        label="Compra importante"
                        placeholder="¿Qué compra acompaña esta meta?"
                      />
                      <Campo
                        {...campo(`goal5-${p}-actions`)}
                        label="Acciones para lograrlo"
                        placeholder="Paso 1, paso 2…"
                      />
                      <Campo
                        {...campo(`goal5-${p}-date`)}
                        label="Fecha"
                        placeholder="Ej. 30 de junio"
                      />
                    </div>
                  </article>
                ),
              )}
            </div>
          </section>
        )}
        {/* ===== SECCIÓN: mapa ===== */}
        {seccion === "mapa" && (
          <section className="mt-6">
            <h2 className="serif text-4xl sm:text-5xl">Mapa financiero</h2>
            <p className="text-sm mt-2 mb-5 max-w-2xl">
              Mira tu patrimonio en tres momentos del año. Patrimonio = Activos − Pasivos.
            </p>
            <div className="grid md:grid-cols-3 gap-4">
              {[
                ["enero", "ENERO · Inicio"],
                ["julio", "JULIO · Mitad"],
                ["diciembre", "DICIEMBRE · Cierre"],
              ].map(([f, p]) => {
                let S = numero(`map-${f}-a`);
                let R = numero(`map-${f}-p`);
                return (
                  <article key={f} className="bg-white rounded-3xl border p-5">
                    <p className="text-xs font-bold tracking-widest text-[#22443A]">{p}</p>
                    <div className="space-y-3 mt-4">
                      <Campo {...campo(`map-${f}-a`)} label="Activos" moneyPrefix="RD$" />
                      <Campo {...campo(`map-${f}-p`)} label="Pasivos" moneyPrefix="RD$" />
                    </div>
                    <div className="mt-4 bg-[#22443A] text-white rounded-2xl p-4">
                      <p className="text-xs tracking-widest text-[#FFD93D]">PATRIMONIO</p>
                      <p className="serif text-3xl">
                        {"RD$ "}
                        {formato(S - R)}
                      </p>
                    </div>
                    <textarea
                      value={texto(`map-${f}-note`)}
                      onChange={(Q) => guardar(`map-${f}-note`, Q.target.value)}
                      placeholder="¿Qué observo en este momento?"
                      rows={2}
                      className="w-full mt-3 bg-[#F5EFE6] border border-[#22443A]/20 rounded-xl p-3 text-sm [overflow-wrap:anywhere]"
                    />
                  </article>
                );
              })}
            </div>
          </section>
        )}
        {/* ===== SECCIÓN: deudas ===== */}
        {seccion === "deudas" && (
          <section className="mt-6">
            <h2 className="serif text-4xl sm:text-5xl">Control de Deudas · Bola de Nieve</h2>
            <p className="text-sm mt-2 mb-3">
              Método Bola de Nieve: paga primero la deuda más pequeña, de menor a mayor. Cada deuda
              pagada te da impulso para la siguiente. Marca “Pagada” cuando una deuda quede en cero.
            </p>
            {deudasOrdenadas.length > 0 && (
              <div className="bg-[#FFD93D]/50 border border-[#22443A]/20 rounded-2xl p-4 mb-5">
                <p className="text-xs font-bold tracking-widest text-[#22443A]">
                  TU ORDEN BOLA DE NIEVE · MENOR A MAYOR
                </p>
                <ol className="mt-2 space-y-1 text-sm">
                  {deudasOrdenadas.map((f, p) => (
                    <li key={f.i} className="flex justify-between gap-3">
                      <span>
                        <b>{p + 1}.</b> <span className="[overflow-wrap:anywhere]">{f.name}</span>{" "}
                        {f.done ? "· ¡Pagada! \uD83C\uDF89" : ""}
                      </span>
                      <b>
                        {"RD$ "}
                        {formato(f.total)}
                      </b>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            <div className="bg-white rounded-3xl border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full block md:table md:min-w-[760px] text-sm">
                  <thead className="hidden md:table-header-group bg-[#22443A] text-white">
                    <tr>
                      <th className="p-3 text-left">Deuda</th>
                      <th className="p-3 text-left">Monto total</th>
                      <th className="p-3 text-left">Pago mensual</th>
                      <th className="p-3 text-left">Fecha libertad</th>
                      <th className="p-3 text-center">Pagada</th>
                    </tr>
                  </thead>
                  <tbody className="block md:table-row-group">
                    {Array.from(
                      {
                        length: 10,
                      },
                      (f, p) => (
                        <tr
                          key={p}
                          className={`border-t px-3 py-2 md:p-0 md:table-row ${p < deudasVisibles ? "grid grid-cols-6 gap-x-3" : "hidden"}`}
                        >
                          <td className="py-1 md:p-2 col-span-5 order-1">
                            <input
                              value={texto(`debt-${p}-name`)}
                              onChange={(S) => guardar(`debt-${p}-name`, S.target.value)}
                              placeholder={`Deuda ${p + 1}`}
                              className="w-full bg-transparent border-b border-black/10 py-1 [overflow-wrap:anywhere]"
                            />
                          </td>
                          <td className="py-1 md:p-2 col-span-2 order-3">
                            <span className="md:hidden text-xs text-black/60">Total</span>
                            <input
                              value={texto(`debt-${p}-total`)}
                              onChange={(S) => guardar(`debt-${p}-total`, S.target.value)}
                              placeholder="RD$"
                              className="w-full bg-transparent border-b border-black/10 py-1"
                            />
                          </td>
                          <td className="py-1 md:p-2 col-span-2 order-4">
                            <span className="md:hidden text-xs text-black/60">Pago al mes</span>
                            <input
                              value={texto(`debt-${p}-pay`)}
                              onChange={(S) => guardar(`debt-${p}-pay`, S.target.value)}
                              placeholder="RD$"
                              className="w-full bg-transparent border-b border-black/10 py-1"
                            />
                          </td>
                          <td className="py-1 md:p-2 col-span-2 order-5">
                            <span className="md:hidden text-xs text-black/60">Libertad</span>
                            <input
                              value={texto(`debt-${p}-date`)}
                              onChange={(S) => guardar(`debt-${p}-date`, S.target.value)}
                              placeholder="Mes / año"
                              className="w-full bg-transparent border-b border-black/10 py-1"
                            />
                          </td>
                          <td className="py-1 md:p-2 order-2 text-center">
                            <div className="flex justify-center">
                              <Casilla
                                {...casilla(`debt-${p}-done`)}
                                label={`Deuda ${p + 1} pagada`}
                              />
                            </div>
                          </td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="mt-3 text-sm">
              <b>
                {
                  Array.from(
                    {
                      length: 10,
                    },
                    (f, p) => valores[`debt-${p}-done`] === true,
                  ).length
                }
                {" de 10 deudas pagadas."}
              </b>
              {" Celebra cada una, sin importar el monto."}
            </p>
          </section>
        )}
        {/* ===== SECCIÓN: meses ===== */}
        {seccion === "meses" && (
          <section className="mt-3 md:mt-6">
            <div className="md:hidden flex items-center justify-between">
              <button
                onClick={() => setMes(mes - 1)}
                disabled={mes === 0}
                aria-label="Mes anterior"
                className="p-2 disabled:opacity-30"
              >
                <ChevronLeft size={26} />
              </button>
              <select
                aria-label="Mes"
                value={mes}
                onChange={(f) => setMes(Number(f.target.value))}
                className="serif text-2xl font-bold bg-transparent text-center"
              >
                {MESES.map((f, p) => (
                  <option key={f} value={p}>
                    {f} 2027
                  </option>
                ))}
              </select>
              <button
                onClick={() => setMes(mes + 1)}
                disabled={mes === 11}
                aria-label="Mes siguiente"
                className="p-2 disabled:opacity-30"
              >
                <ChevronRight size={26} />
              </button>
            </div>
            <div className="hidden md:flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[#22443A] tracking-[.25em] text-xs font-bold">
                  2027 · MES A MES
                </p>
                <h2 className="serif text-4xl sm:text-6xl">
                  {MESES[mes]} <span className="text-[#22443A]/40 text-3xl">2027</span>
                </h2>
              </div>
              <span className="bg-[#FFD93D] px-3 py-1 rounded-full text-xs font-bold">
                {estado}
              </span>
            </div>
            <div className="hidden md:flex gap-2 overflow-x-auto no-scrollbar py-4">
              {MESES.map((f, p) => (
                <button
                  key={f}
                  onClick={() => setMes(p)}
                  className={`px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap ${mes === p ? "bg-[#22443A] text-white" : "bg-white border"}`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div data-tira className="flex gap-2 overflow-x-auto no-scrollbar pt-2 md:pt-0 pb-4">
              {[
                ["portada", "Portada del mes"],
                ["calendario", "Calendario"],
                ["presupuesto", "Presupuesto"],
                ["tracker", "Tracker de gastos"],
                ["balance", "Balance"],
                ["desahogo", "Desahogo"],
                ["gratitud", "Gratitud"],
              ].map(([f, p]) => (
                <button
                  key={f}
                  onClick={() => setPestana(f)}
                  aria-current={pestana === f ? "true" : undefined}
                  className={`px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap ${pestana === f ? "bg-[#FFD93D] text-black" : "bg-white border"}`}
                >
                  {p}
                </button>
              ))}
            </div>
            {/* ===== Pestaña del mes: portada ===== */}
            {pestana === "portada" && (
              <div className="grid lg:grid-cols-2 gap-4">
                <article className="rounded-3xl bg-[#22443A] text-[#FFF8E8] p-6 sm:p-8 lg:min-h-[420px] flex flex-col">
                  <p className="tracking-[.25em] text-xs text-[#FFD93D]">YOU SET THE LIMITS</p>
                  <h3 className="serif text-[clamp(56px,10vw,96px)] leading-[.85] mt-6">
                    {MESES[mes]}
                  </h3>
                  <p className="serif text-2xl mt-6">{FRASES[mes]}</p>
                  <p className="mt-auto pt-8 text-sm opacity-90">{VERSICULOS[mes]}</p>
                </article>
                <article className="rounded-3xl bg-white border p-6">
                  <p className="text-xs font-bold tracking-widest text-[#22443A]">RETO DEL MES</p>
                  <h3 className="serif text-3xl mt-2 leading-tight">{RETOS[mes]}</h3>
                  <p className="text-sm mt-2">Un límite claro, un mes más ligero.</p>
                  <div className="mt-5">
                    <label className="text-xs font-bold uppercase">¿Cómo me fue con el reto?</label>
                    <textarea
                      value={texto(`m${mes}-reto-note`)}
                      onChange={(f) => guardar(`m${mes}-reto-note`, f.target.value)}
                      rows={4}
                      placeholder="Escribe tu avance, sin juzgarte…"
                      className="w-full mt-2 bg-[#F5EFE6] border rounded-xl p-3 [overflow-wrap:anywhere]"
                    />
                  </div>
                  <div className="mt-4 flex items-center gap-3">
                    <Casilla {...casilla(`m${mes}-reto-done`)} />
                    <span className="font-semibold text-sm">Cumplí mi reto este mes</span>
                  </div>
                  <p className="mt-5 text-sm bg-[#D4E2D4]/60 rounded-xl p-3">
                    {"Recordatorio: "}
                    <b>YOU SET THE LIMITS.</b>
                    {" Tú decides qué entra y qué se queda fuera."}
                  </p>
                </article>
              </div>
            )}
            {/* ===== Pestaña del mes: calendario ===== */}
            {pestana === "calendario" && (
              <article className="bg-white rounded-3xl border p-4 sm:p-6">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="serif text-3xl">
                    {"Calendario · "}
                    {MESES[mes]}
                  </h3>
                  <span className="hidden md:block text-sm">
                    Escribe fechas de pago o actividades
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold">
                  <span>LU</span>
                  <span>MA</span>
                  <span>MI</span>
                  <span>JU</span>
                  <span>VI</span>
                  <span>SA</span>
                  <span>DO</span>
                </div>
                <div className="md:hidden">
                  <div className="grid grid-cols-7 gap-1 mt-2">
                    {celdasCalendario.map((f, p) =>
                      f === null ? (
                        <span key={p} />
                      ) : (
                        <button
                          key={p}
                          onClick={() => setDiaElegido(f)}
                          aria-pressed={diaElegido === f}
                          aria-label={`Día ${f}${texto(`cal-${mes}-${f}`) ? ", con nota" : ""}`}
                          className={`h-11 rounded-lg text-[15px] ${texto(`cal-${mes}-${f}`) ? "bg-[#FFD93D] font-bold" : "bg-[#F5EFE6]"} ${diaElegido === f ? "ring-2 ring-[#22443A]" : ""}`}
                        >
                          {f}
                        </button>
                      ),
                    )}
                  </div>
                  {diaElegido && diaElegido <= diasDelMes ? (
                    <label className="block mt-4 font-bold">
                      {diaElegido} de {MESES[mes].toLowerCase()}
                      <textarea
                        value={texto(`cal-${mes}-${diaElegido}`)}
                        onChange={(S) => guardar(`cal-${mes}-${diaElegido}`, S.target.value)}
                        rows={3}
                        placeholder="Pagos o actividades de este día"
                        className="w-full mt-1 border border-[#22443A]/25 rounded-xl p-3 font-normal"
                      />
                    </label>
                  ) : (
                    <p className="text-sm mt-4">Toca un día para escribir pagos o actividades.</p>
                  )}
                  <ul className="mt-2">
                    {celdasCalendario
                      .filter((f) => f && f !== diaElegido && texto(`cal-${mes}-${f}`))
                      .map((f) => (
                        <li key={f} className="border-t border-black/10">
                          <button
                            onClick={() => setDiaElegido(f)}
                            className="w-full flex gap-3 text-left py-2.5 text-[15px]"
                          >
                            <b className="w-6 shrink-0">{f}</b>
                            <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
                              {texto(`cal-${mes}-${f}`)}
                            </span>
                          </button>
                        </li>
                      ))}
                  </ul>
                </div>
                <div className="hidden md:grid grid-cols-7 gap-1 mt-2">
                  {celdasCalendario.map((f, p) =>
                    f === null ? (
                      <div key={p} className="min-h-[74px] bg-[#F5EFE6]/50 rounded-lg" />
                    ) : (
                      <div key={p} className="min-h-[74px] border rounded-lg p-1 bg-white">
                        <b className="text-xs">{f}</b>
                        <textarea
                          value={texto(`cal-${mes}-${f}`)}
                          onChange={(S) => guardar(`cal-${mes}-${f}`, S.target.value)}
                          placeholder=""
                          className="w-full h-[46px] bg-transparent border-0 resize-none text-[11px] leading-tight [overflow-wrap:anywhere]"
                        />
                      </div>
                    ),
                  )}
                </div>
              </article>
            )}
            {/* ===== Pestaña del mes: presupuesto ===== */}
            {pestana === "presupuesto" && (
              <article className="bg-white rounded-3xl border p-5 sm:p-6">
                <h3 className="serif text-3xl mb-5">
                  {"Presupuesto mensual · "}
                  {MESES[mes]}
                </h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Campo {...campo(`m${mes}-in`)} label="Ingresos" moneyPrefix="RD$" />
                  <Campo {...campo(`m${mes}-fixed`)} label="Gastos fijos" moneyPrefix="RD$" />
                  <Campo {...campo(`m${mes}-save`)} label="Ahorro" moneyPrefix="RD$" />
                  <Campo {...campo(`m${mes}-var`)} label="Gastos variables" moneyPrefix="RD$" />
                </div>
                <div className="mt-5 bg-[#22443A] text-white rounded-2xl p-5 flex flex-wrap justify-between gap-3">
                  <div>
                    <p className="text-xs tracking-widest text-[#FFD93D]">BALANCE DEL MES</p>
                    <p className="text-sm mt-1">Ingresos − Fijos − Ahorro − Variables</p>
                  </div>
                  <p className="serif text-4xl">
                    {"RD$ "}
                    {formato(balancePresupuesto)}
                  </p>
                </div>
                <label className="block mt-4 text-xs font-bold uppercase">
                  Ajuste que haré el próximo mes
                </label>
                <textarea
                  value={texto(`m${mes}-budget-note`)}
                  onChange={(f) => guardar(`m${mes}-budget-note`, f.target.value)}
                  rows={2}
                  placeholder="Un ajuste amable y realista…"
                  className="w-full mt-1 bg-[#F5EFE6] border rounded-xl p-3 [overflow-wrap:anywhere]"
                />
              </article>
            )}
            {/* ===== Pestaña del mes: tracker ===== */}
            {pestana === "tracker" && (
              <article className="bg-white rounded-3xl border overflow-hidden">
                <div className="bg-[#22443A] text-white px-5 py-4 flex justify-between items-center">
                  <div>
                    <p className="hidden md:block tracking-[.2em] text-[11px] text-[#FFD93D]">
                      YOU SET THE LIMITS
                    </p>
                    <h3 className="serif text-xl md:text-2xl">
                      {"Tracker de gastos · "}
                      {MESES[mes]}
                    </h3>
                  </div>
                  <b>
                    {"RD$ "}
                    {formato(totalTracker)}
                  </b>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full block md:table md:min-w-[720px] text-sm">
                    <thead className="hidden md:table-header-group">
                      <tr className="bg-[#D4E2D4]">
                        <th className="p-3 text-left">Fecha</th>
                        <th className="p-3 text-left">Concepto</th>
                        <th className="p-3 text-left">Monto</th>
                        <th className="p-3 text-left">Categoría</th>
                      </tr>
                    </thead>
                    <tbody className="block md:table-row-group">
                      {Array.from(
                        {
                          length: filasTracker(valores, mes),
                        },
                        (f, p) => (
                          <tr
                            key={p}
                            className="border-t grid grid-cols-[2.75rem_1fr_5.5rem] gap-x-3 px-4 py-2 md:p-0 md:table-row"
                          >
                            <td className="md:p-2">
                              <input
                                value={texto(`m${mes}-track-date${p}`)}
                                onChange={(S) => guardar(`m${mes}-track-date${p}`, S.target.value)}
                                placeholder="Día"
                                className="w-full bg-transparent border-b border-black/10 py-1"
                              />
                            </td>
                            <td className="md:p-2">
                              <input
                                value={texto(`m${mes}-track-concept${p}`)}
                                onChange={(S) =>
                                  guardar(`m${mes}-track-concept${p}`, S.target.value)
                                }
                                placeholder="Concepto"
                                className="w-full bg-transparent border-b border-black/10 py-1 [overflow-wrap:anywhere]"
                              />
                            </td>
                            <td className="md:p-2">
                              <input
                                value={texto(`m${mes}-track-amt${p}`)}
                                onChange={(S) => guardar(`m${mes}-track-amt${p}`, S.target.value)}
                                placeholder="0"
                                className="w-full bg-transparent border-b border-black/10 py-1"
                              />
                            </td>
                            <td
                              className={`md:p-2 col-start-2 col-span-2 ${texto(`m${mes}-track-concept${p}`) || texto(`m${mes}-track-amt${p}`) || texto(`m${mes}-track-cat${p}`) ? "" : "hidden md:table-cell"}`}
                            >
                              <input
                                value={texto(`m${mes}-track-cat${p}`)}
                                onChange={(S) => guardar(`m${mes}-track-cat${p}`, S.target.value)}
                                placeholder="Categoría"
                                className="w-full bg-transparent border-b border-black/10 py-1"
                              />
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              </article>
            )}
            {/* ===== Pestaña del mes: balance ===== */}
            {pestana === "balance" && (
              <article className="bg-white rounded-3xl border p-5 sm:p-6">
                <h3 className="serif text-3xl mb-5">
                  {"Balance mensual · "}
                  {MESES[mes]}
                </h3>
                <div className="grid sm:grid-cols-3 gap-4">
                  <Campo {...campo(`m${mes}-bal-in`)} label="Total ingresos" moneyPrefix="RD$" />
                  <Campo {...campo(`m${mes}-bal-out`)} label="Total gastos" moneyPrefix="RD$" />
                  <Campo {...campo(`m${mes}-bal-save`)} label="Total ahorro" moneyPrefix="RD$" />
                </div>
                <div className="mt-5 grid sm:grid-cols-2 gap-4">
                  <div className="bg-[#F5EFE6] rounded-2xl p-4">
                    <p className="text-xs font-bold uppercase">Balance</p>
                    <p className="serif text-3xl mt-1">
                      {"RD$ "}
                      {formato(balIngresos - balGastos - balAhorro)}
                    </p>
                    <p className="text-xs mt-1">Ingresos − Gastos − Ahorro</p>
                  </div>
                  <div className="bg-[#FFD93D]/40 rounded-2xl p-4">
                    <p className="text-xs font-bold uppercase">Mi aprendizaje del mes</p>
                    <textarea
                      value={texto(`m${mes}-bal-note`)}
                      onChange={(f) => guardar(`m${mes}-bal-note`, f.target.value)}
                      rows={3}
                      placeholder="¿Qué repito? ¿Qué cambio?"
                      className="w-full mt-2 bg-transparent border-0 resize-none text-sm [overflow-wrap:anywhere]"
                    />
                  </div>
                </div>
              </article>
            )}
            {/* ===== Pestaña del mes: desahogo ===== */}
            {pestana === "desahogo" && (
              <article className="bg-[#F5EFE6] rounded-3xl border p-5 sm:p-7">
                <p className="tracking-[.2em] text-xs font-bold text-[#22443A]">
                  YOU SET THE LIMITS
                </p>
                <h3 className="serif text-3xl sm:text-4xl mt-2">
                  Mi desahogo financiero / Journaling
                </h3>
                <p className="text-sm mt-1">
                  Este espacio es solo tuyo. Escribe sin orden, sin culpa y sin filtro.
                </p>
                <textarea
                  value={texto(`m${mes}-journal`)}
                  onChange={(f) => guardar(`m${mes}-journal`, f.target.value)}
                  rows={16}
                  placeholder="Hoy me siento… / Me preocupa… / Me alegra…"
                  className="journal-lines w-full mt-5 bg-white border rounded-2xl p-4 text-[15px] [overflow-wrap:anywhere]"
                />
              </article>
            )}
            {/* ===== Pestaña del mes: gratitud ===== */}
            {pestana === "gratitud" && (
              <div className="space-y-5">
                <article className="bg-white rounded-3xl border p-5 sm:p-6">
                  <h3 className="serif text-3xl">
                    {"Gratitud financiera · "}
                    {MESES[mes]}
                  </h3>
                  <p className="text-sm mt-1 mb-4">
                    Tres cosas por las que estoy agradecida financieramente:
                  </p>
                  <div className="space-y-3">
                    {[0, 1, 2].map((f) => (
                      <div key={f} className="flex gap-3 items-center">
                        <span className="w-8 h-8 rounded-full bg-[#FFD93D] flex items-center justify-center font-bold shrink-0">
                          {f + 1}
                        </span>
                        <input
                          value={texto(`m${mes}-grat-${f}`)}
                          onChange={(p) => guardar(`m${mes}-grat-${f}`, p.target.value)}
                          placeholder="Estoy agradecida por…"
                          className="flex-1 min-w-0 border-b-2 border-[#22443A]/30 py-2 [overflow-wrap:anywhere]"
                        />
                      </div>
                    ))}
                  </div>
                </article>
                {[0, 1, 2].map((f) => (
                  <article key={f} className="bg-white rounded-3xl border p-5 sm:p-6">
                    <p className="text-xs font-bold tracking-widest text-[#22443A]">
                      {"HOJA DE LÍNEAS · "}
                      {f + 1}
                      {" DE 3"}
                    </p>
                    <textarea
                      value={texto(`m${mes}-lines-${f}`)}
                      onChange={(p) => guardar(`m${mes}-lines-${f}`, p.target.value)}
                      rows={10}
                      placeholder="Sigue escribiendo aquí…"
                      className="lined w-full mt-3 bg-transparent border-0 resize-none text-[15px] [overflow-wrap:anywhere]"
                    />
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
        {cargado && (
          <p className="hidden sm:block text-center text-xs text-black/50 mt-10">
            Tus escritos se guardan automáticamente cuando el guardado está disponible. La portada
            es Verde Bosque + Mostaza; el interior es Crema y Arena para escribir con calma.
          </p>
        )}
        {usuario && (
          <p className="text-center text-xs text-black/60 mt-3">
            {usuario.email} ·{" "}
            <button onClick={() => supabase.auth.signOut()} className="underline font-bold">
              Cerrar sesión
            </button>
          </p>
        )}
      </main>
    </div>
  );
}
