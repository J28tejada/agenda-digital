import { useEffect, useRef, useState } from "react";
import { COLORES_DIBUJO } from "../data";

const MAXIMO = 300_000; // letras de JSON: unos cientos de trazos

export default function Lienzo({ inicial, onGuardar }) {
  let canvasRef = useRef(null);
  let trazos = useRef(inicial);
  let trazoActual = useRef(null);
  let [color, setColor] = useState("#22443A");
  let [grosor, setGrosor] = useState(5);
  let [modo, setModo] = useState("draw");
  let [aviso, setAviso] = useState("");
  let repintar = () => {
    let s = canvasRef.current;
    if (!s) {
      return;
    }
    let h = s.getContext("2d");
    if (!h) {
      return;
    }
    h.clearRect(0, 0, s.width, s.height);
    h.fillStyle = "#FFF8E8";
    h.fillRect(0, 0, s.width, s.height);
    for (let g of trazos.current) {
      if (g.points.length < 1) {
        continue;
      }
      h.strokeStyle = g.mode === "erase" ? "#FFF8E8" : g.color;
      h.lineWidth = g.mode === "erase" ? g.width * 2.2 : g.width;
      h.lineCap = "round";
      h.lineJoin = "round";
      h.beginPath();
      h.moveTo(g.points[0].x, g.points[0].y);
      for (let P of g.points.slice(1)) {
        h.lineTo(P.x, P.y);
      }
      h.stroke();
    }
  };
  useEffect(() => {
    repintar();
  }, []);
  let posicion = (s) => {
    let h = canvasRef.current;
    let g = h.getBoundingClientRect();
    return {
      x: Math.round(((s.clientX - g.left) * h.width) / g.width),
      y: Math.round(((s.clientY - g.top) * h.height) / g.height),
    };
  };
  let empezar = (s) => {
    s.target.setPointerCapture?.(s.pointerId);
    trazoActual.current = {
      color: color,
      width: grosor,
      mode: modo,
      points: [posicion(s)],
    };
    setAviso("");
  };
  let mover = (s) => {
    if (!trazoActual.current) {
      return;
    }
    let punto = posicion(s);
    let previo = trazoActual.current.points.at(-1);
    if (Math.hypot(punto.x - previo.x, punto.y - previo.y) < 3) {
      return;
    }
    trazoActual.current.points.push(punto);
    trazos.current = [
      ...trazos.current.filter((g) => g !== trazoActual.current),
      trazoActual.current,
    ];
    let h = trazos.current;
    trazos.current = h;
    repintar();
  };
  let terminar = () => {
    if (trazoActual.current) {
      if (!trazos.current.includes(trazoActual.current)) {
        trazos.current = [...trazos.current, trazoActual.current];
      }
      trazoActual.current = null;
      repintar();
      let texto = JSON.stringify(trazos.current);
      if (texto.length <= MAXIMO) {
        onGuardar(texto);
      } else {
        setAviso("El dibujo ya es muy grande para guardarse solo. Descárgalo con “Guardar PNG”.");
      }
    }
  };
  let limpiar = () => {
    if (!window.confirm("¿Borrar todo el dibujo?")) {
      return;
    }
    onGuardar("");
    trazos.current = [];
    repintar();
    setAviso("Lienzo limpio. Dibuja de nuevo.");
  };
  let guardarPNG = () => {
    let s = canvasRef.current;
    if (!s) {
      return;
    }
    repintar();
    s.toBlob((h) => {
      if (!h) {
        setAviso("No se pudo guardar el PNG. Inténtalo de nuevo.");
        return;
      }
      let g = URL.createObjectURL(h);
      let P = document.createElement("a");
      P.href = g;
      P.download = "mi-rincon-creativo.png";
      P.click();
      setTimeout(() => URL.revokeObjectURL(g), 1000);
      setAviso("PNG descargado. Tu dibujo quedó guardado como imagen en tu dispositivo.");
    }, "image/png");
  };
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <span className="text-xs font-bold uppercase">Colores:</span>
        {COLORES_DIBUJO.map((s) => (
          <button
            key={s.hex}
            onClick={() => {
              setColor(s.hex);
              setModo("draw");
            }}
            aria-label={`Color ${s.name}`}
            className={`w-9 h-9 rounded-full border-2 ${color === s.hex && modo === "draw" ? "border-[#1E1E1E] scale-110" : "border-white shadow"}`}
            style={{
              background: s.hex,
            }}
          />
        ))}
        <label className="flex items-center gap-2 text-sm font-semibold ml-2">
          {"Grosor "}
          <input
            type="range"
            min={2}
            max={18}
            value={grosor}
            onChange={(s) => setGrosor(Number(s.target.value))}
            aria-label="Grosor del trazo"
          />
          <span>{grosor}px</span>
        </label>
      </div>
      <div className="flex flex-wrap gap-2 mb-3">
        <button
          onClick={() => setModo("draw")}
          className={`px-4 py-2 rounded-full text-sm font-bold border-2 ${modo === "draw" ? "bg-[#22443A] text-white" : "bg-white"}`}
        >
          ✏ Dibujar
        </button>
        <button
          onClick={() => setModo("erase")}
          className={`px-4 py-2 rounded-full text-sm font-bold border-2 ${modo === "erase" ? "bg-[#FFD93D] text-[#1E1E1E]" : "bg-white"}`}
        >
          🧽 Borrar
        </button>
        <button
          onClick={limpiar}
          className="px-4 py-2 rounded-full text-sm font-bold bg-white border-2"
        >
          Limpiar
        </button>
        <button
          onClick={guardarPNG}
          className="px-4 py-2 rounded-full text-sm font-extrabold bg-[#FFD93D] text-[#1E1E1E] border-2 border-[#1E1E1E]"
        >
          Guardar PNG
        </button>
      </div>
      <div className="border-2 border-dashed border-[#22443A]/40 rounded-2xl overflow-hidden bg-[#FFF8E8] touch-none">
        <canvas
          ref={canvasRef}
          width={820}
          height={380}
          onPointerDown={empezar}
          onPointerMove={mover}
          onPointerUp={terminar}
          onPointerLeave={terminar}
          className="w-full h-auto block cursor-crosshair"
          aria-label="Lienzo para dibujar"
        />
      </div>
      <p className="text-sm mt-2">Dibuja con mouse o dedo. Se guarda solo en tu agenda.</p>
      {aviso && (
        <p className="text-sm font-semibold bg-[#D4E2D4]/70 rounded-xl p-3 mt-2">{aviso}</p>
      )}
    </div>
  );
}
