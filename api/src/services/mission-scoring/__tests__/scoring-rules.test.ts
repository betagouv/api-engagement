import { describe, expect, it } from "vitest";

import { PUBLISHER_IDS } from "@/config";
import { getMissionScoringRuleKeys, intersect, SCORING_RULES } from "@/services/mission-scoring/scoring-rules";
import type { TaxonomyValueKey } from "@engagement/taxonomy";

type RuleMission = Parameters<typeof getMissionScoringRuleKeys>[0];

const buildMission = (overrides: Partial<RuleMission> = {}): RuleMission => ({
  publisherId: null,
  type: null,
  remote: null,
  openToMinors: null,
  compensationAmount: null,
  ...overrides,
});

const ADULT_TRANCHE_AGE_KEYS = [
  "tranche_age.entre_18_25_ans",
  "tranche_age.entre_25_30_ans",
  "tranche_age.entre_30_45_ans",
  "tranche_age.entre_46_67_ans",
  "tranche_age.entre_46_66_ans",
  "tranche_age.entre_68_72_ans",
  "tranche_age.plus_72_ans",
];

const ALL_TRANCHE_AGE_KEYS = ["tranche_age.moins_18_ans", "tranche_age.entre_17_18_ans", ...ADULT_TRANCHE_AGE_KEYS, "tranche_age.moins_31_ans_handicap"];

const sorted = (keys: string[]): string[] => [...keys].sort();

describe("getMissionScoringRuleKeys — openToMinors", () => {
  it("injecte uniquement les tranches d'âge adultes quand openToMinors=false (mission sans autre règle)", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ openToMinors: false }));

    expect(sorted(keys)).toEqual(sorted(ADULT_TRANCHE_AGE_KEYS));
  });

  it("matérialise toutes les tranches d'âge quand openToMinors=true", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ openToMinors: true }));

    expect(sorted(keys)).toEqual(sorted(ALL_TRANCHE_AGE_KEYS));
  });

  it("n'ouvre pas les missions ordinaires fermées aux mineurs aux utilisateurs de 17 ans", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ openToMinors: false }));

    expect(keys).not.toContain("tranche_age.entre_17_18_ans");
  });

  it("n'ajoute aucune contrainte tranche_age quand openToMinors=null", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ openToMinors: null }));

    expect(keys).toEqual([]);
  });

  it("intersecte la règle Service Civique avec openToMinors=false (les mineurs sont exclus, la borne SC est respectée)", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ publisherId: PUBLISHER_IDS.SERVICE_CIVIQUE, openToMinors: false }));

    expect(keys).toContain("tranche_age.entre_18_25_ans");
    expect(keys).toContain("type_mission.temps_plein");
    expect(keys).toContain("dispositif.service_civique");
    expect(keys).not.toContain("tranche_age.moins_18_ans");
    expect(keys).not.toContain("tranche_age.moins_31_ans_handicap");
  });

  it("conserve l'ensemble Service Civique complet quand openToMinors=true (non-régression)", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ publisherId: PUBLISHER_IDS.SERVICE_CIVIQUE, openToMinors: true }));

    expect(sorted(keys)).toEqual(
      sorted(["tranche_age.moins_18_ans", "tranche_age.entre_18_25_ans", "tranche_age.moins_31_ans_handicap", "type_mission.temps_plein", "dispositif.service_civique"])
    );
  });

  it("conserve l'ensemble Service Civique complet quand openToMinors=null (non-régression)", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ publisherId: PUBLISHER_IDS.SERVICE_CIVIQUE, openToMinors: null }));

    expect(sorted(keys)).toEqual(
      sorted(["tranche_age.moins_18_ans", "tranche_age.entre_18_25_ans", "tranche_age.moins_31_ans_handicap", "type_mission.temps_plein", "dispositif.service_civique"])
    );
  });

  it("exclut les mineurs d'une mission Service Civique quand openToMinors n'est pas renseigné", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ publisherId: PUBLISHER_IDS.SERVICE_CIVIQUE, type: "volontariat_service_civique", openToMinors: null }));

    expect(keys).toContain("tranche_age.entre_18_25_ans");
    expect(keys).not.toContain("tranche_age.moins_18_ans");
  });

  it("exclut les mineurs d'une mission de bénévolat quand openToMinors n'est pas renseigné", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ type: "benevolat", openToMinors: null }));

    expect(keys).toEqual(expect.arrayContaining(ADULT_TRANCHE_AGE_KEYS));
    expect(keys).not.toContain("tranche_age.moins_18_ans");
    expect(keys).not.toContain("tranche_age.entre_17_18_ans");
  });

  it("ouvre une mission de bénévolat aux mineurs quand openToMinors=true", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ type: "benevolat", openToMinors: true }));

    expect(keys).toContain("tranche_age.moins_18_ans");
  });

  it("déduit le dispositif Service Civique du publisher, même si le type est absent", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ publisherId: PUBLISHER_IDS.SERVICE_CIVIQUE, type: null }));

    expect(keys).toContain("dispositif.service_civique");
  });
});

