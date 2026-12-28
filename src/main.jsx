import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Acceso from "./components/Acceso";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Acceso>{(usuario) => <App key={usuario?.id} usuario={usuario} />}</Acceso>
  </StrictMode>,
);
