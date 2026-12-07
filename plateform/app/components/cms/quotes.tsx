import DoubleQuotesSvg from "~/assets/svg/double-quotes.svg";
import Carousel from "~/components/ui/carousel";
import type { CmsMedia } from "~/types/cms";

type Quote = { quote: string; author: string; role: string | null; photo: CmsMedia | null };

// Citations encadrées (bloc « Témoignage (citation) ») : une seule en pleine largeur, plusieurs en carrousel (grille de 2 sur desktop).
export default function Quotes({ quotes }: { quotes: Quote[] }) {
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
    <figure className="m-0! flex h-full flex-col gap-6 rounded-2xl border border-[#e9e1f0] bg-[#faf9fc] p-6">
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
          <span className="block text-lg leading-7 font-bold text-[#786f78]">{author}</span>
        </span>
      </figcaption>
    </figure>
  );
}
