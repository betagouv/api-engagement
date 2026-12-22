// Sous-titres et transcript d'une vidéo : le fichier WebVTT (.vtt) est la source unique. Seul le début de chaque réplique sert (surlignage, saut dans la vidéo).
export type Cue = { start: number; text: string };

const TIMESTAMP = /^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{3})$/;
const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&nbsp;": " " };

const parseTimestamp = (value: string): number | null => {
  const match = TIMESTAMP.exec(value);
  return match ? Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4]) / 1000 : null;
};

// Répliques horodatées, dans l'ordre du fichier. L'en-tête, les NOTE, les STYLE et les répliques sans texte ou sans horodatage valide sont ignorés.
export function parseVtt(source: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of source
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)) {
    const lines = block.split("\n");
    const timing = lines.findIndex((line) => line.includes("-->"));
    if (timing === -1) continue;
    const start = parseTimestamp(lines[timing].split("-->")[0].trim());
    const text = lines
      .slice(timing + 1)
      .join(" ")
      .replace(/<[^>]*>/g, "")
      .replace(/&(?:amp|lt|gt|nbsp);/g, (entity) => ENTITIES[entity])
      .replace(/\s+/g, " ")
      .trim();
    if (start !== null && text) cues.push({ start, text });
  }
  return cues;
}

// « 0:12 », « 1:05:09 ».
export function formatTimestamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

// Index de la réplique en cours (la dernière commencée), -1 avant la première.
export function activeCueIndex(cues: Cue[], time: number): number {
  let active = -1;
  for (const [i, cue] of cues.entries()) {
    if (cue.start > time) break;
    active = i;
  }
  return active;
}

// Contenu du fichier TXT téléchargeable.
export const transcriptText = (title: string, cues: Cue[]): string => `${title}\n\n${cues.map((cue) => `${formatTimestamp(cue.start)} ${cue.text}`).join("\n")}\n`;

// Poids du fichier TXT téléchargeable, en octets.
export const transcriptBytes = (title: string, cues: Cue[]): number => new TextEncoder().encode(transcriptText(title, cues)).length;

// Durée ISO 8601 pour le JSON-LD (« PT48S », « PT2M5S »).
export function isoDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const [h, m, s] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60];
  return `PT${h ? `${h}H` : ""}${m ? `${m}M` : ""}${s || (!h && !m) ? `${s}S` : ""}`;
}
