import z from "zod";
import type { IRequestUser } from "../interfaces/requestUser.interface";

export const permissions = [
    "attendance.approve",
    "attendance.configuration.write",
    "attendance.deletions.read",
    "attendance.policyReport",
    "attendance.read",
    "attendance.reconciliation.approve",
    "attendance.reports",
    "attendance.settings.delete",
    "attendance.settings.read",
    "attendance.settings.write",
    "attendance.write",
    "company.read",
    "employees.create",
    "employees.read",
    "employees.resetPassword",
    "employees.write",
    "leave.adjustmentReport",
    "leave.applyFor",
    "leave.approve",
    "leave.balances.read",
    "leave.balances.write",
    "leave.encashment.read",
    "leave.encashment.write",
    "leave.read",
    "leave.reports",
    "leave.settings.inactive",
    "leave.settings.read",
    "leave.settings.write",
    "organization.write",
    "tracking.read",
    "tracking.write",
    "visits.applyFor",
    "visits.approve",
    "visits.read",
    "visits.reports",
] as const;
export type Permission = (typeof permissions)[number];
const supervisorReads: ReadonlySet<Permission> = new Set(["attendance.read","visits.read","tracking.read","leave.read","attendance.reports","leave.reports","visits.reports"]);
const teamPermissions: ReadonlySet<Permission> = new Set(["attendance.read","attendance.approve","attendance.reconciliation.approve","visits.read","visits.approve","tracking.read","leave.read","leave.approve","attendance.reports","leave.reports","visits.reports"]);
export const grantSchema = z.object({ permission: z.enum(permissions), scope: z.enum(["COMPANY", "DIRECT_REPORTS"]) })
    .refine(grant => grant.scope === "COMPANY" || teamPermissions.has(grant.permission), "This permission requires company scope");
export type Grant = z.infer<typeof grantSchema>;
export function readGrants(value: unknown): Grant[] {
    const result = z.array(grantSchema).safeParse(value);
    return result.success ? result.data : [];
}
export const permissionCatalog = permissions.map(permission => ({ permission, directReports: teamPermissions.has(permission) }));
export function permissionScope(user: IRequestUser, permission: Permission): Grant["scope"] | undefined {
    if (user.role !== "EMPLOYEE") return "COMPANY";
    const grant = user.grants?.find(item => item.permission === permission);
    if (grant) return grant.scope;
    if (user.isSupervisor && supervisorReads.has(permission)) return "DIRECT_REPORTS";
}
export function effectiveGrants(user: IRequestUser): Grant[] {
    return permissions.flatMap(permission => {
        const scope = permissionScope(user, permission);
        return scope ? [{ permission, scope }] : [];
    });
}
