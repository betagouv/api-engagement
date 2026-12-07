import { Fragment } from "react";
import { data, Link, useLoaderData } from "react-router";

import { type CmsBlocksContext } from "~/components/cms";
import ComponentPreview from "~/components/cms/component-preview";
import { CMS_COMPONENT_EXAMPLES, CMS_COMPONENT_MISSION_DETAIL, CMS_COMPONENT_MISSIONS } from "~/config/cms-components";
import { CMS_PAGE_TEMPLATES, type CmsPageTemplate } from "~/config/cms-page-templates";
import type { CmsBlock } from "~/types/cms";
import { resolveCmsButton } from "~/utils/cms-missions";
import { type CmsComponentField, getBlockSchema, getContentTypeSchema } from "~/services/cms-components.server";
import { CMS_PUBLIC_URL } from "~/services/cms.server";

import type { Route } from "./+types/cms-components";

// Page interne des composants du CMS : rendu de chaque bloc avec des données d'exemple et liste de ses champs,
// lue dans les schémas Strapi (cms/src/components) ; onglet « Modèles de page » : ce que chaque type de page affiche
// autour des blocs. Non indexée, affichée dans l'admin Strapi (menu « Composants du CMS »).
export function meta(): Route.MetaDescriptors {
  return [{ title: "Composants du CMS" }, { name: "robots", content: "noindex, nofollow" }];
}

const BLOCK_UIDS = [...new Set(CMS_COMPONENT_EXAMPLES.map(({ block }) => block.__component))];

const CONTEXT: CmsBlocksContext = {
  landing: "landing_cms_components",
  path: "/_cms/components",
  missionsByBlock: { 0: CMS_COMPONENT_MISSIONS },
  missionDetailsByBlock: { 0: CMS_COMPONENT_MISSION_DETAIL },
  browsersByBlock: { 0: { missions: CMS_COMPONENT_MISSIONS, total: CMS_COMPONENT_MISSIONS.length, page: 1 } },
  hasMissionsBrowser: false,
  ctaLabel: null,
  onStartQuiz: () => {},
  onLocationSearch: async () => {},
  missionsCta: (_section, custom) => ({ ...resolveCmsButton(custom, { to: "/quiz/age", label: "Trouver ma mission" }), onClick: () => {} }),
};

// Seule l'admin Strapi peut afficher la page en iframe.
export function headers() {
  return { "Content-Security-Policy": `frame-ancestors 'self' ${CMS_PUBLIC_URL}` };
}

export async function loader({ request }: Route.LoaderArgs) {
  // Ouverte directement dans un onglet (hors iframe de l'admin Strapi) : 404. Les navigations internes (`?bloc=`) sont des
  // requêtes `fetch` (`Sec-Fetch-Dest: empty`), elles restent autorisées.
  if (request.headers.get("Sec-Fetch-Dest") === "document") throw data("Page introuvable", { status: 404 });
  const { searchParams } = new URL(request.url);
  const displayNames: Record<string, string> = {};
  for (const uid of BLOCK_UIDS) displayNames[uid] = getBlockSchema(uid)?.displayName ?? uid;

  // Modèle affiché : `?modele=dispositif` (onglet « Modèles de page »).
  const template = CMS_PAGE_TEMPLATES.find(({ id }) => id === searchParams.get("modele"));
  if (template) {
    return { displayNames, selected: null, schema: null, template, templateSchema: template.contentType ? getContentTypeSchema(template.contentType) : null };
  }

  // Bloc affiché : `?bloc=blocks.hero` (lien partageable), le premier par défaut.
  const requested = searchParams.get("bloc");
  const selected = requested && BLOCK_UIDS.includes(requested as CmsBlock["__component"]) ? requested : BLOCK_UIDS[0];
  return { displayNames, selected, schema: getBlockSchema(selected), template: null, templateSchema: null };
}

