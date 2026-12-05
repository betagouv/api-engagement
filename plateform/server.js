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

// Les assets Vite sont à plat dans build/client/assets : un nom sans « / » ne peut pas sortir du dossier.
app.use("/assets", (req, res, next) => {
  if (!/^\/[\w.-]+\.(css|js)$/.test(req.path) || req.acceptsEncodings("br") !== "br") return next();
  const brotliFile = path.join(ASSETS_DIRECTORY, `${req.path}.br`);
  if (!fs.existsSync(brotliFile)) return next();

  res.type(path.extname(req.path));
  res.set({ "Content-Encoding": "br", Vary: "Accept-Encoding" });
  res.sendFile(brotliFile, { immutable: true, maxAge: "1y" });
});

app.use(compression());
app.use("/assets", express.static(ASSETS_DIRECTORY, { immutable: true, maxAge: "1y" }));
app.use(express.static("build/client"));
app.use(express.static("public", { maxAge: "1h" }));
app.use(morgan("tiny"));
app.all("/{*splat}", createRequestHandler({ build, mode: process.env.NODE_ENV }));

const server = app.listen(PORT, () => console.log(`[plateform] http://localhost:${PORT}`));
for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, () => server.close());
