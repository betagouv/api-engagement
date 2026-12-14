import DoubleQuotesSvg from "~/assets/svg/double-quotes.svg";
import Carousel from "~/components/ui/carousel";
import type { CmsMedia } from "~/types/cms";

import { PICTOGRAMS } from "./pictograms";

type Quote = { quote: string; author: string; role: string | null; photo: CmsMedia | null };

// Citations encadrées (bloc « Témoignage (citation) ») : une seule en pleine largeur, plusieurs en carrousel (grille de 2 sur desktop).
export default function Quotes({ quotes, layout, icon = PICTOGRAMS.podcast }: { quotes: Quote[]; layout?: "carte" | "filet" | null; icon?: string }) {
  // Filet bleu : citations mises en exergue dans le texte, les unes sous les autres.
  if (layout === "filet") {
    return (
      <div className="fr-container flex flex-col gap-8">
        {quotes.map(({ quote, author, role }) => (
          <figure key={quote} className="m-0! flex flex-col gap-4 border-l-3 border-[#000091] px-6 md:px-15">
            {/* Sombre : le pictogramme garde ses couleurs, sur une pastille claire (maquette). */}
            <span className="self-start dark:rounded-full dark:bg-[#bfccfb] dark:p-2">
              <img src={icon} alt="" className="block size-15" loading="lazy" />
            </span>
            <blockquote className="m-0!">
              <p className="mb-0! text-[1.375rem]! leading-7! font-bold text-title-grey">“{quote}”</p>
            </blockquote>
            <figcaption className="text-mention-grey">{[author, role].filter(Boolean).join(", ")}</figcaption>
          </figure>
        ))}
      </div>
    );
  }
  if (quotes.length === 1) {
    return (
      <div className="fr-container">
        <QuoteCard {...quotes[0]} />
      </div>
    );
  }
  return (
    <div className="fr-container">
      <Carousel
        label="Témoignages"
        previousLabel="Témoignages précédents"
        nextLabel="Témoignages suivants"
        listClassName="py-1! lg:grid lg:grid-cols-2 lg:mx-0! lg:px-0!"
        itemClassName="w-79.5 md:w-110.5 lg:w-auto"
      >
        {quotes.map((quote) => (
          <QuoteCard key={quote.author} {...quote} />
        ))}
      </Carousel>
    </div>
  );
}

function QuoteCard({ quote, author, role, photo }: Quote) {
  return (
    <figure className="m-0! flex h-full flex-col gap-6 rounded-2xl border border-[#e9e1f0] bg-[#faf9fc] p-6 dark:border-[#353535] dark:bg-[#1e1e1e]">
      <img src={DoubleQuotesSvg} alt="" className="size-8" loading="lazy" />
      <blockquote className="m-0! flex-1">
        <p className="mb-0! text-default-grey">{quote}</p>
      </blockquote>
      <figcaption className="flex items-center gap-3">
        {photo ? (
          <img src={photo.url} alt="" className="size-11.5 shrink-0 rounded-full object-cover" loading="lazy" />
        ) : (
          <span className="size-11.5 shrink-0 rounded-full bg-[#d9d9d9]" aria-hidden="true" />
        )}
        <span>
          {role && <span className="fr-text--sm mb-0! block text-mention-grey">{role}</span>}
          <span className="block text-lg leading-7 font-bold text-[#786f78] dark:text-mention-grey">{author}</span>
        </span>
      </figcaption>
    </figure>
  );
}