describe("getMissionScoringRuleKeys — compensationAmount", () => {
  it("injecte l'indemnisation quand un montant est renseigné", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ compensationAmount: 619.83 }));

    expect(keys).toEqual(["motivation_recherche.indemnisation"]);
  });

  it("considère un montant nul comme renseigné", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ compensationAmount: 0 }));

    expect(keys).toEqual(["motivation_recherche.indemnisation"]);
  });

  it("n'injecte pas l'indemnisation quand le montant est absent", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ compensationAmount: null }));

    expect(keys).toEqual([]);
  });
});

describe("getMissionScoringRuleKeys — remote", () => {
  it("injecte la motivation remote pour une mission entièrement à distance", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ remote: "full" }));

    expect(keys).toEqual(["motivation_recherche.remote"]);
  });

  it.each(["no", "possible", "local", null] as const)("n'injecte pas la motivation remote quand remote=%s", (remote) => {
    const keys = getMissionScoringRuleKeys(buildMission({ remote }));

    expect(keys).toEqual([]);
  });

  it("cumule les motivations déterministes remote et indemnisation", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ remote: "full", compensationAmount: 619.83 }));

    expect(sorted(keys)).toEqual(sorted(["motivation_recherche.remote", "motivation_recherche.indemnisation"]));
  });
});

describe("getMissionScoringRuleKeys — élargissement thématique des dispositifs de sécurité", () => {
  it("référence les sapeurs-pompiers volontaires sur leurs domaines et activités stables", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ type: "volontariat_sapeurs_pompiers" }));

    expect(keys).toEqual(
      expect.arrayContaining([
        "domaine_engagement.sante_bien_etre",
        "domaine_engagement.solidarite_inclusion",
        "domaine_engagement.sport",
        "domaine_engagement.securite_secours",
        "domaine_engagement.citoyennete",
        "activite.aider_accompagner",
        "activite.fabriquer_reparer_terrain",
        "activite.secourir_proteger",
        "activite.organiser_coordonner",
        "motivation_recherche.decouverte_metier",
      ])
    );
    // Les valeurs de l'ancienne règle SPV (mode replace) restent produites.
    expect(keys).toContain("dispositif.sapeurs_pompiers");
  });

  it("rattache les signaux communs à toutes les réserves sans leur ajouter les domaines spécifiques", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ type: "volontariat_reserve_operationnelle" }));

    expect(keys).toContain("motivation_recherche.decouverte_metier");
    expect(keys).toContain("activite.fabriquer_reparer_terrain");
    expect(keys).toContain("activite.organiser_coordonner");
    // Ces valeurs sont ajoutées selon le publisher, pas au type seul.
    expect(keys).not.toContain("domaine_engagement.sport");
    expect(keys).not.toContain("domaine_engagement.securite_secours");
    expect(keys).not.toContain("domaine_engagement.citoyennete");
    expect(keys).not.toContain("activite.secourir_proteger");
  });

  it("ajoute les signaux spécifiques à la réserve gendarmerie", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ publisherId: PUBLISHER_IDS.GENDARMERIE, type: "volontariat_reserve_operationnelle" }));

    expect(keys).toEqual(
      expect.arrayContaining([
        "domaine_engagement.sport",
        "domaine_engagement.securite_secours",
        "domaine_engagement.citoyennete",
        "activite.secourir_proteger",
        "motivation_recherche.decouverte_metier",
      ])
    );
    expect(keys).toContain("dispositif.reserve_gendarmerie");
  });

  it("déduit le dispositif Service national du type de mission, limité aux 18-25 ans", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ type: "appele_service_national", openToMinors: false }));

    expect(keys).toEqual(expect.arrayContaining(["dispositif.service_national", "tranche_age.entre_18_25_ans"]));
    expect(keys.filter((key) => key.startsWith("tranche_age."))).toHaveLength(1);
  });

  it("ajoute les signaux spécifiques à la réserve police", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ publisherId: PUBLISHER_IDS.POLICE, type: "volontariat_reserve_operationnelle" }));

    expect(keys).toEqual(
      expect.arrayContaining([
        "domaine_engagement.sport",
        "domaine_engagement.securite_secours",
        "domaine_engagement.citoyennete",
        "activite.secourir_proteger",
        "motivation_recherche.decouverte_metier",
      ])
    );
    expect(keys).toContain("dispositif.reserve_police_nationale");
  });

  it("déduit le dispositif Réserves des armées du publisher ROC avec ses signaux thématiques", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ publisherId: PUBLISHER_IDS.ROC, type: "volontariat_reserve_operationnelle" }));

    expect(keys).toEqual(
      expect.arrayContaining([
        "dispositif.reserve_armees",
        "motivation_recherche.decouverte_metier",
        "domaine_engagement.sport",
        "domaine_engagement.securite_secours",
        "domaine_engagement.citoyennete",
        "activite.secourir_proteger",
      ])
    );
    expect(keys).toContain("tranche_age.entre_17_18_ans");
    expect(keys).not.toContain("tranche_age.moins_18_ans");
  });

  it("conserve la borne ROC à 17 ans quand openToMinors=true", () => {
    const keys = getMissionScoringRuleKeys(buildMission({ publisherId: PUBLISHER_IDS.ROC, type: "volontariat_reserve_operationnelle", openToMinors: true }));

    expect(keys).toContain("tranche_age.entre_17_18_ans");
    expect(keys).not.toContain("tranche_age.moins_18_ans");
  });
});

