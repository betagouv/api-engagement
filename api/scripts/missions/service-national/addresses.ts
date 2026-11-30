import { readFileSync } from "fs";
import { join } from "path";

import { DEPARTMENTS } from "@/constants/departments";

// Implantations hors France : leurs codes postaux dans le CSV sont fictifs
const FOREIGN = /Djibouti|Gabon|EAU|Allemagne/;

const departmentCodeOf = (postalCode: string) => {
  if (/^9[78]/.test(postalCode)) {
    return postalCode.slice(0, 3);
  }
  if (postalCode.startsWith("20")) {
    return Number(postalCode) < 20200 ? "2A" : "2B";
  }
  return postalCode.slice(0, 2);
};

// Une adresse par ligne française du CSV, même quand plusieurs unités partagent le même lieu.
// Latitude et Longitude : position du site si "Précision" vaut "site", sinon centre de la commune.
export function loadAddresses() {
  const lines = readFileSync(join(__dirname, "addresses.csv"), "utf-8").trim().split(/\r?\n/).slice(1);

  return lines.flatMap((line) => {
    // Seule la colonne "Unité / Site" peut contenir des virgules : on lit depuis la fin
    const [postalCode, rawCity, lat, lon] = line.split(",").slice(-6);
    if (FOREIGN.test(rawCity)) {
      return [];
    }
    // "Lille (Citadelle)", "Saint-Denis? (La Réunion)" : on retire les précisions du nom de commune
    const city = rawCity.replace(/\(.*\)|\?/g, "").trim();
    const departmentCode = departmentCodeOf(postalCode);
    const [departmentName, region] = DEPARTMENTS[departmentCode as keyof typeof DEPARTMENTS] ?? [];
    return [{ postalCode, city, departmentCode, departmentName, region, location: { lat: Number(lat), lon: Number(lon) } }];
  });
}
