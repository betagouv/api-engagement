-- CreateEnum
CREATE TYPE "WarningResolutionSource" AS ENUM ('manual', 'automatic');

-- AlterTable
ALTER TABLE "warning" ADD COLUMN     "resolution_source" "WarningResolutionSource";
