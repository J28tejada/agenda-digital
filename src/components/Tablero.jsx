import { useRef, useState } from "react";
import { COLORES, PEGATINAS } from "../data";

const BOTON = "px-4 py-2 rounded-full text-sm font-bold bg-white border-2";
const limitar = (v, max) => Math.max(0, Math.min(max, v));

// Tablero de pegatinas. Funciona igual con el dedo y con el mouse.
export default function Tablero({ pegatinas, onChange, vacio, alto }) {
  const tablero = useRef(null);
  const [elegida, setElegida] = useState(null);
  const [color, setColor] = useState("#22443A");
  const [arrastre, setArrastre] = useState(null); // { id, dx, dy, x, y }

  const lugar = (e, dx = 0, dy = 0) => {
    const r = tablero.current.getBoundingClientRect();
    return {
      x: limitar(((e.clientX - dx - r.left) / r.width) * 100, 88),
      y: limitar(((e.clientY - dy - r.top) / r.height) * 100, 84),
    };
  };
  const pegar = (e, { label, emoji }) => {
    onChange([...pegatinas, { id: crypto.randomUUID(), label, emoji, color, ...lugar(e) }]);
    setElegida(null);
  };
  const soltar = () => {
    if (arrastre?.x !== undefined) {
      const { id, x, y } = arrastre;
      onChange(pegatinas.map((p) => (p.id === id ? { ...p, x, y } : p)));
    }
    setArrastre(null);
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {PEGATINAS.map((p, i) => (
          <button
            key={p.label}
            draggable
            onDragStart={(e) => e.dataTransfer.setData("text/pegatina", String(i))}
            onClick={() => setElegida(elegida === p ? null : p)}
            aria-pressed={elegida === p}
            className={`px-3 py-2 rounded-full border-2 text-sm font-bold ${elegida === p ? "bg-[#FFD93D] border-[#1E1E1E]" : "bg-[#FFF8E8] border-[#22443A]/25"}`}
          >
            <span className="mr-1">{p.emoji}</span>
            {p.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-4">
        <span className="text-xs font-bold">Color:</span>
        {COLORES.map((c) => (
          <button
            key={c.hex}
            onClick={() => setColor(c.hex)}
            aria-label={c.name}
            aria-pressed={color === c.hex}
            className={`w-9 h-9 rounded-full border-2 ${color === c.hex ? "border-[#1E1E1E] scale-110" : "border-white shadow"}`}
            style={{ background: c.hex }}
          />
        ))}
      </div>
      <p className="text-sm mt-3">
        {elegida
          ? `Toca el tablero donde quieras pegar «${elegida.label}».`
          : "Elige una pegatina y toca el tablero para pegarla. Arrastra las pegadas para moverlas."}
      </p>
      <div
        ref={tablero}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const p = PEGATINAS[e.dataTransfer.getData("text/pegatina") || -1];
          if (p) pegar(e, p);
        }}
        onClick={(e) => elegida && pegar(e, elegida)}
        className={`relative mt-3 ${alto} rounded-3xl border-2 border-dashed border-[#22443A]/50 bg-[#F5EFE6] overflow-hidden`}
      >
        {pegatinas.length === 0 && (
          <p className="absolute inset-0 flex items-center justify-center text-center px-6 pointer-events-none text-[#22443A] font-semibold">
            {vacio}
          </p>
        )}
        {pegatinas.map((p) => {
          const { x, y } = arrastre?.id === p.id && arrastre.x !== undefined ? arrastre : p;
          return (
            <div
              key={p.id}
              onClick={(e) => e.stopPropagation()}
              className="absolute select-none whitespace-nowrap"
              style={{ left: `${x}%`, top: `${y}%` }}
            >
              <span
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const r = e.currentTarget.getBoundingClientRect();
                  setArrastre({ id: p.id, dx: e.clientX - r.left, dy: e.clientY - r.top });
                }}
                onPointerMove={(e) => {
                  if (arrastre?.id === p.id) {
                    setArrastre({ ...arrastre, ...lugar(e, arrastre.dx, arrastre.dy) });
                  }
                }}
                onPointerUp={soltar}
                onPointerCancel={() => setArrastre(null)}
                className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-sm font-bold shadow border-2 border-[#1E1E1E] cursor-grab active:cursor-grabbing touch-none"
                style={{
                  background: p.color,
                  color: p.color === "#1E1E1E" || p.color === "#22443A" ? "#FFF8E8" : "#1E1E1E",
                }}
              >
                <span className="text-lg">{p.emoji}</span>
                {p.label}
              </span>
              <button
                onClick={() => onChange(pegatinas.filter((q) => q.id !== p.id))}
                aria-label={`Quitar ${p.label}`}
                className="ml-1 bg-white text-[#1E1E1E] rounded-full w-7 h-7 text-sm font-bold border"
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
      {pegatinas.length > 0 && (
        <div className="flex gap-2 mt-3">
          <button onClick={() => onChange(pegatinas.slice(0, -1))} className={BOTON}>
            Quitar la última
          </button>
          <button
            onClick={() => window.confirm("¿Quitar todas las pegatinas?") && onChange([])}
            className={BOTON}
          >
            Limpiar
          </button>
        </div>
      )}
    </div>
  );
}
