import { describe, expect, it } from "vitest";

import { activeCueIndex, formatTimestamp, isoDuration, parseVtt, transcriptText } from "../vtt";

const SOURCE = `\uFEFFWEBVTT

NOTE relu le 22/12

1
00:00:00.000 --> 00:00:03.500
Je m'appelle Lina,
j'ai 22 ans.

2
00:00:04.000 --> 00:00:08.000 align:start
<v Lina>J'ai fait mon Service Civique &amp; j'ai appris.</v>

00:01:05.250 --> 00:01:09.000
Une réplique sans identifiant.

3
00:00:09.000 --> 00:00:10.000

`;

describe("parseVtt", () => {
  it("lit les répliques horodatées, sans en-tête, note, balises ni réplique vide", () => {
    expect(parseVtt(SOURCE)).toEqual([
      { start: 0, text: "Je m'appelle Lina, j'ai 22 ans." },
      { start: 4, text: "J'ai fait mon Service Civique & j'ai appris." },
      { start: 65.25, text: "Une réplique sans identifiant." },
    ]);
  });

  it("accepte les fins de ligne Windows et les heures", () => {
    expect(parseVtt("WEBVTT\r\n\r\n01:02:03.000 --> 01:02:04.000\r\nBonjour\r\n")).toEqual([{ start: 3723, text: "Bonjour" }]);
  });

  it("renvoie une liste vide pour un fichier sans réplique", () => {
    expect(parseVtt("WEBVTT\n")).toEqual([]);
  });
});

describe("formatTimestamp", () => {
  it("formate minutes:secondes et heures", () => {
    expect(formatTimestamp(0)).toBe("0:00");
    expect(formatTimestamp(12.9)).toBe("0:12");
    expect(formatTimestamp(125)).toBe("2:05");
    expect(formatTimestamp(3723)).toBe("1:02:03");
  });
});

describe("activeCueIndex", () => {
  const cues = [
    { start: 0, text: "a" },
    { start: 4, text: "b" },
    { start: 9, text: "c" },
  ];
  it("renvoie la dernière réplique commencée", () => {
    expect(activeCueIndex(cues, 0)).toBe(0);
    expect(activeCueIndex(cues, 8.9)).toBe(1);
    expect(activeCueIndex(cues, 100)).toBe(2);
  });
  it("renvoie -1 avant la première réplique", () => {
    expect(activeCueIndex([{ start: 2, text: "a" }], 1)).toBe(-1);
    expect(activeCueIndex([], 1)).toBe(-1);
  });
});

describe("transcriptText", () => {
  it("met le titre puis une ligne horodatée par réplique", () => {
    expect(transcriptText("Titre", [{ start: 12, text: "Bonjour" }])).toBe("Titre\n\n0:12 Bonjour\n");
  });
});

describe("isoDuration", () => {
  it("formate la durée ISO 8601", () => {
    expect(isoDuration(48)).toBe("PT48S");
    expect(isoDuration(125)).toBe("PT2M5S");
    expect(isoDuration(120)).toBe("PT2M");
    expect(isoDuration(3723)).toBe("PT1H2M3S");
    expect(isoDuration(0)).toBe("PT0S");
  });
});
