import { useState } from "react";
import { COLORES_DIBUJO } from "../data";

export default function ColorearAlcancia() {
  let [partes, setPartes] = useState({
    body: "#FFF8E8",
    ear: "#FFF8E8",
    snout: "#FFF8E8",
    leg: "#FFF8E8",
    tail: "#FFF8E8",
    coin: "#FFD93D",
  });
  let [color, setColor] = useState("#22443A");
  let relleno = (o) => partes[o] || "#FFF8E8";
  let pintar = (o) =>
    setPartes((c) => ({
      ...c,
      [o]: color,
    }));
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <span className="text-xs font-bold uppercase">Elige un color y toca una parte:</span>
        {COLORES_DIBUJO.map((o) => (
          <button
            key={o.hex}
            onClick={() => setColor(o.hex)}
            aria-label={`Color ${o.name}`}
            className={`w-9 h-9 rounded-full border-2 ${color === o.hex ? "border-[#1E1E1E] scale-110" : "border-white shadow"}`}
            style={{
              background: o.hex,
            }}
          />
        ))}
        <button
          onClick={() =>
            setPartes({
              body: "#FFF8E8",
              ear: "#FFF8E8",
              snout: "#FFF8E8",
              leg: "#FFF8E8",
              tail: "#FFF8E8",
              coin: "#FFD93D",
            })
          }
          className="px-4 py-2 rounded-full text-sm font-bold bg-white border-2"
        >
          Reset colores
        </button>
      </div>
      <div className="bg-[#FFF8E8] border-2 border-dashed border-[#22443A]/30 rounded-2xl p-4 flex justify-center">
        <svg
          viewBox="0 0 320 220"
          className="w-full max-w-[420px] h-auto"
          role="img"
          aria-label="Alcancía cerdito para colorear"
        >
          <circle
            cx="252"
            cy="38"
            r="22"
            fill={relleno("coin")}
            stroke="#1E1E1E"
            strokeWidth="2"
            onClick={() => pintar("coin")}
            style={{
              cursor: "pointer",
            }}
          />
          <text
            x="252"
            y="44"
            textAnchor="middle"
            fontSize="16"
            fontWeight="bold"
            pointerEvents="none"
          >
            $
          </text>
          <path
            d="M 210 105 Q 250 85 268 118 Q 272 130 258 132"
            fill="none"
            stroke={relleno("tail")}
            strokeWidth="7"
            strokeLinecap="round"
            onClick={() => pintar("tail")}
            style={{
              cursor: "pointer",
            }}
          />
          <ellipse
            cx="150"
            cy="130"
            rx="105"
            ry="68"
            fill={relleno("body")}
            stroke="#1E1E1E"
            strokeWidth="3"
            onClick={() => pintar("body")}
            style={{
              cursor: "pointer",
            }}
          />
          <path
            d="M 70 92 L 52 52 L 96 72 Z"
            fill={relleno("ear")}
            stroke="#1E1E1E"
            strokeWidth="3"
            strokeLinejoin="round"
            onClick={() => pintar("ear")}
            style={{
              cursor: "pointer",
            }}
          />
          <ellipse
            cx="238"
            cy="128"
            rx="34"
            ry="30"
            fill={relleno("snout")}
            stroke="#1E1E1E"
            strokeWidth="3"
            onClick={() => pintar("snout")}
            style={{
              cursor: "pointer",
            }}
          />
          <circle cx="228" cy="128" r="4" fill="#1E1E1E" />
          <circle cx="248" cy="128" r="4" fill="#1E1E1E" />
          <circle cx="185" cy="108" r="6" fill="#1E1E1E" />
          <rect
            x="95"
            y="185"
            width="22"
            height="28"
            rx="8"
            fill={relleno("leg")}
            stroke="#1E1E1E"
            strokeWidth="3"
            onClick={() => pintar("leg")}
            style={{
              cursor: "pointer",
            }}
          />
          <rect
            x="185"
            y="185"
            width="22"
            height="28"
            rx="8"
            fill={relleno("leg")}
            stroke="#1E1E1E"
            strokeWidth="3"
            onClick={() => pintar("leg")}
            style={{
              cursor: "pointer",
            }}
          />
          <rect x="108" y="62" width="58" height="10" rx="5" fill="#1E1E1E" />
        </svg>
      </div>
      <p className="text-sm mt-2">
        Toca la pancita, la orejita, el hocico, las patitas, la colita o la moneda para pintarla.
      </p>
    </div>
  );
}
