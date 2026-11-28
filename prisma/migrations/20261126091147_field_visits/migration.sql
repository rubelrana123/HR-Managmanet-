-- CreateEnum
CREATE TYPE "VisitStatus" AS ENUM ('ONGOING', 'COMPLETED');

-- CreateTable
CREATE TABLE "field_visits" (
    "id" TEXT NOT NULL,
    "visitDate" DATE NOT NULL,
    "status" "VisitStatus" NOT NULL DEFAULT 'ONGOING',
    "clientName" TEXT NOT NULL,
    "purpose" TEXT,
    "notes" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "startLatitude" DOUBLE PRECISION NOT NULL,
    "startLongitude" DOUBLE PRECISION NOT NULL,
    "startAddress" TEXT,
    "startDistanceMeters" DOUBLE PRECISION,
    "endedAt" TIMESTAMP(3),
    "endLatitude" DOUBLE PRECISION,
    "endLongitude" DOUBLE PRECISION,
    "endAddress" TEXT,
    "endedByCheckout" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "companyId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,

    CONSTRAINT "field_visits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "field_visits_employeeId_startedAt_idx" ON "field_visits"("employeeId", "startedAt");

-- CreateIndex
CREATE INDEX "field_visits_companyId_visitDate_idx" ON "field_visits"("companyId", "visitDate");

-- CreateIndex
CREATE INDEX "field_visits_employeeId_status_idx" ON "field_visits"("employeeId", "status");

-- AddForeignKey
ALTER TABLE "field_visits" ADD CONSTRAINT "field_visits_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "field_visits" ADD CONSTRAINT "field_visits_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
