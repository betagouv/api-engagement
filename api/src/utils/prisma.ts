// Erreur Prisma P2002 : violation d'une contrainte d'unicité.
export const isUniqueViolation = (error: unknown) => typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";

// Erreur Prisma P2025 : un enregistrement requis par l'écriture n'a pas été trouvé.
export const isRecordNotFound = (error: unknown) => typeof error === "object" && error !== null && (error as { code?: string }).code === "P2025";
