import { errors } from "@strapi/utils";

// /blog/categorie/<slug> serait masqué par un article qui porterait ce slug.
const RESERVED_ARTICLE_SLUGS = ["categorie"];

const assertSlugFree = ({ params }: { params: { data?: { slug?: string } } }) => {
  const slug = params.data?.slug;
  if (slug && RESERVED_ARTICLE_SLUGS.includes(slug)) {
    throw new errors.ApplicationError(`« ${slug} » est réservé par le site : choisir un autre slug.`);
  }
};

export default { beforeCreate: assertSlugFree, beforeUpdate: assertSlugFree };
