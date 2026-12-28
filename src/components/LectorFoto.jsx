import { useState } from "react";
import { CATEGORIAS, MESES } from "../data";
import { detectarGasto, leerMonto } from "../detectar";
import { Camera, Check } from "../icons";
import { leerFoto } from "../leerFoto";
import { cambiosDe, claveBalance, prepararLectura, vacio } from "../lectura";
import { PAGINAS } from "../mapaCampos";

const MAX_FOTOS = 10; // por tanda
const A_LA_VEZ = 3; // lecturas simultáneas

// Cada foto: { id, archivo, estado: espera | leyendo | lista | error, vista, error, paginas, movimientos, sinUbicar }
export const FOTOS_INICIAL = { fotos: [], aviso: "", guardado: null };

const BOTON = "px-4 sm:px-5 py-3 rounded-full text-sm font-extrabold border-2 border-[#1E1E1E]";

// La cola vive fuera del componente para que las lecturas sigan aunque cambies de sección.
const cola = [];
const quitadas = new Set();
let activas = 0;
let siguienteId = 1;

function avanzarCola() {
  while (activas < A_LA_VEZ && cola.length) {
    const { foto, cambiarFoto } = cola.shift();
    if (quitadas.has(foto.id)) continue;
    activas++;
    cambiarFoto(foto.id, { estado: "leyendo", error: "" });
    leerFoto(foto.archivo, (vista) => cambiarFoto(foto.id, { vista }))
      .then(({ paginas, movimientos, sinUbicar }) => {
        if (!paginas.length && !movimientos.length && !sinUbicar.length) {
          throw new Error(
            "No encontré nada que pasar a tu agenda. Prueba con más luz y más cerca.",
          );
        }
        cambiarFoto(foto.id, {
          estado: "lista",
          paginas,
          movimientos,
          sinUbicar: sinUbicar.map((texto) => ({ texto, original: texto, destino: "" })),
        });
      })
      .catch((fallo) => cambiarFoto(foto.id, { estado: "error", error: fallo.message }))
      .finally(() => {
        activas--;
        avanzarCola();
      });
  }
}

