import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

// En tu computadora, atiende /api/leer-pagina con el mismo código que usa Vercel.
function lectorLocal() {
  const usar = (servidor) => {
    servidor.middlewares.use("/api/leer-pagina", async (req, res) => {
      try {
        const partes = [];
        for await (const p of req) partes.push(p);
        const { POST } = await import("./api/leer-pagina.js");
        const r =
          req.method === "POST"
            ? await POST(
                new Request("http://localhost/api/leer-pagina", {
                  method: "POST",
                  headers: { authorization: req.headers.authorization || "" },
                  body: Buffer.concat(partes),
                }),
              )
            : new Response(null, { status: 405 });
        res.writeHead(r.status, { "Content-Type": "application/json" });
        res.end(await r.text());
      } catch (e) {
        console.error(e);
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Falló el lector de fotos." }));
      }
    });
  };
  return { name: "lector-local", configureServer: usar, configurePreviewServer: usar };
}

export default defineConfig(({ mode }) => {
  // Las claves de .env.local quedan en el servidor; al navegador solo llegan las VITE_.
  for (const [k, v] of Object.entries(loadEnv(mode, process.cwd(), ""))) process.env[k] ??= v;
  // singleFile: el resultado es un único dist/index.html.
  return { plugins: [react(), viteSingleFile(), lectorLocal()], server: { port: 5217 } };
});
