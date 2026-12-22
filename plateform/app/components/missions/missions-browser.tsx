import type { MissionBrowse, MissionBrowseTaxonomyKey, MissionBrowseTaxonomyParams, NewsletterListChoice, NewsletterSignupSource } from "@engagement/dto";
import { buildMissionBrowseTags, getDomainLabel } from "@engagement/dto";
import { TAXONOMY } from "@engagement/taxonomy";
import { Fragment, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router";

import { LOCATION_LABEL_PARAM } from "~/components/landings/location-filter";
import MissionAlertCard from "~/components/landings/mission-alert-card";
import MissionCard from "~/components/missions/mission-card";
import EmailMissionsModal from "~/components/results/email-missions-modal";
import Pagination from "~/components/ui/pagination";
import { useFocusTrap } from "~/hooks/useFocusTrap";
import { PUBLISHER_ID } from "~/services/config";
import { trackMissionClickedFromBrowse, trackMissionHeartClicked, trackMissionsFilterApplied, trackMissionsPageChanged } from "~/services/tracking/events";
import type { LandingName, MissionDetailNavState, MissionListOrder } from "~/services/tracking/types";
import { FILTER_TYPES, getActiveFilters, getPageWindow, getSelectedValues, getTotalPages, type LandingFilterKey } from "~/utils/landing-missions";
import { buildMissionBrowseHref } from "~/utils/mission";
import { getScrollBehavior } from "~/utils/motion";

// Place de la carte d'inscription aux alertes dans la première page.
const ALERT_CARD_POSITION = 6;

const FILTER_LABELS: Record<LandingFilterKey, string> = {
  departmentCode: "Département",
  tranche_age: "Tranche d'âge",
  activite: "Activités",
  domaine_engagement: "Domaines",
  dispositif: "Type de mission",
  type_mission: "Rythme",
};

// Options fixes dans l'ordre de la taxonomie (départements : alphabétique), quels que soient les résultats (une combinaison sans mission mène à
// l'état vide) : seules les valeurs masquées, hors périmètre ou exclues par la page (ex. réserve Police) sont retirées.
const getFilterOptions = (key: LandingFilterKey, exclude: MissionBrowseTaxonomyParams = {}, include: MissionBrowseTaxonomyParams = {}) => {
  const excludedValues = [exclude[key as MissionBrowseTaxonomyKey] ?? []].flat();
  const scope = [include[key as MissionBrowseTaxonomyKey] ?? []].flat();
  const options = Object.entries(TAXONOMY[key].values as Record<string, { label: string; hidden?: boolean }>)
    .filter(([value, { hidden }]) => !hidden && !excludedValues.includes(value) && (!scope.length || scope.includes(value)))
    .map(([value, { label }]) => ({ value, label }));
  // Les codes « 10 » à « 95 » sont des clés entières, que JS énumère avant « 01 » : on trie les départements par nom.
  return key === "departmentCode" ? options.sort((a, b) => a.label.localeCompare(b.label, "fr")) : options;
};

// Recherche dans les départements : sans casse ni accents (« reunion » trouve « La Réunion »).
const normalizeSearch = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// Groupes de filtres dépliables en cases à cocher (Département avec un champ de recherche). Partagés par la colonne
// desktop (application immédiate) et la fenêtre mobile (application à la sauvegarde) : `idPrefix` évite les
// identifiants en double quand les deux sont dans la page.
function FilterGroups({
  keys,
  exclude,
  include,
  selected,
  onChange,
  idPrefix,
}: {
  keys: LandingFilterKey[];
  exclude?: MissionBrowseTaxonomyParams;
  include?: MissionBrowseTaxonomyParams;
  selected: (key: LandingFilterKey) => string[];
  onChange: (key: LandingFilterKey, next: string[]) => void;
  idPrefix: string;
}) {
  const [openGroups, setOpenGroups] = useState<LandingFilterKey[]>(["departmentCode"]);
  const [departmentQuery, setDepartmentQuery] = useState("");

  const handleToggleGroup = (key: LandingFilterKey) => {
    setOpenGroups((prev) => (prev.includes(key) ? prev.filter((openKey) => openKey !== key) : [...prev, key]));
  };

  return (
    // Pas de padding horizontal sur le panneau : les en-têtes de groupe le traversent de bord à bord, pour que leur
    // fond au survol couvre toute la largeur (comme les entrées du menu principal).
    <div className="bg-background flex flex-col drop-shadow-[0_2px_3px_rgba(0,0,18,0.16)]">
      {keys.map((key, index) => {
        const selectedValues = selected(key);
        const open = openGroups.includes(key);
        const panelId = `${idPrefix}-${key}`;
        return (
          <div key={key} className={`mx-6 ${index > 0 ? "border-border-default-grey border-t" : ""}`}>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => handleToggleGroup(key)}
              className="text-label-grey -mx-6! flex w-[calc(100%+3rem)] items-center justify-between px-6 py-6 text-left"
            >
              {FILTER_LABELS[key]}
              {selectedValues.length > 0 && <span className="fr-sr-only">{`, ${selectedValues.length} sélectionné${selectedValues.length > 1 ? "s" : ""}`}</span>}
              <span aria-hidden="true" className={`text-blue-france-sun fr-icon--sm ${open ? "fr-icon-arrow-up-s-line" : "fr-icon-arrow-down-s-line"}`} />
            </button>
            <fieldset id={panelId} hidden={!open} className="fr-fieldset m-0! p-0! pt-4! pb-6!">
              <legend className="fr-sr-only">{FILTER_LABELS[key]}</legend>
              {key === "departmentCode" && (
                <div className="fr-input-group fr-fieldset__element mb-6! p-0!">
                  <label className="fr-label fr-sr-only" htmlFor={`${panelId}-recherche`}>
                    Rechercher un département
                  </label>
                  <div className="fr-input-wrap fr-icon-search-line">
                    <input
                      id={`${panelId}-recherche`}
                      type="search"
                      className="fr-input"
                      placeholder="Rechercher département"
                      value={departmentQuery}
                      onChange={(event) => setDepartmentQuery(event.target.value)}
                    />
                  </div>
                </div>
              )}
              {/* Département : la centaine d'options défile dans une zone d'une dizaine de lignes (maquette). */}
              <div className={key === "departmentCode" ? "max-h-100 overflow-y-auto" : ""}>
                {getFilterOptions(key, exclude, include)
                  .filter((option) => key !== "departmentCode" || normalizeSearch(option.label).includes(normalizeSearch(departmentQuery)))
                  .map((option) => {
                    const inputId = `${panelId}-${option.value}`;
                    const checked = selectedValues.includes(option.value);
                    return (
                      <div key={option.value} className="fr-fieldset__element mb-4! p-0! last:mb-0!">
                        <div className="fr-checkbox-group">
                          {/* Le JS du DSFR annote les cases (`data-fr-js-*`) avant l'hydratation : écart attendu. */}
                          <input
                            suppressHydrationWarning
                            type="checkbox"
                            id={inputId}
                            checked={checked}
                            onChange={() => onChange(key, checked ? selectedValues.filter((value) => value !== option.value) : [...selectedValues, option.value])}
                          />
                          <label className="fr-label" htmlFor={inputId}>
                            {option.label}
                          </label>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </fieldset>
          </div>
        );
      })}
    </div>
  );
}

// Fenêtre mobile « Modifier mes réponses » : les choix restent en brouillon et ne sont appliqués qu'à la
// sauvegarde ; Annuler, la croix, Échap ou un clic sur le fond referment sans rien changer.
function FiltersSheet({
  keys,
  exclude,
  include,
  initialValues,
  onSave,
  onClose,
}: {
  keys: LandingFilterKey[];
  exclude?: MissionBrowseTaxonomyParams;
  include?: MissionBrowseTaxonomyParams;
  initialValues: Record<string, string[]>;
  onSave: (values: Record<string, string[]>) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState(initialValues);

  // Échap, piège de focus et restitution du focus au bouton d'ouverture (RGAA 12.9 / 7.3).
  useFocusTrap(sheetRef, true, onClose);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return createPortal(
    // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events, jsx-a11y-x/no-noninteractive-element-interactions -- Le clic ne concerne que l'arrière-plan du dialogue, qui reste fermable au clavier via Échap et le bouton dédié.
    <div
      ref={sheetRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-1750 flex items-end bg-black/50"
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="bg-background flex max-h-[90vh] w-full flex-col gap-6 rounded-t-[20px] px-3.5 pt-7 pb-4 shadow-[0_6px_18px_0_rgba(0,0,18,0.16)]">
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="fr-text--lead text-title-grey mb-0! font-bold">
            Modifier mes réponses
          </h2>
          <button type="button" onClick={onClose} className="fr-btn fr-btn--tertiary-no-outline fr-btn--sm fr-icon-close-line -mt-4" title="Fermer">
            Fermer
          </button>
        </div>

        <div className="-mx-3.5 flex-1 overflow-y-auto px-3.5 pb-1">
          <FilterGroups
            keys={keys}
            exclude={exclude}
            include={include}
            selected={(key) => values[key] ?? []}
            onChange={(key, next) => setValues((prev) => ({ ...prev, [key]: next }))}
            idPrefix="missions-filtre-mobile"
          />
        </div>

        <div className="flex flex-col gap-2.5">
          <button type="button" onClick={() => onSave(values)} className="fr-btn fr-btn--lg w-full! justify-center!">
            Sauvegarder mes réponses
          </button>
          <button type="button" onClick={onClose} className="fr-btn fr-btn--tertiary fr-btn--sm w-full! justify-center!">
            Annuler
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// Liste de missions filtrable des landings et de la page /missions. Desktop : filtres en colonne à gauche (dont le
// département), cartes et pagination à droite. Mobile : les filtres s'ouvrent dans une fenêtre depuis un bouton
// collé en bas de l'écran (certaines landings gardent en plus un champ d'adresse `LocationFilter` dans leur hero). L'état vit dans l'URL (chaque
// changement relance le loader de la page, qui applique le réglage `LandingMissionsConfig`).
export default function MissionsBrowser({
  missions,
  total,
  page,
  filters,
  exclude,
  include,
  pageName,
  listOrder,
  blockIndex,
  backTo,
  alertCard = false,
  signupSource,
  newsletterLists,
  overlapHero = true,
}: {
  missions: MissionBrowse[];
  total: number;
  page: number;
  filters: LandingFilterKey[];
  // Valeurs retirées des options de filtre (`exclude` de la `LandingMissionsConfig`).
  exclude?: MissionBrowseTaxonomyParams;
  // Périmètre de la page : les filtres affichés ne proposent que ses valeurs.
  include?: MissionBrowseTaxonomyParams;
  pageName: "missions_list" | LandingName;
  // Ordre de la liste affichée (calculé par le loader avec les paramètres envoyés à l'API), pour lire les rangs.
  listOrder: MissionListOrder;
  // Index du bloc dans la page CMS (landings uniquement).
  blockIndex?: number;
  backTo: string;
  // Carte d'inscription aux alertes en première page (`alertCard` de la `LandingMissionsConfig`) : la page 1 compte alors une mission de moins.
  alertCard?: boolean;
  // Source Brevo de la carte d'inscription aux alertes.
  signupSource?: NewsletterSignupSource;
  newsletterLists?: NewsletterListChoice;
  // Les premières cartes remontent sur le bas du hero (fond prévu pour) ; à désactiver sous un hero à visuel.
  overlapHero?: boolean;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [sheetOpen, setSheetOpen] = useState(false);
  // Mission à recevoir par email (cœur d'une carte) : ouvre la modale d'envoi, comme dans les résultats.
  const [emailMissionId, setEmailMissionId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Filtres de l'affichage précédent : un filtre coché est tracé une fois la nouvelle liste chargée, avec son
  // nombre de résultats, quel que soit l'endroit où il a été coché (colonne, fenêtre mobile, localisation).
  const previousParamsRef = useRef(searchParams);

  useEffect(() => {
    const previousParams = previousParamsRef.current;
    previousParamsRef.current = searchParams;
    const addedFilter = filters
      .map((key) => ({ key, value: getSelectedValues(searchParams, key).find((value) => !getSelectedValues(previousParams, key).includes(value)) }))
      .find((filter) => filter.value);
    if (!addedFilter?.value) return;

    const activeFilterCount = filters.reduce((sum, key) => sum + getSelectedValues(searchParams, key).length, 0);
    trackMissionsFilterApplied({ filterType: FILTER_TYPES[addedFilter.key], filterValue: addedFilter.value, activeFilterCount, resultsCount: total });
  }, [missions]);

  const updateFilters = (values: Record<string, string[]>) => {
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.delete("page");
        // Départements changés à la main : l'adresse saisie dans le hero d'une landing (et son tri par distance) ne correspond plus.
        if (values.departmentCode && values.departmentCode.join() !== params.getAll("departmentCode").join()) {
          params.delete(LOCATION_LABEL_PARAM);
          params.delete("lat");
          params.delete("lon");
        }
        for (const [key, next] of Object.entries(values)) {
          params.delete(key);
          for (const value of next) params.append(key, value);
        }
        return params;
      },
      { preventScrollReset: true },
    );
  };

  const handleReset = () => {
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        for (const key of filters) params.delete(key);
        params.delete(LOCATION_LABEL_PARAM);
        params.delete("lat");
        params.delete("lon");
        params.delete("page");
        return params;
      },
      { preventScrollReset: true },
    );
  };

  const handlePageChange = (newPage: number) => {
    trackMissionsPageChanged({ pageName, fromPage: page, toPage: newPage, totalPages });
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (newPage === 1) params.delete("page");
        else params.set("page", String(newPage));
        return params;
      },
      { preventScrollReset: true },
    );
    listRef.current?.scrollIntoView({ behavior: getScrollBehavior(), block: "start" });
  };

  const handleSheetSave = (values: Record<string, string[]>) => {
    updateFilters(values);
    setSheetOpen(false);
  };

  const totalPages = getTotalPages(total, alertCard);
  const { offset } = getPageWindow(page, alertCard);
  // Page 1 : carte d'alertes en 6e position, ou après la dernière mission s'il y en a moins de 5.
  const alertCardAfterIndex = Math.min(ALERT_CARD_POSITION - 1, missions.length) - 1;

  // Les premières cartes chevauchent le bas du hero : -160px moins l'espacement entre sections sur mobile et
  // tablette, et à côté de la colonne de filtres sur desktop.
  return (
    <section className={`fr-container relative z-10 flex flex-col gap-6 lg:flex-row ${overlapHero ? "-mt-40 lg:-mt-50" : ""}`}>
      <h2 className="fr-sr-only">Missions disponibles</h2>

      {/* Desktop : colonne de filtres à gauche, qui défile avec la page. */}
      <div className="hidden h-fit flex-col gap-6 lg:flex lg:w-74 lg:shrink-0">
        <FilterGroups
          keys={filters}
          exclude={exclude}
          include={include}
          selected={(key) => getSelectedValues(searchParams, key)}
          onChange={(key, next) => updateFilters({ [key]: next })}
          idPrefix="missions-filtre"
        />
      </div>

      <div ref={listRef} className="flex min-w-0 flex-1 scroll-mt-4 flex-col gap-8">
        {/* RGAA 7.5 : le nombre de résultats est annoncé après chaque changement de filtre. */}
        <p role="status" className="fr-sr-only">{`${total.toLocaleString("fr-FR")} mission${total > 1 ? "s" : ""} disponible${total > 1 ? "s" : ""}`}</p>

        {missions.length === 0 ? (
          <div className="bg-background flex flex-col items-start gap-4 p-6">
            <p className="fr-text--lg mb-0!">Aucune mission n'a été trouvée avec vos critères</p>
            <button type="button" onClick={handleReset} className="fr-btn fr-btn--secondary">
              Réinitialiser les filtres
            </button>
          </div>
        ) : (
          <ul role="list" className="m-0! grid list-none! grid-cols-1 gap-6 p-0! md:grid-cols-2">
            {missions.map((mission, index) => (
              <Fragment key={mission.id}>
                <li className="min-w-0 p-0!">
                  {/* Impression comptée par le jstag API Engagement (chargé dans root.tsx) quand la carte est visible,
                    comme dans le widget : une par mission affichée, attribuée à TrouveTaMission comme diffuseur. */}
                  <span data-name="tracker_counter" data-id={mission.id} data-publisher={PUBLISHER_ID} />
                  <MissionCard
                    image={mission.photo ?? mission.organizationLogo ?? mission.domainLogo}
                    domainLabel={getDomainLabel(mission.domain)}
                    title={mission.title}
                    to={buildMissionBrowseHref(mission)}
                    state={{ entrySource: pageName, backTo } satisfies MissionDetailNavState}
                    onClick={() =>
                      trackMissionClickedFromBrowse(mission, {
                        section: pageName === "missions_list" ? "missions_list" : "missions_browser",
                        entryPage: pageName,
                        opensExternal: false,
                        rank: offset + index + 1,
                        pageNumber: page,
                        blockIndex,
                        // Place visuelle dans la page : la carte d'alertes occupe un emplacement de la page 1.
                        positionInPage: index + 1 + (alertCard && page === 1 && index > alertCardAfterIndex ? 1 : 0),
                        listOrder,
                        activeFilters: getActiveFilters(searchParams, { filters, include }),
                      })
                    }
                    tags={buildMissionBrowseTags(mission)}
                    publisherName={mission.publisherName}
                    publisherLogo={mission.publisherLogo}
                    onEmailClick={() => {
                      trackMissionHeartClicked({ heartLocation: pageName, missionId: mission.id });
                      setEmailMissionId(mission.id);
                    }}
                  />
                </li>
                {alertCard && page === 1 && index === alertCardAfterIndex && (
                  <li className="min-w-0 p-0!">
                    <MissionAlertCard signupSource={signupSource} newsletterLists={newsletterLists} />
                  </li>
                )}
              </Fragment>
            ))}
          </ul>
        )}

        <Pagination page={page} totalPages={totalPages} onPageChange={handlePageChange} ariaLabel="Pagination des missions" />

        {/* Mobile : bouton collé en bas de l'écran tant que la liste est visible. */}
        <div className="bg-background sticky bottom-0 z-20 -mx-4 p-2 lg:hidden">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="fr-btn fr-btn--secondary fr-btn--lg fr-btn--icon-left fr-icon-equalizer-line bg-background! w-full! justify-center!"
          >
            Modifier mes critères
          </button>
        </div>
      </div>

      {/* Pas de `userScoringId` : le visiteur n'a pas fait le quiz, l'envoi porte sur la seule mission choisie. Sans
          `publisherId`, la modale trace `email_missions.sent` avec la page courante comme page d'entrée. */}
      <EmailMissionsModal
        userScoringId={undefined}
        entryPage={pageName}
        missionId={emailMissionId ?? undefined}
        heartLocation={pageName}
        open={emailMissionId !== null}
        onOpenChange={(open) => !open && setEmailMissionId(null)}
      />

      {sheetOpen && (
        <FiltersSheet
          keys={filters}
          exclude={exclude}
          include={include}
          initialValues={Object.fromEntries(filters.map((key) => [key, getSelectedValues(searchParams, key)]))}
          onSave={handleSheetSave}
          onClose={() => setSheetOpen(false)}
        />
      )}
    </section>
  );
}
