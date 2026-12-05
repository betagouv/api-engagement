// Serveur de production : reprend react-router-serve, et sert en plus les CSS/JS précompressés en brotli 11 au build
// (precompress-assets.js). À la volée, `compression` s'arrête à la qualité 4 : le CSS root pèse 130 Ko au lieu de 90 Ko.
import { createRequestHandler } from "@react-router/express";
import compression from "compression";
import express from "express";
import morgan from "morgan";
import fs from "node:fs";
import path from "node:path";

const ASSETS_DIRECTORY = path.resolve("build/client/assets");
const PORT = Number(process.env.PORT) || 3000;

const build = await import("./build/server/index.js");
const app = express();
app.disable("x-powered-by");

// Les .br (~800 Ko au total) sont lus une fois au démarrage : une requête ne fait qu'une recherche dans cette table,
// sans accès disque ni chemin construit à partir de l'URL.
const BROTLI_ASSETS = new Map(
  fs
    .readdirSync(ASSETS_DIRECTORY)
    .filter((file) => file.endsWith(".br"))
    .map((file) => [`/${file.slice(0, -".br".length)}`, fs.readFileSync(path.join(ASSETS_DIRECTORY, file))]),
);

app.use("/assets", (req, res, next) => {
  const brotliContent = BROTLI_ASSETS.get(req.path);
  if (!brotliContent || req.acceptsEncodings("br") !== "br") return next();

  res.type(path.extname(req.path));
  res.set({ "Content-Encoding": "br", Vary: "Accept-Encoding", "Cache-Control": "public, max-age=31536000, immutable" });
  res.send(brotliContent);
});

app.use(compression());
app.use("/assets", express.static(ASSETS_DIRECTORY, { immutable: true, maxAge: "1y" }));
app.use(express.static("build/client"));
app.use(express.static("public", { maxAge: "1h" }));
app.use(morgan("tiny"));
app.all("/{*splat}", createRequestHandler({ build, mode: process.env.NODE_ENV }));

const server = app.listen(PORT, () => console.log(`[plateform] http://localhost:${PORT}`));
for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, () => server.close());