// Note : la co-occurrence de DEUX règles sur la même taxonomie `tranche_age` est exercée par
// le cas réel « Service Civique + openToMinors=false » du bloc ci-dessus (deux ensembles
// tranche_age → intersection → {entre_18_25_ans}). Aucun couple de règles `publisherId`/`type`
// ne peut co-occurrer en pratique (un publisher ROC n'émet pas de mission de type pompier),
// donc on ne fabrique pas de scénario artificiel ; la mécanique d'intersection pure est
// validée de façon isolée par le bloc `intersect` ci-dessous.

describe("intersect", () => {
  const set = (...keys: string[]): Set<TaxonomyValueKey> => new Set(keys as TaxonomyValueKey[]);

  it("retourne un ensemble vide pour une liste vide (totale, ne lève pas)", () => {
    expect([...intersect([])]).toEqual([]);
  });

  it("retourne l'ensemble lui-même pour un seul ensemble", () => {
    expect(sorted([...intersect([set("tranche_age.entre_18_25_ans", "tranche_age.entre_25_30_ans")])])).toEqual(
      sorted(["tranche_age.entre_18_25_ans", "tranche_age.entre_25_30_ans"])
    );
  });

  it("retourne l'intersection de plusieurs ensembles", () => {
    const result = intersect([
      set("tranche_age.entre_18_25_ans", "tranche_age.entre_25_30_ans", "tranche_age.entre_30_45_ans"),
      set("tranche_age.entre_25_30_ans", "tranche_age.entre_30_45_ans", "tranche_age.entre_46_67_ans"),
      set("tranche_age.entre_30_45_ans"),
    ]);

    expect([...result]).toEqual(["tranche_age.entre_30_45_ans"]);
  });

  it("retourne un ensemble vide pour des ensembles disjoints", () => {
    expect([...intersect([set("tranche_age.entre_18_25_ans"), set("tranche_age.moins_18_ans")])]).toEqual([]);
  });
});

describe("SCORING_RULES — invariant de sûreté (fail-open inatteignable)", () => {
  // L'allowlist adulte (openToMinors=false) est la source de vérité.
  const adultRule = SCORING_RULES.find((rule) => rule.field === "openToMinors" && rule.condition.operator === "equals" && rule.condition.value === false);
  const adultTrancheAge: string[] = adultRule?.values.filter((key) => key.startsWith("tranche_age.")) ?? [];

  // Toute règle qui injecte `tranche_age` doit, intersectée avec l'allowlist adulte, rester
  // non vide. Sinon une mission openToMinors=false portant cette règle produirait une
  // intersection vide → gate désactivé (fail-open) → des mineurs pourraient matcher.
  const trancheAgeRules: { label: string; keys: string[] }[] = [];
  for (const rule of SCORING_RULES) {
    if (rule === adultRule || rule.mode === "add") {
      continue;
    }
    const trancheKeys = rule.values.filter((key) => key.startsWith("tranche_age."));
    if (trancheKeys.length > 0) {
      const condition = rule.condition.operator === "equals" ? String(rule.condition.value) : rule.condition.operator;
      trancheAgeRules.push({ label: `${rule.field}.${condition}`, keys: trancheKeys });
    }
  }

  it("au moins une règle tranche_age existe (garantit que le test est pertinent)", () => {
    expect(trancheAgeRules.length).toBeGreaterThan(0);
  });

  it.each(trancheAgeRules)("la règle $label conserve au moins une tranche adulte sous openToMinors=false", ({ keys }) => {
    const overlap = keys.filter((key) => adultTrancheAge.includes(key));
    expect(overlap.length).toBeGreaterThan(0);
  });
});
