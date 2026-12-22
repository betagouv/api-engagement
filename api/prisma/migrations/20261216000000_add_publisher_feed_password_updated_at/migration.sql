ALTER TABLE "publisher" ADD COLUMN "feed_password_updated_at" TIMESTAMP(3);
UPDATE "publisher" SET "feed_password_updated_at" = "updated_at" WHERE "feed_password" IS NOT NULL;
