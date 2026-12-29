import { ensureJwtSecretIsConfigured } from "@/config";
import { Prisma } from "@/db/core";
import { prisma } from "@/db/postgres";
import { decryptFeedPassword, encryptFeedPassword, FEED_PASSWORD_ENCRYPTION_PREFIX } from "@/utils/feed-password-encryption";

const run = async () => {
  const [option, ...extraArgs] = process.argv.slice(2);
  if (extraArgs.length || (option !== undefined && option !== "--dry-run")) {
    console.error("Usage: npx ts-node scripts/encrypt-feed-passwords.ts [--dry-run]");
    process.exitCode = 1;
    return;
  }
  const dryRun = option === "--dry-run";
  if (!process.env.DATABASE_URL_CORE || !process.env.SECRET) {
    console.error("DATABASE_URL_CORE and SECRET must be set");
    process.exitCode = 1;
    return;
  }
  ensureJwtSecretIsConfigured();

  const { pending, alreadyEncrypted } = await prisma.$transaction(
    async (tx) => {
      const publishers = await tx.publisher.findMany({
        where: { feedPassword: { not: null } },
        select: { id: true, feedPassword: true, updatedAt: true },
      });

      let pending = 0;
      let alreadyEncrypted = 0;
      for (const { id, feedPassword, updatedAt } of publishers) {
        if (feedPassword === null) {
          continue;
        }
        if (feedPassword.startsWith(FEED_PASSWORD_ENCRYPTION_PREFIX)) {
          // Un préfixe reconnu mais une valeur illisible doit interrompre la migration.
          decryptFeedPassword(feedPassword);
          alreadyEncrypted++;
          continue;
        }

        pending++;
        if (!dryRun) {
          await tx.publisher.update({
            where: { id },
            data: { feedPassword: feedPassword === "" ? null : encryptFeedPassword(feedPassword), updatedAt },
            select: { id: true },
          });
        }
      }

      return { pending, alreadyEncrypted };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 60_000 }
  );

  console.log(`[EncryptFeedPasswords] ${pending} ${dryRun ? "to migrate" : "migrated"}, ${alreadyEncrypted} already encrypted`);
};

run()
  .finally(() => prisma.$disconnect())
  .catch(() => {
    console.error("[EncryptFeedPasswords] Migration failed. Verify the database connection, SECRET and any already encrypted values before retrying.");
    process.exitCode = 1;
  });
