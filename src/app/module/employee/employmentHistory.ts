import z from "zod";
import { Prisma } from "../../../generated/prisma/client";
import { JobStatus } from "../../../generated/prisma/enums";
import AppError from "../../errorHelpers/AppError";
import type { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { zDateString } from "../../shared/zodHelpers";
import { dateTimeUtils } from "../../utils/dateTime";
import { tenantUtils } from "../../utils/tenant";

const optionalLink = z.uuid().nullable().optional();
const changesSchema = z.strictObject({
    jobStatus: z.enum(JobStatus).optional(),
    branchId: optionalLink,
    departmentId: optionalLink,
    designationId: optionalLink,
});
export const scheduleSchema = z.object({
    effectiveDate: zDateString("Effective date"),
    changes: changesSchema.refine(value => Object.keys(value).length > 0, "Choose a status or transfer destination"),
    reason: z.string().trim().max(500).optional(),
});
type Changes = z.infer<typeof changesSchema>;
type Tx = Prisma.TransactionClient;
const tracked = ["jobStatus", "branchId", "departmentId", "designationId"] as const;
const placement = { branch: { select: { name: true } }, department: { select: { name: true } }, designation: { select: { name: true } }, company: { select: { timeZone: true } } } as const;

export async function lockEmployee(tx: Tx, id: string) {
    await tx.$queryRaw`SELECT id FROM employees WHERE id = ${id} FOR UPDATE`;
}

async function describe(tx: Tx, companyId: string, changes: Changes) {
    const labels: Record<string, string | null> = {};
    if (changes.jobStatus) labels.jobStatus = changes.jobStatus;
    for (const key of ["branchId", "departmentId", "designationId"] as const) {
        const id = changes[key];
        if (id === undefined) continue;
        if (id === null) { labels[key] = null; continue; }
        const args = { where: { id, companyId, isDeleted: false }, select: { name: true } };
        const target = key === "branchId" ? await tx.branch.findFirst(args) :
            key === "departmentId" ? await tx.department.findFirst(args) : await tx.designation.findFirst(args);
        if (!target) throw new AppError(400, "The selected transfer destination is unavailable");
        labels[key] = target.name;
    }
    return labels;
}

type EmployeePlacement = Prisma.EmployeeGetPayload<{ include: typeof placement }>;
function previousLabels(row: EmployeePlacement, changes: Changes) {
    const labels: Record<string, string | null> = {};
    if (changes.jobStatus !== undefined) labels.jobStatus = row.jobStatus;
    if (changes.branchId !== undefined) labels.branchId = row.branch?.name ?? null;
    if (changes.departmentId !== undefined) labels.departmentId = row.department?.name ?? null;
    if (changes.designationId !== undefined) labels.designationId = row.designation?.name ?? null;
    return labels;
}

// Caller holds the employee row lock. Each effective date is applied in order, even after downtime.
async function applyDue(tx: Tx, employeeId: string) {
    let employee = await tx.employee.findFirstOrThrow({ where: { id: employeeId, isDeleted: false }, include: placement });
    const today = dateTimeUtils.toDbDate(dateTimeUtils.todayIn(employee.company.timeZone));
    const due = await tx.employeeEmploymentChange.findMany({
        where: { employeeId, state: "PENDING", effectiveDate: { lte: today } },
        orderBy: [{ effectiveDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    });
    for (const event of due) {
        const changes = changesSchema.parse(event.changes);
        let labels;
        try { labels = await describe(tx, employee.companyId, changes); }
        catch (error) {
            if (!(error instanceof AppError)) throw error;
            await tx.employeeEmploymentChange.update({ where: { id: event.id }, data: { state: "FAILED", failure: error.message } });
            continue;
        }
        const previous = previousLabels(employee, changes);
        employee = await tx.employee.update({ where: { id: employeeId }, data: changes, include: placement });
        await tx.employeeEmploymentChange.update({
            where: { id: event.id }, data: {
                previousLabels: previous, targetLabels: labels, appliedAt: new Date(), state: "APPLIED",
            }
        });
    }
    return employee;
}

export async function scheduleChange(employeeId: string, input: z.infer<typeof scheduleSchema>, user: IRequestUser) {
    return prisma.$transaction(async tx => {
        await tx.employee.findFirstOrThrow({ where: { id: employeeId, ...tenantUtils.companyScope(user), isDeleted: false }, select: { id: true } });
        await lockEmployee(tx, employeeId);
        const employee = await applyDue(tx, employeeId);
        if (input.effectiveDate < dateTimeUtils.todayIn(employee.company.timeZone)) {
            throw new AppError(400, "Choose today or a future effective date");
        }
        if (input.effectiveDate < dateTimeUtils.fromDbDate(employee.joinDate)) throw new AppError(400, "Change precedes the join date");
        const labels = await describe(tx, employee.companyId, input.changes);
        const event = await tx.employeeEmploymentChange.create({
            data: {
                employeeId, effectiveDate: dateTimeUtils.toDbDate(input.effectiveDate), changes: input.changes,
                targetLabels: labels, reason: input.reason, createdById: user.userId,
            }
        });
        await applyDue(tx, employeeId);
        return tx.employeeEmploymentChange.findUniqueOrThrow({ where: { id: event.id } });
    });
}

// Keep the existing profile PATCH usable and audit immediate changes through the same history.
export async function recordProfileChange(tx: Tx, employeeId: string, input: Changes, actor: string) {
    if (!tracked.some(key => input[key] !== undefined)) return;
    await lockEmployee(tx, employeeId);
    const row = await applyDue(tx, employeeId);
    const changes: Changes = Object.fromEntries(tracked.filter(key => input[key] !== undefined && row[key] !== input[key]).map(key => [key, input[key]]));
    if (!Object.keys(changes).length) return;
    await tx.employeeEmploymentChange.create({
        data: {
            employeeId, changes, createdById: actor, state: "APPLIED", appliedAt: new Date(),
            effectiveDate: dateTimeUtils.toDbDate(dateTimeUtils.todayIn(row.company.timeZone)),
            previousLabels: previousLabels(row, changes), targetLabels: await describe(tx, row.companyId, changes),
        }
    });
}

export async function processEmploymentChanges() {
    const due = await prisma.$queryRaw<{ id: string }[]>`
      SELECT DISTINCT e.id FROM employee_employment_changes h JOIN employees e ON e.id = h."employeeId"
      JOIN companies c ON c.id = e."companyId"
      WHERE h.state = 'PENDING' AND NOT e."isDeleted" AND h."effectiveDate" <= (CURRENT_TIMESTAMP AT TIME ZONE c."timeZone")::date
      ORDER BY e.id`;
    for (const { id } of due) {
        await prisma.$transaction(async tx => {
            await lockEmployee(tx, id);
            if (await tx.employee.count({ where: { id, isDeleted: false } })) await applyDue(tx, id);
        });
    }
}

export function startEmploymentClock() {
    let running = false;
    const tick = async () => {
        if (running) return;
        running = true;
        try { await processEmploymentChanges(); }
        catch (error) { console.error("Employment change processing failed", error); }
        finally { running = false; }
    };
    void tick();
    setInterval(() => void tick(), 60_000).unref();
}
