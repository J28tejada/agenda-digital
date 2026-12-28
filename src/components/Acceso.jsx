import { useEffect, useState } from "react";
import { supabase } from "../storage";

const MENSAJES = {
  invalid_credentials: "El correo o la contraseña no coinciden.",
  email_not_confirmed: "Primero confirma tu cuenta con el enlace que te enviamos por correo.",
  user_already_exists: "Ya hay una cuenta con ese correo. Inicia sesión.",
  weak_password: "Esa contraseña es muy débil. Usa al menos 8 caracteres.",
  same_password: "Usa una contraseña distinta a la anterior.",
  signup_disabled: "El registro de cuentas nuevas está cerrado.",
  over_email_send_rate_limit:
    "Se enviaron demasiados correos. Espera un rato e inténtalo de nuevo.",
  email_address_not_authorized: "Todavía no se pueden enviar correos a esa dirección.",
};

const MODOS = {
  entrar: { titulo: "Entra a tu planner", boton: "Entrar" },
  crear: { titulo: "Crea tu cuenta", boton: "Crear cuenta" },
  olvido: { titulo: "Recupera tu contraseña", boton: "Enviarme el enlace" },
  nueva: { titulo: "Elige una contraseña nueva", boton: "Guardar contraseña" },
};

// Muestra el planner solo con la sesión iniciada. Sin Supabase configurado, lo muestra directamente.
export default function Acceso({ children }) {
  const [sesion, setSesion] = useState(undefined);
  const [modo, setModo] = useState("entrar");
  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((evento, s) => {
      if (evento === "PASSWORD_RECOVERY") setModo("nueva");
      setSesion(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!supabase) return children(null);
  if (sesion === undefined) return null;
  if (sesion && modo !== "nueva") return children(sesion.user);

  const ir = (m) => {
    setModo(m);
    setAviso("");
  };

  async function enviar(e) {
    e.preventDefault();
    setEnviando(true);
    setAviso("");
    const redirectTo = window.location.origin;
    const { data, error } = await {
      entrar: () => supabase.auth.signInWithPassword({ email: correo, password: contrasena }),
      crear: () =>
        supabase.auth.signUp({
          email: correo,
          password: contrasena,
          options: { emailRedirectTo: redirectTo },
        }),
      olvido: () => supabase.auth.resetPasswordForEmail(correo, { redirectTo }),
      nueva: () => supabase.auth.updateUser({ password: contrasena }),
    }[modo]();
    setEnviando(false);
    if (error) {
      setAviso(MENSAJES[error.code] || "No se pudo completar ahora. Inténtalo de nuevo.");
      return;
    }
    setContrasena("");
    if (modo === "crear" && !data.session) {
      setAviso("Te enviamos un correo. Abre el enlace para activar tu cuenta.");
    } else if (modo === "olvido") {
      setAviso("Si ese correo tiene cuenta, te llegará un enlace para cambiar la contraseña.");
    } else if (modo === "nueva") {
      setModo("entrar");
    }
  }

  const campo =
    "w-full mt-1 rounded-xl border border-[#22443A]/25 bg-white px-3 py-2.5 text-[16px]";
  const enlace = "text-sm font-bold text-[#22443A] underline";
  return (
    <main className="min-h-screen bg-[#22443A] flex items-center justify-center px-4 py-10">
      <form onSubmit={enviar} className="w-full max-w-sm bg-[#FFF8E8] rounded-[28px] p-6 sm:p-8">
        <p className="text-[11px] tracking-[.22em] text-[#22443A] font-bold">YOU SET THE LIMITS</p>
        <h1 className="serif text-4xl font-bold leading-none mt-2">{MODOS[modo].titulo}</h1>
        {modo !== "nueva" && (
          <label className="block mt-6 text-sm font-bold">
            Correo
            <input
              type="email"
              required
              autoComplete="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              className={campo}
            />
          </label>
        )}
        {modo !== "olvido" && (
          <label className="block mt-4 text-sm font-bold">
            Contraseña
            <input
              type="password"
              required
              minLength={modo === "entrar" ? undefined : 8}
              autoComplete={modo === "entrar" ? "current-password" : "new-password"}
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              className={campo}
            />
          </label>
        )}
        <p role="status" className="text-sm font-semibold mt-4 empty:hidden">
          {aviso}
        </p>
        <button
          disabled={enviando}
          className="mt-5 w-full bg-[#FFD93D] border-2 border-[#1E1E1E] font-extrabold px-5 py-3 rounded-full disabled:opacity-60"
        >
          {MODOS[modo].boton}
        </button>
        {modo !== "nueva" && (
          <div className="flex flex-wrap justify-between gap-3 mt-5">
            <button
              type="button"
              className={enlace}
              onClick={() => ir(modo === "entrar" ? "crear" : "entrar")}
            >
              {modo === "entrar" ? "Crear una cuenta" : "Ya tengo cuenta"}
            </button>
            {modo === "entrar" && (
              <button type="button" className={enlace} onClick={() => ir("olvido")}>
                Olvidé mi contraseña
              </button>
            )}
          </div>
        )}
      </form>
    </main>
  );
}
