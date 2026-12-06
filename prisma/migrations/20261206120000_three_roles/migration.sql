BEGIN;
ALTER TABLE "user" ADD COLUMN "permissionGrants" JSONB NOT NULL DEFAULT '[]', ADD COLUMN "accessVersion" INTEGER NOT NULL DEFAULT 0;
CREATE TABLE "user_access_audit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "targetUserId" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "previous" JSONB NOT NULL,
    "current" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "user_access_audit_targetUserId_createdAt_idx" ON "user_access_audit"("targetUserId", "createdAt");
UPDATE "user" SET "permissionGrants" = '[{"permission":"attendance.approve","scope":"COMPANY"},{"permission":"attendance.deletions.read","scope":"COMPANY"},{"permission":"attendance.policyReport","scope":"COMPANY"},{"permission":"attendance.read","scope":"COMPANY"},{"permission":"attendance.reconciliation.approve","scope":"COMPANY"},{"permission":"attendance.reports","scope":"COMPANY"},{"permission":"attendance.settings.read","scope":"COMPANY"},{"permission":"attendance.settings.write","scope":"COMPANY"},{"permission":"attendance.write","scope":"COMPANY"},{"permission":"company.read","scope":"COMPANY"},{"permission":"employees.create","scope":"COMPANY"},{"permission":"employees.read","scope":"COMPANY"},{"permission":"employees.resetPassword","scope":"COMPANY"},{"permission":"employees.write","scope":"COMPANY"},{"permission":"leave.adjustmentReport","scope":"COMPANY"},{"permission":"leave.applyFor","scope":"COMPANY"},{"permission":"leave.approve","scope":"COMPANY"},{"permission":"leave.balances.read","scope":"COMPANY"},{"permission":"leave.balances.write","scope":"COMPANY"},{"permission":"leave.encashment.read","scope":"COMPANY"},{"permission":"leave.encashment.write","scope":"COMPANY"},{"permission":"leave.read","scope":"COMPANY"},{"permission":"leave.reports","scope":"COMPANY"},{"permission":"leave.settings.inactive","scope":"COMPANY"},{"permission":"leave.settings.read","scope":"COMPANY"},{"permission":"leave.settings.write","scope":"COMPANY"},{"permission":"organization.write","scope":"COMPANY"},{"permission":"tracking.read","scope":"COMPANY"},{"permission":"tracking.write","scope":"COMPANY"},{"permission":"visits.applyFor","scope":"COMPANY"},{"permission":"visits.approve","scope":"COMPANY"},{"permission":"visits.read","scope":"COMPANY"},{"permission":"visits.reports","scope":"COMPANY"}]'::jsonb WHERE "role" = 'HR_MANAGER';
UPDATE "user" u SET "permissionGrants" = '[{"permission":"attendance.approve","scope":"DIRECT_REPORTS"},{"permission":"attendance.reconciliation.approve","scope":"DIRECT_REPORTS"},{"permission":"visits.approve","scope":"DIRECT_REPORTS"},{"permission":"leave.approve","scope":"DIRECT_REPORTS"}]'::jsonb
WHERE u."role" = 'EMPLOYEE' AND EXISTS (
    SELECT 1 FROM employees supervisor JOIN employees report ON report."supervisorId" = supervisor.id AND report."companyId" = supervisor."companyId"
    WHERE supervisor."userId" = u.id AND NOT supervisor."isDeleted" AND NOT report."isDeleted"
);
DELETE FROM "session" WHERE "userId" IN (SELECT id FROM "user" WHERE "role" = 'HR_MANAGER');
ALTER TABLE "user" ALTER COLUMN "role" DROP DEFAULT;
ALTER TYPE "Role" RENAME TO "Role_legacy";
CREATE TYPE "Role" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'EMPLOYEE');
ALTER TABLE "user" ALTER COLUMN "role" TYPE "Role" USING (CASE WHEN "role"::text = 'HR_MANAGER' THEN 'EMPLOYEE' ELSE "role"::text END)::"Role";
ALTER TABLE "user" ALTER COLUMN "role" SET DEFAULT 'EMPLOYEE';
DROP TYPE "Role_legacy";
COMMIT;
