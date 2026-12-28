import { MESES } from "../data";
import { leerMonto } from "../detectar";
import { Camera, Check } from "../icons";
import { leerFoto } from "../leerFoto";
import { claveDe, PAGINAS } from "../mapaCampos";

export const FOTO_INICIAL = {
  paso: "inicio", // inicio | leyendo | revisar | guardado
  vista: null,
  error: "",
  paginas: [],
  sinUbicar: [],
  guardadas: [],
};

const BOTON = "px-5 py-3 rounded-full text-sm font-extrabold border-2 border-[#1E1E1E]";
const vacio = (v) => v === undefined || v === null || v === "" || v === false;

// Junta lo leído en la foto con lo que ya hay en la app.
function prepararFila(fila, pagina, valores) {
  const def = PAGINAS[pagina.pagina].campos.find((d) => d.id === fila.campo);
  const sinMes = PAGINAS[pagina.pagina].porMes && pagina.mes === null;
  const clave = sinMes ? null : claveDe(def, pagina.mes);
  const nuevo = def.tipo === "casilla" ? true : fila.valor.trim();
  const actual = clave ? valores[clave] : undefined;
  const conflicto = !vacio(actual) && actual !== nuevo;
  // Una cifra que la app no entiende contaría como 0: no se marca hasta corregirla.
  const ilegible =
    def.tipo === "dinero" && leerMonto(fila.valor) === 0 && !/^[\s0.,]*$/.test(fila.valor);
  const incluir = fila.incluir ?? (!conflicto && !ilegible);
  return { ...fila, def, clave, nuevo, actual, conflicto, ilegible, incluir };
}

