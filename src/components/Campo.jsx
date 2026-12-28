import { Check } from "../icons";

// Estos componentes deben vivir fuera de App: si se definen dentro, React los
// vuelve a crear con cada tecla y el campo pierde el cursor.
export function Campo({ value, onChange, label, placeholder, moneyPrefix }) {
  return (
    <label className="block min-w-0">
      <span className="block text-[12px] font-bold tracking-wide uppercase text-[#22443A] mb-1">
        {label}
      </span>
      <div className="flex items-center rounded-xl border border-[#22443A]/25 bg-white px-3">
        <span className="text-[#22443A] font-bold mr-1">{moneyPrefix || ""}</span>
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder || "Escribe aquí…"}
          className="w-full min-w-0 py-2.5 bg-transparent border-0 text-[15px] [overflow-wrap:anywhere]"
        />
      </div>
    </label>
  );
}

export function Casilla({ marcada, onChange, label }) {
  return (
    <button
      onClick={() => onChange(!marcada)}
      className={`h-8 min-w-[32px] rounded-md border-2 flex items-center justify-center ${marcada ? "bg-[#FFD93D] border-[#22443A]" : "bg-white border-[#22443A]/40"}`}
      aria-label={label || "Marcar"}
    >
      {marcada ? <Check size={18} strokeWidth={3} /> : null}
    </button>
  );
}
