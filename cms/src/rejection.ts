// Refus d'une sauvegarde ou d'une publication, avec un message lisible dans l'admin.
// Pas de `errors.ApplicationError` de `@strapi/utils` : le cœur de Strapi teste `instanceof` avec sa propre copie du paquet,
// distincte de celle de `cms/` (deux versions installées), et la rendrait en « Internal Server Error ». Une erreur qui porte
// `status` est, elle, renvoyée telle quelle (400, message visible dans l'admin).
export const rejection = (message: string): Error => Object.assign(new Error(message), { status: 400, expose: true });