export default function LectorFoto({
  lector,
  setLector,
  valores,
  entradas,
  guardarFotos,
  irA,
  formato,
}) {
  const cambiarFoto = (id, cambios) =>
    setLector((l) => ({
      ...l,
      fotos: l.fotos.map((f) =>
        f.id === id ? { ...f, ...(typeof cambios === "function" ? cambios(f) : cambios) } : f,
      ),
    }));

  function encolar(fotos) {
    cola.push(...fotos.map((foto) => ({ foto, cambiarFoto })));
    avanzarCola();
  }

  function alElegir(e) {
    const archivos = [...e.target.files];
    e.target.value = ""; // permite volver a elegir la misma foto
    if (!archivos.length) return;
    const previas = lector.guardado ? [] : lector.fotos;
    const caben = archivos.slice(0, MAX_FOTOS - previas.length);
    const nuevas = caben.map((archivo) => ({
      id: siguienteId++,
      archivo,
      estado: "espera",
      vista: null,
      error: "",
      paginas: [],
      movimientos: [],
      sinUbicar: [],
    }));
    setLector({
      fotos: [...previas, ...nuevas],
      aviso:
        caben.length < archivos.length
          ? `Puedes leer hasta ${MAX_FOTOS} fotos por tanda. Guarda estas y sube las demás después.`
          : "",
      guardado: null,
    });
    encolar(nuevas);
  }

  function reintentar(foto) {
    cambiarFoto(foto.id, { estado: "espera", error: "" });
    encolar([foto]);
  }

  function quitar(id) {
    quitadas.add(id);
    setLector((l) => ({ ...l, aviso: "", fotos: l.fotos.filter((f) => f.id !== id) }));
  }

  function descartar() {
    if ((hayAlgo || leyendo) && !window.confirm("¿Descartar estas fotos sin guardar nada?")) return;
    lector.fotos.forEach((f) => quitadas.add(f.id));
    setLector(FOTOS_INICIAL);
  }

  // El mes elegido vale también para lo demás de esa foto que aún no lo tenga.
  const elegirMes = (id, mes, seccion, i) =>
    cambiarFoto(id, (f) => {
      const poner = (lista, nombre) =>
        lista.map((x, n) =>
          (nombre === seccion && n === i) || (mes !== null && x.mes === null) ? { ...x, mes } : x,
        );
      return {
        paginas: poner(f.paginas, "paginas").map((p, n) =>
          PAGINAS[p.pagina].porMes ? p : f.paginas[n],
        ),
        movimientos: poner(f.movimientos, "movimientos"),
      };
    });
  const editarMovimiento = (id, i, cambios) =>
    cambiarFoto(id, (f) => ({
      movimientos: f.movimientos.map((m, n) => (n === i ? { ...m, ...cambios } : m)),
    }));
  const editarSuelto = (id, i, cambios) =>
    cambiarFoto(id, (f) => ({
      sinUbicar: f.sinUbicar.map((s, n) => (n === i ? { ...s, ...cambios } : s)),
    }));

  // Lo que no tenía sitio pasa a la revisión normal, en el destino que eligió la persona.
  const colocarSuelto = (id, i) =>
    cambiarFoto(id, (f) => {
      const { texto, original, destino } = f.sinUbicar[i];
      const sinUbicar = f.sinUbicar.filter((_, n) => n !== i);
      const mes = [...f.movimientos, ...f.paginas].find((x) => x.mes !== null)?.mes ?? null;
      const base = { original: original === texto.trim() ? "" : original, seguro: true };
      if (destino === "Gasto" || destino === "Ingreso") {
        const { amount, category, concept } = detectarGasto(texto);
        const nuevo = {
          ...base,
          tipo: destino,
          concepto: concept || texto.trim(),
          monto: amount === null ? "" : String(amount),
          moneda: "RD$",
          categoria: destino === "Ingreso" ? "Sueldo" : (category ?? "Otro"),
          dia: null,
          mes,
        };
        return { sinUbicar, movimientos: [...f.movimientos, nuevo] };
      }
      const [pagina, campo] = destino.split("/");
      const nueva = {
        pagina,
        interpretada: true,
        mes: PAGINAS[pagina].porMes ? mes : null,
        campos: [{ ...base, campo, valor: texto.trim() }],
      };
      return { sinUbicar, paginas: [...f.paginas, nueva] };
    });

  const editarFila = (id, i, j, cambios) =>
    cambiarFoto(id, (f) => ({
      paginas: f.paginas.map((p, n) =>
        n === i
          ? { ...p, campos: p.campos.map((c, m) => (m === j ? { ...c, ...cambios } : c)) }
          : p,
      ),
    }));

  const fotos = prepararLectura(lector.fotos, valores, entradas);
  const paginas = fotos.flatMap((f) => f.paginas);
  const filas = paginas.flatMap((p) => p.filas);
  const movimientos = fotos.flatMap((f) => f.movimientos);

  const elegidas = filas.filter((f) => f.incluir && f.clave && !vacio(f.nuevo));
  const cambios = cambiosDe(elegidas);
  const movidos = movimientos.filter((m) => m.incluir && m.mes !== null);
  const total = elegidas.length + movidos.length;
  const faltaMes =
    movimientos.some((m) => m.incluir && m.mes === null) ||
    paginas.some((p) => p.info.porMes && p.mes === null && p.filas.some((f) => f.incluir));
  const dudosas = [...filas, ...movimientos].filter((f) => !f.seguro).length;
  const hayAlgo = filas.length + movimientos.length > 0;
  const sueltos = fotos.reduce((n, f) => n + f.sinUbicar.length, 0);
  const terminadas = fotos.filter((f) => f.estado === "lista" || f.estado === "error").length;
  const leyendo = terminadas < fotos.length;

  // Al elegir una fila se desmarcan las de otras fotos con el mismo campo.
  function marcar(fila, incluir) {
    setLector((l) => ({
      ...l,
      fotos: l.fotos.map((f, a) => ({
        ...f,
        paginas: f.paginas.map((p, b) => ({
          ...p,
          campos: p.campos.map((c, d) => {
            const vista = fotos[a]?.paginas[b]?.filas[d];
            if (vista === fila) return { ...c, incluir, manual: incluir };
            if (fila.unico && vista?.unico === fila.unico) {
              return { ...c, incluir: false, manual: false };
            }
            return c;
          }),
        })),
      })),
    }));
  }

  async function guardar() {
    setLector((l) => ({ ...l, guardando: true }));
    const fallidos = await guardarFotos(cambios, movidos);
    const destinos = new Map();
    const anotar = (pagina, mes) => destinos.set(`${pagina}-${mes}`, { pagina, mes });
    for (const p of paginas) {
      if (p.filas.some((f) => elegidas.includes(f))) anotar(p.pagina, p.mes);
    }
    for (const m of movidos) {
      if (fallidos.includes(m)) continue;
      if (m.tipo === "Gasto") anotar("tracker-de-gastos", m.mes);
      anotar("balance", m.mes);
    }
    if (!fallidos.length) {
      setLector({ ...FOTOS_INICIAL, guardado: { total, destinos: [...destinos.values()] } });
      return;
    }
    // Lo demás ya se guardó: deja en pantalla solo lo que falta.
    setLector({
      ...FOTOS_INICIAL,
      aviso: "Estos movimientos no se pudieron guardar. Lo demás ya está en tu planner.",
      fotos: fotos
        .map((f, n) => ({
          ...lector.fotos[n],
          paginas: [],
          sinUbicar: [],
          movimientos: lector.fotos[n].movimientos.filter((_, k) =>
            fallidos.includes(f.movimientos[k]),
          ),
        }))
        .filter((f) => f.movimientos.length),
    });
  }

  const titulo = (p) => `${PAGINAS[p.pagina].nombre}${p.mes === null ? "" : ` · ${MESES[p.mes]}`}`;

  return (
    <article className="bg-white rounded-3xl border-2 border-[#22443A]/15 p-5 sm:p-6 mt-4">
      <p className="hidden sm:block text-xs font-extrabold tracking-widest text-[#22443A]">
        FOTOS · LO QUE TENGAS ANOTADO
      </p>
      <h3 className="serif text-2xl sm:text-3xl mt-1">Tómale foto y yo lo ordeno</h3>
      <p className="hidden sm:block text-sm leading-relaxed mt-2 max-w-2xl">
        Sirve una página de tu agenda, una nota suelta, una lista o un recibo. Entiendo lo que dice
        y lo coloco donde va: gastos, deudas, metas, calendario o tu desahogo. Antes de guardar lo
        revisas todo: nada cambia en tu planner sin tu visto bueno.
      </p>
      <p className="text-sm mt-2 max-w-2xl flex gap-2">
        <Camera size={18} className="shrink-0 mt-0.5 text-[#22443A]" />
        <span>
          <span className="sm:hidden">Tu agenda, una nota o un recibo. </span>
          Hasta {MAX_FOTOS} a la vez. Una hoja o recibo por foto, con buena luz y sin sombras. Si
          tiene fecha, que se vea.
        </span>
      </p>
      <div className="flex flex-wrap gap-2 mt-4">
        <BotonFoto principal capture="environment" onChange={alElegir}>
          {fotos.length ? "Tomar otra" : "Tomar foto"}
        </BotonFoto>
        <BotonFoto multiple onChange={alElegir}>
          {fotos.length ? "Añadir fotos" : "Elegir fotos"}
        </BotonFoto>
      </div>
      <p className="text-xs mt-3 text-black/60">
        Las fotos se envían a Gemini, de Google, para leerlas. La app no las guarda.
      </p>

      <div aria-live="polite">
        {lector.aviso && (
          <p className="text-sm font-semibold bg-[#FFD93D]/50 border border-[#22443A]/25 rounded-xl p-3 mt-4">
            {lector.aviso}
          </p>
        )}
        {lector.guardado && (
          <div className="mt-5">
            <p className="serif text-2xl">
              Listo: {lector.guardado.total}{" "}
              {lector.guardado.total === 1 ? "dato guardado" : "datos guardados"}.
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              {lector.guardado.destinos.map((p) => (
                <button
                  key={titulo(p)}
                  onClick={() => irA(PAGINAS[p.pagina], p.mes)}
                  className="bg-[#22443A] text-white font-bold px-4 py-2.5 rounded-full text-sm"
                >
                  Ver {titulo(p)} →
                </button>
              ))}
            </div>
          </div>
        )}
        {fotos.length > 0 && (
          <p className="serif text-2xl leading-tight mt-6">
            {leyendo
              ? `Leyendo tu letra… ${terminadas} de ${fotos.length} ${fotos.length === 1 ? "foto" : "fotos"}`
              : hayAlgo
                ? "Revisa antes de guardar"
                : sueltos
                  ? "Dime dónde va esto"
                  : "No hay nada para guardar"}
          </p>
        )}
      </div>
      {leyendo && (
        <p className="text-sm mt-1">
          Suele tardar unos segundos por foto. Puedes ir revisando las que ya estén.
        </p>
      )}
      {!leyendo && hayAlgo && (
        <p className="text-sm mt-1">
          {dudosas === 0
            ? "Compara con tus fotos y corrige lo que haga falta."
            : `${dudosas === 1 ? "Hay 1 campo" : `Hay ${dudosas} campos`} donde tengo dudas: compáralos con tus fotos.`}
        </p>
      )}

      {fotos.map((f, n) => (
        <section
          key={f.id}
          aria-label={`Foto ${n + 1}`}
          className="grid lg:grid-cols-5 gap-5 mt-5 pt-5 border-t-2 border-[#22443A]/15"
        >
          <div className="lg:col-span-2">
            <div className="flex items-center justify-between gap-3 mb-2">
              <h4 className="text-xs font-extrabold tracking-widest text-[#22443A]">
                FOTO {n + 1} DE {fotos.length}
              </h4>
              <button
                onClick={() => quitar(f.id)}
                aria-label={`Quitar la foto ${n + 1}`}
                className="text-xs font-bold underline text-[#22443A] py-1"
              >
                Quitar
              </button>
            </div>
            <div className="bg-[#F5EFE6] rounded-2xl min-h-[120px] flex items-center justify-center p-3">
              {f.vista ? (
                <Vista src={f.vista} n={n + 1} />
              ) : (
                <Camera size={36} className="text-[#22443A]" />
              )}
            </div>
          </div>
          <div className="lg:col-span-3 min-w-0">
            {f.estado === "espera" && <p className="text-sm">En espera…</p>}
            {f.estado === "leyendo" && <p className="text-sm font-semibold">Leyendo…</p>}
            {f.estado === "error" && (
              <div className="bg-[#FFD93D]/50 border border-[#22443A]/25 rounded-xl p-3">
                <p className="text-sm font-semibold">{f.error}</p>
                <button
                  onClick={() => reintentar(f)}
                  className="mt-2 bg-white border-2 border-[#1E1E1E] font-bold px-4 py-2 rounded-full text-sm"
                >
                  Reintentar
                </button>
              </div>
            )}
            {f.paginas.map((p, i) => (
              <div key={i} className={i ? "mt-5" : ""}>
                <div className="flex flex-wrap items-center gap-3 border-b-2 border-[#22443A]/15 pb-2">
                  <h5 className="font-bold">{p.info.nombre}</h5>
                  {p.info.porMes && (
                    <ElegirMes
                      etiqueta={`Mes de ${p.info.nombre}, foto ${n + 1}`}
                      mes={p.mes}
                      onChange={(mes) => elegirMes(f.id, mes, "paginas", i)}
                    />
                  )}
                </div>
                {p.pagina === "tracker-de-gastos" && (
                  <Nota>Estos gastos también suman al Balance de su mes.</Nota>
                )}
                {p.filas.map((fila, j) => (
                  <Fila
                    key={fila.campo}
                    fila={fila}
                    formato={formato}
                    onChange={(cambios) =>
                      "incluir" in cambios
                        ? marcar(fila, cambios.incluir)
                        : editarFila(f.id, i, j, cambios)
                    }
                  />
                ))}
              </div>
            ))}
            {f.movimientos.length > 0 && (
              <div className={f.paginas.length ? "mt-6" : ""}>
                <h5 className="font-bold border-b-2 border-[#22443A]/15 pb-2">Gastos e ingresos</h5>
                <p className="text-xs mt-2">
                  Suman al Balance de su mes, y los gastos se anotan en el Tracker.
                </p>
                {f.movimientos.map((m, i) => (
                  <Movimiento
                    key={i}
                    mov={m}
                    formato={formato}
                    totalAparte={m.mes !== null && claveBalance(m.tipo, m.mes) in cambios}
                    onMes={(mes) => elegirMes(f.id, mes, "movimientos", i)}
                    onChange={(c) => editarMovimiento(f.id, i, c)}
                  />
                ))}
              </div>
            )}
            {f.sinUbicar.length > 0 && (
              <div
                className={`bg-[#F5EFE6] rounded-2xl p-4 ${f.paginas.length + f.movimientos.length ? "mt-6" : ""}`}
              >
                <h5 className="font-bold">No supe dónde poner esto</h5>
                <p className="text-sm mt-1">
                  Corrige el texto si hace falta, elige dónde va y agrégalo. Lo que dejes aquí no se
                  guarda.
                </p>
                {f.sinUbicar.map((s, i) => (
                  <Suelto
                    key={i}
                    suelto={s}
                    onChange={(c) => editarSuelto(f.id, i, c)}
                    onAgregar={() => colocarSuelto(f.id, i)}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      ))}

      {fotos.length > 0 && (
        <div className="mt-5 pt-5 border-t-2 border-[#22443A]/15">
          {!leyendo && faltaMes && (
            <p className="text-sm font-semibold mb-3">
              Elige el mes de lo que está en amarillo para poder guardar.
            </p>
          )}
          {!leyendo && hayAlgo && sueltos > 0 && (
            <p className="text-sm mb-3">
              {sueltos === 1
                ? "Queda 1 texto sin agregar: no se guardará si no eliges dónde va."
                : `Quedan ${sueltos} textos sin agregar: no se guardarán si no eliges dónde van.`}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={guardar}
              disabled={leyendo || faltaMes || !total || lector.guardando}
              className={`${BOTON} bg-[#FFD93D] disabled:opacity-60`}
            >
              {leyendo
                ? "Esperando las lecturas…"
                : lector.guardando
                  ? "Guardando…"
                  : `Guardar ${total} ${total === 1 ? "dato" : "datos"}`}
            </button>
            <button onClick={descartar} className={`${BOTON} bg-white`}>
              Descartar todo
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

// En los grupos de filas basta con ofrecer una: la app busca la que esté libre.
const DESTINOS = Object.entries(PAGINAS)
  .filter(([id]) => id !== "tracker-de-gastos")
  .map(([id, p]) => ({
    id,
    nombre: p.nombre,
    campos: p.campos
      .filter((d) => d.tipo !== "casilla" && (!d.grupo || d.fila === 1))
      .map((d) => ({ id: d.id, nombre: d.nombre.replace(/^Fila 1 · /, "") })),
  }));

function Suelto({ suelto, onChange, onAgregar }) {
  const { texto, destino } = suelto;
  return (
    <div className="mt-3 pt-3 border-t border-[#22443A]/15">
      <textarea
        aria-label="Texto sin ubicar"
        value={texto}
        rows={Math.min(8, texto.split("\n").length + Math.floor(texto.length / 60))}
        onChange={(e) => onChange({ texto: e.target.value })}
        className={claseCaja(true)}
      />
      <div className="flex flex-wrap gap-2 mt-1">
        <select
          aria-label="Dónde va"
          value={destino}
          onChange={(e) => onChange({ destino: e.target.value })}
          className="flex-1 min-w-0 rounded-xl border border-[#22443A]/25 bg-white px-3 py-2 text-sm"
        >
          <option value="">¿Dónde va?</option>
          <optgroup label="Dinero">
            <option value="Gasto">Gasto (al tracker del mes)</option>
            <option value="Ingreso">Ingreso</option>
          </optgroup>
          {DESTINOS.map((p) => (
            <optgroup key={p.id} label={p.nombre}>
              {p.campos.map((d) => (
                <option key={d.id} value={`${p.id}/${d.id}`}>
                  {d.nombre}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <button
          onClick={onAgregar}
          disabled={!destino || !texto.trim()}
          className="bg-[#22443A] text-white font-bold px-4 py-2 rounded-full text-sm disabled:opacity-60"
        >
          Agregar
        </button>
      </div>
    </div>
  );
}

function ElegirMes({ etiqueta, mes, onChange }) {
  return (
    <select
      aria-label={etiqueta}
      value={mes ?? ""}
      onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
      className={`rounded-xl border px-3 py-1.5 text-sm ${mes === null ? "bg-[#FFD93D] border-[#1E1E1E] font-bold" : "bg-white border-[#22443A]/25"}`}
    >
      <option value="">¿De qué mes es?</option>
      {MESES.map((m, k) => (
        <option key={m} value={k}>
          {m}
        </option>
      ))}
    </select>
  );
}

function Marca({ marcada, etiqueta, onChange, junto }) {
  return (
    <button
      role="checkbox"
      aria-checked={marcada}
      aria-label={etiqueta}
      onClick={() => onChange(!marcada)}
      className={`h-7 w-7 ${junto ? "" : "mt-5"} shrink-0 rounded-md border-2 flex items-center justify-center ${marcada ? "bg-[#FFD93D] border-[#22443A]" : "bg-white border-[#22443A]/40"}`}
    >
      {marcada ? <Check size={16} strokeWidth={3} /> : null}
    </button>
  );
}

const claseCaja = (seguro) =>
  `w-full min-w-0 rounded-xl border px-3 py-2 text-[15px] ${seguro ? "bg-white border-[#22443A]/25" : "bg-[#FFD93D]/30 border-[#1E1E1E]"}`;
const Nota = ({ children }) => (
  <span className="block text-xs mt-1 [overflow-wrap:anywhere]">{children}</span>
);
const Original = ({ texto }) => (texto ? <Nota>En la foto: “{texto}”</Nota> : null);

// Miniatura en el celular; al tocarla se ve grande para comparar.
function Vista({ src, n }) {
  const [grande, setGrande] = useState(false);
  return (
    <button
      onClick={() => setGrande(!grande)}
      aria-label={`${grande ? "Reducir" : "Ampliar"} la foto ${n}`}
    >
      <img
        src={src}
        alt=""
        className={`rounded-xl w-auto sm:max-h-[520px] ${grande ? "" : "max-h-[160px]"}`}
      />
    </button>
  );
}

function Movimiento({ mov, formato, totalAparte, onMes, onChange }) {
  const { tipo, concepto, monto, moneda, categoria, dia, mes, seguro, incluir } = mov;
  const rotulo = "block text-[12px] font-bold text-[#22443A] mb-1";
  // Lo que se leyó con claridad se muestra en una línea; lo dudoso, abierto para revisarlo.
  const [abierto, setAbierto] = useState(
    !seguro || mov.otraMoneda || mes === null || !(mov.cantidad > 0),
  );
  if (!abierto) {
    return (
      <div className="flex gap-3 items-center py-3 border-b border-black/10">
        <Marca
          junto
          marcada={incluir}
          etiqueta={`Guardar ${tipo} ${concepto}`}
          onChange={(v) => onChange({ incluir: v })}
        />
        <button onClick={() => setAbierto(true)} className="flex-1 min-w-0 text-left">
          <span className="flex justify-between gap-3 font-bold">
            <span className="[overflow-wrap:anywhere]">{concepto}</span>
            <span className="whitespace-nowrap">
              {tipo === "Ingreso" ? "+" : ""}RD$ {formato(mov.cantidad)}
            </span>
          </span>
          <span className="flex justify-between gap-3 text-xs mt-0.5">
            <span>
              {tipo} · {categoria} · {dia ? `${dia} de ` : ""}
              {MESES[mes]?.toLowerCase()}
            </span>
            <span className="underline font-bold text-[#22443A]">Editar</span>
          </span>
          {totalAparte && <Nota>No se suma: ya guardas el total de ese mes.</Nota>}
          {mov.duplicado && <Nota>Parece repetido. Márcalo solo si es otro.</Nota>}
        </button>
      </div>
    );
  }
  return (
    <div className="flex gap-3 py-3 border-b border-black/10">
      <Marca
        marcada={incluir}
        etiqueta={`Guardar ${tipo} ${concepto}`}
        onChange={(v) => onChange({ incluir: v })}
      />
      <div className="flex-1 min-w-0">
        <div className="grid grid-cols-2 gap-3">
          <label className="min-w-0">
            <span className={rotulo}>Concepto</span>
            <input
              value={concepto}
              onChange={(e) => onChange({ concepto: e.target.value })}
              className={claseCaja(seguro)}
            />
          </label>
          <label className="min-w-0">
            <span className={rotulo}>Monto RD$</span>
            <input
              value={monto}
              inputMode="decimal"
              onChange={(e) => onChange({ monto: e.target.value, moneda: "RD$" })}
              className={claseCaja(seguro && !mov.otraMoneda)}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-2 mt-2">
          <select
            aria-label="Tipo"
            value={tipo}
            onChange={(e) => onChange({ tipo: e.target.value })}
            className="rounded-xl border border-[#22443A]/25 bg-white px-3 py-1.5 text-sm"
          >
            <option>Gasto</option>
            <option>Ingreso</option>
          </select>
          <select
            aria-label="Categoría"
            value={categoria}
            onChange={(e) => onChange({ categoria: e.target.value })}
            className="rounded-xl border border-[#22443A]/25 bg-white px-3 py-1.5 text-sm"
          >
            {CATEGORIAS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <ElegirMes etiqueta={`Mes de ${concepto}`} mes={mes} onChange={onMes} />
        </div>
        {!seguro && (
          <Nota>
            <b>No estoy segura, revísalo.</b>
          </Nota>
        )}
        {mov.otraMoneda ? (
          <Nota>Está en {moneda}: escribe cuánto fue en pesos para guardarlo.</Nota>
        ) : mov.cantidad > 0 ? (
          <Nota>
            {totalAparte
              ? "No se suma al Balance, porque ya estás guardando el total de ese mes."
              : `Cuenta como RD$ ${formato(mov.cantidad)}${dia ? `, día ${dia}` : ""}.`}
          </Nota>
        ) : (
          <Nota>No reconozco esta cifra: escríbela solo con números.</Nota>
        )}
        {mov.duplicado && (
          <Nota>
            {mov.duplicado === "guardado"
              ? "Ya tienes uno igual guardado. Márcalo solo si es otro."
              : mov.duplicado === "tracker"
                ? "Ya hay uno igual en el tracker de ese mes. Márcalo solo si es otro."
                : "Otra foto trae uno igual. Márcalo solo si es otro."}
          </Nota>
        )}
        <Original texto={mov.original} />
      </div>
    </div>
  );
}

function BotonFoto({ principal, children, ...props }) {
  return (
    <label
      className={`${BOTON} ${principal ? "bg-[#FFD93D]" : "bg-white"} cursor-pointer focus-within:ring-2 focus-within:ring-[#22443A]`}
    >
      {children}
      <input type="file" accept="image/*" className="sr-only" {...props} />
    </label>
  );
}

function Fila({ fila, formato, onChange }) {
  const { def, valor, seguro, actual, conflicto, ilegible, incluir, repetido } = fila;
  const largo = def.tipo === "texto" && (valor.length > 45 || valor.includes("\n"));
  const caja = claseCaja(seguro);
  return (
    <div className="flex gap-3 py-3 border-b border-black/10">
      <Marca
        marcada={incluir}
        etiqueta={`Guardar ${def.nombre}`}
        onChange={(v) => onChange({ incluir: v })}
      />
      <label className="flex-1 min-w-0">
        <span className="flex flex-wrap gap-x-2 text-[12px] font-bold text-[#22443A] mb-1">
          {def.nombre}
          {!seguro && <span className="text-[#1E1E1E]">· No estoy segura, revísalo</span>}
        </span>
        {def.tipo === "casilla" ? (
          <span className="text-[15px]">Marcada</span>
        ) : largo ? (
          <textarea
            value={valor}
            rows={Math.min(10, valor.split("\n").length + Math.ceil(valor.length / 60))}
            onChange={(e) => onChange({ valor: e.target.value })}
            className={caja}
          />
        ) : (
          <input
            value={valor}
            onChange={(e) => onChange({ valor: e.target.value })}
            className={caja}
          />
        )}
        {def.tipo === "dinero" && (
          <span className="block text-xs mt-1 text-black/60">
            {ilegible
              ? "No reconozco esta cifra: escríbela solo con números."
              : `Cuenta como ${formato(leerMonto(valor))}`}
          </span>
        )}
        {fila.yaEsta && <Nota>Ya lo tienes escrito en este campo.</Nota>}
        {fila.anade && <Nota>Se añade a lo que ya tienes escrito ahí.</Nota>}
        <Original texto={fila.original} />
        {repetido && (
          <span className="block text-xs mt-1 [overflow-wrap:anywhere]">
            {repetido.nuevo === fila.nuevo ? (
              "Otra foto trae este mismo dato. Se guarda una sola vez."
            ) : (
              <>
                En otra foto este campo dice <b>{repetido.nuevo}</b>. Marca el correcto: solo se
                guarda uno.
              </>
            )}
          </span>
        )}
        {conflicto && (
          <span className="block text-xs mt-1 [overflow-wrap:anywhere]">
            Ahora dice <b>{String(actual)}</b>.{" "}
            {incluir ? "Se reemplazará." : "Márcalo para reemplazarlo."}
          </span>
        )}
      </label>
    </div>
  );
}
