import { useRef } from "react";
import { CalendarDays, Camera, Menu, TrendingUp, X } from "../icons";

const GRUPOS = [
  [
    "Mi dinero",
    [
      ["deudas", "Control de deudas"],
      ["metas-ahorro", "Metas de ahorro"],
      ["mapa", "Mapa financiero"],
      ["cierre", "Balance anual"],
    ],
  ],
  [
    "Mis metas",
    [
      ["metas", "Metas del año"],
      ["goals", "5 Goals"],
      ["vision-board", "Vision Board"],
    ],
  ],
  [
    "Mi agenda",
    [
      ["calendario-2027", "Calendario 2027"],
      ["stickers", "Stickers"],
      ["rincon", "Rincón creativo"],
      ["portada", "Portada"],
      ["contra", "Contraportada"],
    ],
  ],
];

// Navegación en el celular: lo de cada día abajo, y el resto ordenado en un menú.
export default function NavMovil({ seccion, mes, irA }) {
  const menu = useRef(null);
  const abrir = (id) => {
    menu.current.close();
    irA(id);
  };
  const principales = [
    ["meses", mes, CalendarDays],
    ["puente", "Puente", Camera],
    ["cierre", "Año", TrendingUp],
  ];
  const enMenu = !principales.some(([id]) => id === seccion);
  const boton = (activo) =>
    `flex flex-col items-center gap-0.5 py-2 text-[11px] font-bold ${activo ? "text-[#FFD93D]" : "text-white/85"}`;

  return (
    <div className="md:hidden">
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 bg-[#22443A] grid grid-cols-4 pb-[env(safe-area-inset-bottom)]"
      >
        {principales.map(([id, nombre, Icono]) => (
          <button
            key={id}
            onClick={() => irA(id)}
            aria-current={seccion === id ? "page" : undefined}
            className={boton(seccion === id)}
          >
            <Icono size={22} />
            {nombre}
          </button>
        ))}
        <button
          onClick={() => menu.current.showModal()}
          aria-haspopup="dialog"
          className={boton(enMenu)}
        >
          <Menu size={22} />
          Menú
        </button>
      </nav>

      <dialog
        ref={menu}
        aria-label="Menú"
        className="m-0 w-full max-w-none h-dvh max-h-none bg-[#FFF8E8] text-[#1E1E1E] px-5 pt-4 pb-8"
      >
        <div className="flex items-center justify-between">
          <h2 className="serif text-3xl font-bold">Tu planner</h2>
          <button
            onClick={() => menu.current.close()}
            aria-label="Cerrar menú"
            className="p-2 -mr-2"
          >
            <X size={26} />
          </button>
        </div>
        {GRUPOS.map(([titulo, enlaces]) => (
          <section key={titulo} className="mt-5">
            <h3 className="text-sm font-bold text-[#22443A]">{titulo}</h3>
            <ul className="mt-1">
              {enlaces.map(([id, nombre]) => (
                <li key={id} className="border-b border-[#22443A]/15">
                  <button
                    onClick={() => abrir(id)}
                    aria-current={seccion === id ? "page" : undefined}
                    className={`w-full text-left py-2.5 text-[17px] ${seccion === id ? "font-bold" : ""}`}
                  >
                    {nombre}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </dialog>
    </div>
  );
}
