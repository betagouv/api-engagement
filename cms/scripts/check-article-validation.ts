// Vérification rapide des règles de publication : `npm run check`.
import assert from "node:assert/strict";
import { validateArticle } from "../src/api/article/validation";

const video = { file: { mime: "video/mp4" }, captions: { ext: ".vtt" }, durationSeconds: 48 };

assert.equal(validateArticle({ kind: "article", blocks: [{}] }), null);
assert.equal(validateArticle({ kind: null, blocks: [{}] }), null, "null vaut article");
assert.match(validateArticle({ kind: "article", blocks: [] }) ?? "", /au moins un bloc/);
assert.equal(validateArticle({ kind: "video", blocks: [], video }), null, "blocs facultatifs pour une vidéo");
assert.match(validateArticle({ kind: "video" }) ?? "", /mp4/);
assert.match(validateArticle({ kind: "video", video: { ...video, file: { mime: "image/png" } } }) ?? "", /doit être une vidéo/);
assert.match(validateArticle({ kind: "video", video: { ...video, captions: null } }) ?? "", /\.vtt/);
assert.match(validateArticle({ kind: "video", video: { ...video, captions: { ext: ".srt" } } }) ?? "", /WebVTT/);
assert.match(validateArticle({ kind: "video", video: { ...video, durationSeconds: null } }) ?? "", /durée/);
console.log("ok");
