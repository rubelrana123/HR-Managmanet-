-- CreateTable
CREATE TABLE "visit_applications" (
    "id" TEXT NOT NULL,
    "serialNo" INTEGER NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,
    "dayCount" INTEGER NOT NULL,
    "clientName" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
    "actionById" TEXT,
    "actionAt" TIMESTAMP(3),
    "actionRemarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "companyId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,

    CONSTRAINT "visit_applications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "visit_applications_employeeId_fromDate_idx" ON "visit_applications"("employeeId", "fromDate");

-- CreateIndex
CREATE INDEX "visit_applications_companyId_status_idx" ON "visit_applications"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "visit_applications_companyId_serialNo_key" ON "visit_applications"("companyId", "serialNo");

-- AddForeignKey
ALTER TABLE "visit_applications" ADD CONSTRAINT "visit_applications_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visit_applications" ADD CONSTRAINT "visit_applications_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