export default function CmsComponents() {
  const { displayNames, selected, schema, template, templateSchema } = useLoaderData<typeof loader>();
  const examples = CMS_COMPONENT_EXAMPLES.filter(({ block }) => block.__component === selected);
  const tagClassName = (current: boolean) => `fr-tag whitespace-nowrap ${current ? "bg-(--background-active-blue-france)! text-(--text-inverted-blue-france)!" : ""}`;

  return (
    <main id="contenu" tabIndex={-1} className="pb-16">
      {/* Menu horizontal collant, défilable latéralement : le contenu garde toute la largeur de l'écran. */}
      <nav aria-label="Composants du CMS" className="sticky top-0 z-20 border-b border-gray-300 bg-(--background-default-grey)">
        <ul className="fr-container flex list-none! gap-2 pt-3! pb-0!">
          <li className="p-0!">
            <Link to="?" aria-current={template ? undefined : "page"} className={`fr-btn fr-btn--sm ${template ? "fr-btn--tertiary" : ""}`}>
              Blocs
            </Link>
          </li>
          <li className="p-0!">
            <Link to={`?modele=${CMS_PAGE_TEMPLATES[0].id}`} aria-current={template ? "page" : undefined} className={`fr-btn fr-btn--sm ${template ? "" : "fr-btn--tertiary"}`}>
              Modèles de page
            </Link>
          </li>
        </ul>
        <ul className="fr-container flex list-none! gap-2 overflow-x-auto py-3!">
          {template
            ? CMS_PAGE_TEMPLATES.map(({ id, label }) => (
                <li key={id} className="shrink-0 p-0!">
                  <Link to={`?modele=${id}`} aria-current={id === template.id ? "page" : undefined} className={tagClassName(id === template.id)}>
                    {label}
                  </Link>
                </li>
              ))
            : BLOCK_UIDS.map((uid) => (
                <li key={uid} className="shrink-0 p-0!">
                  <Link to={`?bloc=${uid}`} aria-current={uid === selected ? "page" : undefined} className={tagClassName(uid === selected)}>
                    {displayNames[uid]}
                  </Link>
                </li>
              ))}
        </ul>
      </nav>

      {template ? (
        <TemplateView template={template} fields={templateSchema?.fields ?? null} />
      ) : (
        <div>
          <div className="fr-container pt-8 md:pt-12">
            <p className="fr-text--sm text-mention-grey! mb-1!">Composants du CMS</p>
            <h1 className="mb-1!">{selected && displayNames[selected]}</h1>
            <p className="fr-text--sm text-mention-grey! mb-4!">
              <code>{selected}</code>
            </p>
            {schema?.description && <p>{schema.description}</p>}
          </div>

          {schema && selected && <ComponentPreview key={selected} uid={selected} fields={schema.fields} examples={examples} context={CONTEXT} />}

          {schema && (
            <div className="fr-container">
              <h2 className="fr-h4">Référence des champs</h2>
              <p className="fr-text--sm text-mention-grey!">* champ obligatoire</p>
              <div className="fr-table fr-table--sm">
                <div className="fr-table__wrapper">
                  <div className="fr-table__container">
                    <div className="fr-table__content">
                      <table>
                        <caption className="fr-sr-only">Champs du bloc {schema.displayName}</caption>
                        <thead>
                          <tr>
                            <th scope="col">Champ</th>
                            <th scope="col">Description</th>
                          </tr>
                        </thead>
                        <tbody>
                          <FieldRows fields={schema.fields} depth={0} />
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </main>
  );
}

const SOURCES = {
  champs: { label: "Champs", className: "border-2 border-blue-france-sun bg-white" },
  auto: { label: "Automatique", className: "border-2 border-dashed border-gray-400 bg-gray-50" },
  blocs: { label: "Blocs", className: "border-2 border-blue-france-sun bg-blue-france-950" },
};

// Schéma filaire d'un modèle de page : les zones dans l'ordre d'affichage, d'où vient leur contenu, puis les champs du content-type.
function TemplateView({ template, fields }: { template: CmsPageTemplate; fields: CmsComponentField[] | null }) {
  return (
    <div className="fr-container pt-8 md:pt-12">
      <p className="fr-text--sm text-mention-grey! mb-1!">Modèles de page</p>
      <h1 className="mb-1!">{template.label}</h1>
      <p className="fr-text--sm text-mention-grey! mb-4!">
        <code>{template.url}</code>
        {template.example && (
          <>
            {" · "}
            <a href={template.example} target="_blank" rel="noopener" className="fr-link fr-link--sm">
              Voir une page réelle
            </a>
          </>
        )}
      </p>
      <p>{template.description}</p>

      <h2 className="fr-h4">Mise en page</h2>
      <ul className="fr-raw-list mb-4! flex flex-wrap gap-6">
        {Object.values(SOURCES).map(({ label, className }) => (
          <li key={label} className="flex items-center gap-2">
            <span className={`inline-block size-5 ${className}`} aria-hidden="true" />
            <span className="fr-text--sm mb-0!">{label}</span>
          </li>
        ))}
      </ul>
      <ol className="fr-raw-list mb-12! flex max-w-3xl flex-col gap-3">
        {template.zones.map((zone) => (
          <li key={zone.label} className={`p-4 ${zone.source === "blocs" ? "py-10" : ""} ${SOURCES[zone.source].className}`}>
            <p className="fr-text--bold mb-1!">
              {zone.label} <span className="fr-text--xs font-normal text-mention-grey">({SOURCES[zone.source].label})</span>
            </p>
            <p className="fr-text--sm mb-0!">{zone.detail}</p>
            {zone.fields && (
              <p className="fr-text--xs mt-2! mb-0! text-mention-grey">
                {zone.fields.map((field, index) => (
                  <Fragment key={field}>
                    {index > 0 && ", "}
                    <code>{field}</code>
                  </Fragment>
                ))}
              </p>
            )}
          </li>
        ))}
      </ol>

      {fields && (
        <>
          <h2 className="fr-h4">Référence des champs</h2>
          <p className="fr-text--sm text-mention-grey!">* champ obligatoire</p>
          <div className="fr-table fr-table--sm">
            <div className="fr-table__wrapper">
              <div className="fr-table__container">
                <div className="fr-table__content">
                  <table>
                    <caption className="fr-sr-only">Champs du modèle {template.label}</caption>
                    <thead>
                      <tr>
                        <th scope="col">Champ</th>
                        <th scope="col">Description</th>
                      </tr>
                    </thead>
                    <tbody>
                      <FieldRows fields={fields} depth={0} />
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function FieldRows({ fields, depth }: { fields: CmsComponentField[]; depth: number }) {
  return fields.map((field) => (
    <Fragment key={field.name}>
      <tr>
        <td style={{ paddingLeft: `${depth * 1.5 + 0.75}rem` }}>
          {depth > 0 && "↳ "}
          <code>{field.name}</code>
          {field.required && " *"}
        </td>
        <td>
          {field.description && <p className="fr-text--sm mb-1!">{field.description}</p>}
          <p className="fr-text--xs text-mention-grey! mb-1!">{field.typeLabel}</p>
          {field.options.length > 0 && (
            <ul className="fr-tags-group">
              {field.options.map((option) => (
                <li key={option}>
                  <p className="fr-tag fr-tag--sm">
                    {option}
                    {option === field.defaultValue && " (défaut)"}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {field.options.length === 0 && field.defaultValue && (
            <ul className="fr-tags-group">
              <li>
                <p className="fr-tag fr-tag--sm">défaut : {field.defaultValue}</p>
              </li>
            </ul>
          )}
        </td>
      </tr>
      <FieldRows fields={field.children} depth={depth + 1} />
    </Fragment>
  ));
}
