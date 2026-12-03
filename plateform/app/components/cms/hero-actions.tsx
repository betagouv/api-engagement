import type { CmsHeroTag } from "~/types/cms";

// Couleurs (fond de la pastille d'icône, icône) proposées dans le CMS pour les pastilles du hero.
const TAG_COLORS: Record<CmsHeroTag["color"], string> = {
  bleu: "bg-blue-france-950 text-(--blue-france-sun-113-625)",
  vert: "bg-green-bourgeon-975 text-(--green-emeraude-main-632)",
  caramel: "bg-brown-caramel-950 text-(--brown-caramel-main-648)",
  rose: "bg-pink-tuile-950 text-(--pink-tuile-main-556)",
  jaune: "bg-yellow-tournesol-950 text-(--yellow-tournesol-main-731)",
};

const isExternal = (url: string) => /^https?:\/\//i.test(url);

type HeroLink = { label: string; url: string };

// Sous la description du hero CMS : pastilles, bouton principal (lien, ou quiz à défaut), bouton secondaire et indication.
// Un lien externe s'ouvre dans un nouvel onglet, signalé par l'icône et le titre (RGAA 13.2).
export default function HeroActions({
  tags,
  primary,
  secondary,
  hint,
  ctaLabel = "Trouve ta mission",
  onStartQuiz,
}: {
  tags: CmsHeroTag[];
  primary: HeroLink | null;
  secondary: HeroLink | null;
  hint: string | null;
  ctaLabel?: string;
  onStartQuiz: () => void;
}) {
  return (
    // Mobile : bouton puis pastilles (maquette) ; à partir de la tablette : pastilles puis bouton.
    <div className="flex flex-col md:max-w-[378px] lg:max-w-[619px]">
      {tags.length > 0 && (
        <ul role="list" className="order-2 m-0! mt-4! flex list-none! flex-wrap gap-2 p-0! md:order-1 md:mt-0! md:mb-6!">
          {tags.map((tag) => (
            <li key={tag.label} className="bg-background flex items-center gap-2 rounded-full p-1 pr-3! shadow-[0_4px_7px_rgba(0,0,0,0.1)]">
              <span aria-hidden="true" className={`flex size-6 items-center justify-center rounded-full ${TAG_COLORS[tag.color] ?? TAG_COLORS.bleu}`}>
                <span className={`fr-icon-${tag.icon} fr-icon--xs`} />
              </span>
              <span className="text-default-grey text-xs">{tag.label}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="order-1 md:order-2">
        <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:gap-6">
          {primary ? (
            <HeroButton link={primary} className="fr-btn--lg" />
          ) : (
            <button type="button" onClick={onStartQuiz} className="fr-btn fr-btn--lg w-full! justify-center! md:w-auto!">
              {ctaLabel}
            </button>
          )}
          {secondary && <HeroButton link={secondary} className="fr-btn--secondary fr-btn--lg" />}
        </div>

        {hint && <p className="fr-text--xs text-mention-grey fr-mt-1w mb-0! italic">{hint}</p>}
      </div>
    </div>
  );
}

// Aussi utilisé pour le bouton du bloc Étapes.
export function HeroButton({ link, className }: { link: HeroLink; className: string }) {
  if (!isExternal(link.url)) {
    return (
      <a href={link.url} className={`fr-btn w-full! justify-center! md:w-auto! ${className}`}>
        {link.label}
      </a>
    );
  }
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      title={`${link.label} - nouvelle fenêtre`}
      className={`fr-btn fr-btn--icon-right fr-icon-external-link-line w-full! justify-center! md:w-auto! ${className}`}
    >
      {link.label}
    </a>
  );
}
