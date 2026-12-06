-- CreateEnum
CREATE TYPE "EncashmentBasis" AS ENUM ('FIXED', 'GROSS', 'BASIC');

-- AlterTable
ALTER TABLE "employees" ADD COLUMN     "leaveGroupId" TEXT;

-- CreateTable
CREATE TABLE "leave_years" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "isClosed" BOOLEAN NOT NULL DEFAULT false,
    "closedById" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "companyId" TEXT NOT NULL,

    CONSTRAINT "leave_years_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_groups" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "companyId" TEXT NOT NULL,

    CONSTRAINT "leave_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_group_types" (
    "id" TEXT NOT NULL,
    "days" DOUBLE PRECISION NOT NULL,
    "maxCarryForward" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "maxDaysPerApplication" INTEGER,
    "leaveGroupId" TEXT NOT NULL,
    "leaveTypeId" TEXT NOT NULL,

    CONSTRAINT "leave_group_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_process_policies" (
    "id" TEXT NOT NULL,
    "allowHalfDay" BOOLEAN NOT NULL DEFAULT true,
    "allowMultipleApplications" BOOLEAN NOT NULL DEFAULT false,
    "allowNegativeBalance" BOOLEAN NOT NULL DEFAULT false,
    "maxDaysPerApplication" INTEGER NOT NULL DEFAULT 90,
    "maxBackdatedDays" INTEGER,
    "minNoticeDays" INTEGER NOT NULL DEFAULT 0,
    "autoApproveAdminApplications" BOOLEAN NOT NULL DEFAULT false,
    "allowMultipleVisitsSameDate" BOOLEAN NOT NULL DEFAULT false,
    "maxVisitDays" INTEGER NOT NULL DEFAULT 31,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "companyId" TEXT NOT NULL,

    CONSTRAINT "leave_process_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_encashment_policies" (
    "id" TEXT NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT false,
    "leaveTypeIds" TEXT[],
    "basis" "EncashmentBasis" NOT NULL DEFAULT 'FIXED',
    "fixedAmountPerDay" DECIMAL(12,2),
    "perDayDivisor" INTEGER NOT NULL DEFAULT 30,
    "maxDaysPerYear" DOUBLE PRECISION,
    "minBalanceToKeep" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "companyId" TEXT NOT NULL,

    CONSTRAINT "leave_encashment_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_encashments" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "days" DOUBLE PRECISION NOT NULL,
    "amount" DECIMAL(12,2),
    "salaryMonth" TEXT,
    "remarks" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "companyId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "leaveTypeId" TEXT NOT NULL,

    CONSTRAINT "leave_encashments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "leave_years_companyId_startDate_endDate_idx" ON "leave_years"("companyId", "startDate", "endDate");

-- CreateIndex
CREATE UNIQUE INDEX "leave_years_companyId_startDate_key" ON "leave_years"("companyId", "startDate");

-- CreateIndex
CREATE INDEX "leave_groups_companyId_isDeleted_idx" ON "leave_groups"("companyId", "isDeleted");

-- CreateIndex
CREATE UNIQUE INDEX "leave_group_types_leaveGroupId_leaveTypeId_key" ON "leave_group_types"("leaveGroupId", "leaveTypeId");

-- CreateIndex
CREATE UNIQUE INDEX "leave_process_policies_companyId_key" ON "leave_process_policies"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "leave_encashment_policies_companyId_key" ON "leave_encashment_policies"("companyId");

-- CreateIndex
CREATE INDEX "leave_encashments_companyId_year_idx" ON "leave_encashments"("companyId", "year");

-- CreateIndex
CREATE INDEX "leave_encashments_employeeId_leaveTypeId_year_idx" ON "leave_encashments"("employeeId", "leaveTypeId", "year");

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_leaveGroupId_fkey" FOREIGN KEY ("leaveGroupId") REFERENCES "leave_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_years" ADD CONSTRAINT "leave_years_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_groups" ADD CONSTRAINT "leave_groups_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_group_types" ADD CONSTRAINT "leave_group_types_leaveGroupId_fkey" FOREIGN KEY ("leaveGroupId") REFERENCES "leave_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_group_types" ADD CONSTRAINT "leave_group_types_leaveTypeId_fkey" FOREIGN KEY ("leaveTypeId") REFERENCES "leave_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_process_policies" ADD CONSTRAINT "leave_process_policies_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_encashment_policies" ADD CONSTRAINT "leave_encashment_policies_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_encashments" ADD CONSTRAINT "leave_encashments_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_encashments" ADD CONSTRAINT "leave_encashments_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_encashments" ADD CONSTRAINT "leave_encashments_leaveTypeId_fkey" FOREIGN KEY ("leaveTypeId") REFERENCES "leave_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
