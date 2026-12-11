import { Prisma, Warning } from "@/db/core";
import { prisma } from "@/db/postgres";

export const warningRepository = {
  async findMany(params: Prisma.WarningFindManyArgs = {}): Promise<Warning[]> {
    return prisma.warning.findMany(params);
  },

  async findFirst(params: Prisma.WarningFindFirstArgs): Promise<Warning | null> {
    return prisma.warning.findFirst(params);
  },

  async findUnique(params: Prisma.WarningFindUniqueArgs): Promise<Warning | null> {
    return prisma.warning.findUnique(params);
  },

  async count(params: Prisma.WarningCountArgs = {}): Promise<number> {
    return prisma.warning.count(params);
  },

  async create(params: Prisma.WarningCreateArgs): Promise<Warning> {
    return prisma.warning.create(params);
  },

  async update(params: Prisma.WarningUpdateArgs): Promise<Warning> {
    return prisma.warning.update(params);
  },

  async updateMany(params: Prisma.WarningUpdateManyArgs): Promise<Prisma.BatchPayload> {
    return prisma.warning.updateMany(params);
  },

  async resolveAutomatically(
    key: { id: string; publisherId: string; type: string; itemId: string | null },
    lastOccurrenceAt: Date,
    resolvedAt: Date,
    body: string
  ): Promise<boolean> {
    return prisma.$transaction(async (tx) => {
      const where = { ...key, status: { not: "RESOLVED" } } satisfies Prisma.WarningWhereUniqueInput;
      const warning = await tx.warning.findUnique({
        where,
        select: { occurrences: true, receptions: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } } },
      });
      if (warning?.receptions[0]?.createdAt.getTime() !== lastOccurrenceAt.getTime()) {
        return false;
      }
      // Une réception concurrente incrémente le compteur dans la même écriture.
      const { count } = await tx.warning.updateMany({
        where: { ...where, occurrences: warning.occurrences },
        data: { status: "RESOLVED", resolvedAt, ignoredAt: null, resolutionSource: "automatic" },
      });
      if (count === 0) {
        return false;
      }
      await tx.warningComment.create({ data: { warningId: key.id, body } });
      return true;
    });
  },

  async delete(params: Prisma.WarningDeleteArgs): Promise<Warning> {
    return prisma.warning.delete(params);
  },

  async deleteMany(params: Prisma.WarningDeleteManyArgs): Promise<Prisma.BatchPayload> {
    return prisma.warning.deleteMany(params);
  },
};
