-- CreateEnum
CREATE TYPE "EmploymentChangeState" AS ENUM ('PENDING', 'APPLIED', 'CANCELLED', 'FAILED');

-- CreateTable
CREATE TABLE "employee_family_members" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "relationship" TEXT NOT NULL,
    "phone" TEXT,
    "birthDate" DATE,
    "occupation" TEXT,
    "nomineePercent" DOUBLE PRECISION,

    CONSTRAINT "employee_family_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_education" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "qualification" TEXT NOT NULL,
    "institution" TEXT NOT NULL,
    "graduationYear" INTEGER,
    "studyGroup" TEXT,
    "result" TEXT,

    CONSTRAINT "employee_education_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_employment_changes" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "changes" JSONB NOT NULL,
    "targetLabels" JSONB NOT NULL,
    "previousLabels" JSONB,
    "state" "EmploymentChangeState" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT,
    "failure" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "appliedAt" TIMESTAMP(3),

    CONSTRAINT "employee_employment_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "employee_family_members_employeeId_idx" ON "employee_family_members"("employeeId");

-- CreateIndex
CREATE INDEX "employee_education_employeeId_idx" ON "employee_education"("employeeId");

-- CreateIndex
CREATE INDEX "employee_employment_changes_employeeId_effectiveDate_idx" ON "employee_employment_changes"("employeeId", "effectiveDate");

-- CreateIndex
CREATE INDEX "employee_employment_changes_state_effectiveDate_idx" ON "employee_employment_changes"("state", "effectiveDate");

-- AddForeignKey
ALTER TABLE "employee_family_members" ADD CONSTRAINT "employee_family_members_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_education" ADD CONSTRAINT "employee_education_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_employment_changes" ADD CONSTRAINT "employee_employment_changes_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