export default function LectorFoto({ foto, setFoto, valores, guardarVarios, irA, formato }) {
  const cambiar = (cambios) => setFoto((f) => ({ ...f, ...cambios }));

  async function alElegir(e) {
    const archivo = e.target.files?.[0];
    e.target.value = ""; // permite volver a elegir la misma foto
    if (!archivo) return;
    setFoto({ ...FOTO_INICIAL, paso: "leyendo" });
    try {
      const { paginas, sinUbicar } = await leerFoto(archivo, (vista) => cambiar({ vista }));
      if (!paginas.length && !sinUbicar.length) {
        throw new Error(
          "No encontré nada escrito a mano. Prueba con más luz y la página completa.",
        );
      }
      cambiar({ paso: "revisar", paginas, sinUbicar });
    } catch (fallo) {
      cambiar({ paso: "inicio", error: fallo.message });
    }
  }

  const editarPagina = (i, cambios) =>
    setFoto((f) => ({
      ...f,
      paginas: f.paginas.map((p, n) => (n === i ? { ...p, ...cambios } : p)),
    }));
  const editarFila = (i, j, cambios) =>
    setFoto((f) => ({
      ...f,
      paginas: f.paginas.map((p, n) =>
        n === i
          ? { ...p, campos: p.campos.map((c, m) => (m === j ? { ...c, ...cambios } : c)) }
          : p,
      ),
    }));

  const paginas = foto.paginas.map((p) => ({
    ...p,
    info: PAGINAS[p.pagina],
    filas: p.campos.map((c) => prepararFila(c, p, valores)),
  }));
  const elegidas = paginas.flatMap((p) =>
    p.filas.filter((f) => f.incluir && f.clave && !vacio(f.nuevo)),
  );
  const faltaMes = paginas.some((p) => p.info.porMes && p.mes === null);
  const dudosas = paginas.flatMap((p) => p.filas).filter((f) => !f.seguro).length;

  function guardar() {
    guardarVarios(Object.fromEntries(elegidas.map((f) => [f.clave, f.nuevo])));
    cambiar({
      paso: "guardado",
      guardadas: paginas
        .filter((p) => p.filas.some((f) => elegidas.includes(f)))
        .map(({ pagina, mes }) => ({ pagina, mes })),
      total: elegidas.length,
    });
  }

  const titulo = (p) => `${PAGINAS[p.pagina].nombre}${p.mes === null ? "" : ` · ${MESES[p.mes]}`}`;

  return (
    <article className="bg-white rounded-3xl border-2 border-[#22443A]/15 p-5 sm:p-6 mt-4">
      <p className="text-xs font-extrabold tracking-widest text-[#22443A]">
        FOTO · LA PÁGINA COMPLETA
      </p>
      <h3 className="serif text-3xl mt-1">Tómale una foto a tu página</h3>
      <div className="grid lg:grid-cols-5 gap-5 mt-4">
        <div className="lg:col-span-2">
          <div className="bg-[#F5EFE6] rounded-2xl min-h-[260px] flex flex-col items-center justify-center text-center p-4 border-2 border-dashed border-[#22443A]/30">
            {foto.vista ? (
              <img
                src={foto.vista}
                alt="Tu página de la agenda"
                className="rounded-xl max-h-[520px] w-auto"
              />
            ) : (
              <>
                <Camera size={44} className="text-[#22443A]" />
                <p className="text-sm mt-3 leading-relaxed max-w-xs">
                  Con buena luz, la página completa y sin sombras. Que se vea el título y el mes.
                </p>
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-2 mt-3">
            <label
              className={`${BOTON} bg-[#FFD93D] cursor-pointer focus-within:ring-2 focus-within:ring-[#22443A] ${foto.paso === "leyendo" ? "opacity-60 pointer-events-none" : ""}`}
            >
              Tomar foto
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                disabled={foto.paso === "leyendo"}
                onChange={alElegir}
              />
            </label>
            <label
              className={`${BOTON} bg-white cursor-pointer focus-within:ring-2 focus-within:ring-[#22443A] ${foto.paso === "leyendo" ? "opacity-60 pointer-events-none" : ""}`}
            >
              Elegir foto
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={foto.paso === "leyendo"}
                onChange={alElegir}
              />
            </label>
          </div>
          <p className="text-xs mt-3 text-black/60">
            La foto se envía a Gemini, de Google, para leerla. La app no la guarda.
          </p>
        </div>

        <div className="lg:col-span-3 min-w-0" aria-live="polite">
          {foto.error && (
            <p className="text-sm font-semibold bg-[#FFD93D]/50 border border-[#22443A]/25 rounded-xl p-3">
              {foto.error}
            </p>
          )}
          {foto.paso === "inicio" && !foto.error && (
            <p className="text-sm leading-relaxed">
              Leo lo que escribiste a mano, reconozco qué página es y coloco cada cosa en su campo.
              Antes de guardar lo revisas todo: nada cambia en tu planner sin tu visto bueno.
            </p>
          )}
          {foto.paso === "leyendo" && (
            <p className="serif text-2xl">Leyendo tu letra… puede tardar hasta un minuto.</p>
          )}
          {foto.paso === "guardado" && (
            <div>
              <p className="serif text-2xl">
                Listo: {foto.total} {foto.total === 1 ? "campo guardado" : "campos guardados"}.
              </p>
              <div className="flex flex-wrap gap-2 mt-4">
                {foto.guardadas.map((p, i) => (
                  <button
                    key={i}
                    onClick={() => irA(PAGINAS[p.pagina], p.mes)}
                    className="bg-[#22443A] text-white font-bold px-4 py-2.5 rounded-full text-sm"
                  >
                    Ver {titulo(p)} →
                  </button>
                ))}
              </div>
            </div>
          )}
          {foto.paso === "revisar" && (
            <div>
              <p className="serif text-2xl leading-tight">Revisa antes de guardar</p>
              <p className="text-sm mt-1">
                {dudosas === 0
                  ? "Compara con tu página y corrige lo que haga falta."
                  : `${dudosas === 1 ? "Hay 1 campo" : `Hay ${dudosas} campos`} donde tengo dudas: compáralos con tu página.`}
              </p>
              {paginas.map((p, i) => (
                <section key={i} className="mt-5">
                  <div className="flex flex-wrap items-center gap-3 border-b-2 border-[#22443A]/15 pb-2">
                    <h4 className="font-bold">{p.info.nombre}</h4>
                    {p.info.porMes && (
                      <select
                        aria-label={`Mes de ${p.info.nombre}`}
                        value={p.mes ?? ""}
                        onChange={(e) =>
                          editarPagina(i, {
                            mes: e.target.value === "" ? null : Number(e.target.value),
                          })
                        }
                        className={`rounded-xl border px-3 py-1.5 text-sm ${p.mes === null ? "bg-[#FFD93D] border-[#1E1E1E] font-bold" : "bg-white border-[#22443A]/25"}`}
                      >
                        <option value="">¿De qué mes es?</option>
                        {MESES.map((m, n) => (
                          <option key={m} value={n}>
                            {m}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  {p.filas.map((f, j) => (
                    <Fila
                      key={f.campo}
                      fila={f}
                      formato={formato}
                      onChange={(cambios) => editarFila(i, j, cambios)}
                    />
                  ))}
                </section>
              ))}
              {foto.sinUbicar.length > 0 && (
                <section className="mt-5 bg-[#F5EFE6] rounded-2xl p-4">
                  <h4 className="font-bold text-sm">También leí esto, pero no tiene un campo</h4>
                  <p className="text-xs mt-1">No se guarda. Cópialo si lo necesitas.</p>
                  <ul className="mt-2 space-y-1 text-sm">
                    {foto.sinUbicar.map((t, i) => (
                      <li key={i} className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                        {t}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {faltaMes && (
                <p className="text-sm font-semibold mt-4">Elige el mes para poder guardar.</p>
              )}
              <div className="flex flex-wrap gap-2 mt-4">
                <button
                  onClick={guardar}
                  disabled={faltaMes || !elegidas.length}
                  className={`${BOTON} bg-[#FFD93D] disabled:opacity-60`}
                >
                  Guardar {elegidas.length} {elegidas.length === 1 ? "campo" : "campos"}
                </button>
                <button onClick={() => setFoto(FOTO_INICIAL)} className={`${BOTON} bg-white`}>
                  Descartar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function Fila({ fila, formato, onChange }) {
  const { def, valor, seguro, actual, conflicto, ilegible, incluir } = fila;
  const largo = def.tipo === "texto" && (valor.length > 45 || valor.includes("\n"));
  const caja = `w-full min-w-0 rounded-xl border px-3 py-2 text-[15px] ${seguro ? "bg-white border-[#22443A]/25" : "bg-[#FFD93D]/30 border-[#1E1E1E]"}`;
  return (
    <div className="flex gap-3 py-3 border-b border-black/10">
      <button
        role="checkbox"
        aria-checked={incluir}
        aria-label={`Guardar ${def.nombre}`}
        onClick={() => onChange({ incluir: !incluir })}
        className={`h-7 w-7 mt-5 shrink-0 rounded-md border-2 flex items-center justify-center ${incluir ? "bg-[#FFD93D] border-[#22443A]" : "bg-white border-[#22443A]/40"}`}
      >
        {incluir ? <Check size={16} strokeWidth={3} /> : null}
      </button>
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
