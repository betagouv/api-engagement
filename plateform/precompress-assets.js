// Précompresse en brotli 11 (compression maximale) les CSS/JS du build : server.js les sert tels quels.
import fs from "node:fs";
import zlib from "node:zlib";

const ASSETS_DIRECTORY = "build/client/assets";

for (const file of fs.readdirSync(ASSETS_DIRECTORY)) {
  if (!/\.(css|js)$/.test(file)) continue;
  const content = fs.readFileSync(`${ASSETS_DIRECTORY}/${file}`);
  const compressed = zlib.brotliCompressSync(content, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } });
  fs.writeFileSync(`${ASSETS_DIRECTORY}/${file}.br`, compressed);
}
