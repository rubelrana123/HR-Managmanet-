-- AlterTable
ALTER TABLE "branches" ALTER COLUMN "timeZone" DROP NOT NULL,
ALTER COLUMN "timeZone" DROP DEFAULT;

-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "timeZone" TEXT NOT NULL DEFAULT 'Asia/Dhaka';

-- Branches that only had the old default now follow the company time zone (same zone, so no change in practice)
UPDATE "branches" SET "timeZone" = NULL WHERE "timeZone" = 'Asia/Dhaka';
