import { useEffect, useState } from "react";

type Heading = { id: string; label: string };

// « Titre de section » → « titre-de-section » : ancre lisible dans l'URL.
const toAnchor = (label: string) =>
  label
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// Sommaire DSFR des titres de niveau 2 du contenu (`contentId`) : ils viennent de blocs variés du CMS (titre de bloc, « Titre 1 » du texte riche),
// on les lit donc dans la page une fois rendue et on leur donne une ancre. Rien tant qu'il n'y en a pas (rendu serveur compris).
// Un titre marqué `data-toc="false"` (encart de missions, bandeau d'action) n'y figure pas. Repliable sous le desktop.
export default function TableOfContents({ contentId, className }: { contentId: string; className?: string }) {
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const used = new Set<string>();
    const elements = document.querySelectorAll<HTMLHeadingElement>(`#${contentId} h2:not([data-toc="false"])`);
    const found = [...elements].map((element) => {
      const label = element.textContent?.trim() ?? "";
      if (!element.id) {
        const base = toAnchor(label) || "section";
        let id = base;
        for (let i = 2; used.has(id) || document.getElementById(id); i++) id = `${base}-${i}`;
        element.id = id;
      }
      used.add(element.id);
      return { id: element.id, label };
    });
    setHeadings(found.filter((heading) => heading.label));
  }, [contentId]);

  if (headings.length === 0) return null;

  return (
    <nav role="navigation" className={`fr-summary p-4! ${className ?? ""}`} aria-labelledby={`${contentId}-summary`}>
      <div className="flex items-center justify-between gap-4">
        <p className="fr-summary__title text-base! normal-case!" id={`${contentId}-summary`}>
          Sommaire
        </p>
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-controls={`${contentId}-summary-list`}
          title={open ? "Replier le sommaire" : "Déplier le sommaire"}
          className={`fr-btn fr-btn--tertiary-no-outline fr-btn--sm lg:hidden! ${open ? "fr-icon-arrow-up-s-line" : "fr-icon-arrow-down-s-line"}`}
        >
          {open ? "Replier le sommaire" : "Déplier le sommaire"}
        </button>
      </div>
      <ol id={`${contentId}-summary-list`} className={`fr-summary__list mb-0! [&>li:last-child]:mb-0! [&>li:last-child]:pb-0! lg:block! ${open ? "" : "hidden!"}`}>
        {headings.map((heading) => (
          <li key={heading.id}>
            <a className="fr-summary__link text-sm! leading-6! text-blue-france-sun! no-underline! [--underline-idle-width:var(--underline-max-width)]!" href={`#${heading.id}`}>
              {heading.label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
