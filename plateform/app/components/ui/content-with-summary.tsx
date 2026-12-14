import type { ReactNode } from "react";

import TableOfContents from "~/components/ui/table-of-contents";

type Props = {
  contentId: string;
  // Change avec la page affichée : le sommaire est alors reconstruit.
  summaryKey: string;
  children: ReactNode;
  footer?: ReactNode;
};

// Blocs du CMS avec leur sommaire, collant à gauche sur desktop (dispositifs et articles).
export default function ContentWithSummary({ contentId, summaryKey, children, footer }: Props) {
  return (
    <div className="fr-container py-8 md:py-14 lg:grid lg:grid-cols-[15rem_1fr] lg:items-start lg:gap-16">
      <TableOfContents key={summaryKey} contentId={contentId} className="mb-8 lg:sticky lg:top-4 lg:mb-0" />
      {/* `col-start-2` : le sommaire est absent au rendu serveur, le contenu ne doit pas prendre sa colonne. */}
      <div className="min-w-0 lg:col-start-2">
        {/* Les blocs portent leur propre `fr-container` centré : dans la colonne, ils en prennent toute la largeur.
            Espacement serré entre les blocs d'une même section ; une nouvelle section (bloc qui s'ouvre sur un h2) prend plus d'air. */}
        <div
          id={contentId}
          className="flex flex-col gap-6 md:gap-8 [&_.fr-container]:max-w-none! [&_.fr-container]:px-0! [&>section>:last-child]:mb-0! [&>section:not(:first-child):has(>h2:first-child)]:mt-6 md:[&>section:not(:first-child):has(>h2:first-child)]:mt-7 [&_section>p]:text-lg! [&_section>p]:leading-7! [&_section_li]:text-lg! [&_section_li]:leading-7!"
        >
          {children}
        </div>
        {footer}
      </div>
    </div>
  );
}
