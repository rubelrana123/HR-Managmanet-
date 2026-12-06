/**
 * Leave years (spec LV-5). A leave year is a date range (e.g. Jul 2026 – Jun 2027); balances of that
 * year are keyed by the year it ends in (2027). Closing a year locks it and carries unused paid leave into
 * the next one, up to each leave group's carry-forward limit.
 */
import status from "http-status";
import { RequestStatus } from "../../../generated/prisma/enums";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { dateTimeUtils } from "../../utils/dateTime";
import { tenantUtils } from "../../utils/tenant";
import { leaveCalendar, leaveYearKey } from "../leave/leave.calendar";
import { ICreateLeaveYearPayload, IUpdateLeaveYearPayload } from "./leaveYear.validation";

const PENDING = RequestStatus.PENDING;

const findLeaveYear = async (id: string, user: IRequestUser) => {
    const row = await prisma.leaveYear.findFirst({ where: { id, ...tenantUtils.companyScope(user) } });
    if (!row) throw new AppError(status.NOT_FOUND, "Leave year not found");
    return row;
}

/** Leave years of a company may not overlap, and only one may end in a given calendar year (the balance key). */
const assertNoOverlap = async (companyId: string, startDate: string, endDate: string, excludeId?: string) => {
    const [overlap, sameKey] = await Promise.all([
        prisma.leaveYear.findFirst({
            where: {
                companyId,
                startDate: { lte: dateTimeUtils.toDbDate(endDate) },
                endDate: { gte: dateTimeUtils.toDbDate(startDate) },
                ...(excludeId && { id: { not: excludeId } }),
            },
        }),
        prisma.leaveYear.findFirst({
            where: {
                companyId,
                endDate: { gte: dateTimeUtils.toDbDate(`${endDate.slice(0, 4)}-01-01`), lte: dateTimeUtils.toDbDate(`${endDate.slice(0, 4)}-12-31`) },
                ...(excludeId && { id: { not: excludeId } }),
            },
        }),
    ]);

    if (overlap) throw new AppError(status.CONFLICT, `Overlaps the leave year "${overlap.name}"`);
    if (sameKey) throw new AppError(status.CONFLICT, `"${sameKey.name}" already ends in ${endDate.slice(0, 4)}; balances are keyed by that year`);
    if (dateTimeUtils.diffInDays(startDate, endDate) + 1 > 400) {
        throw new AppError(status.BAD_REQUEST, "A leave year can be at most about one year long");
    }
}

const withKey = <T extends { startDate: Date; endDate: Date }>(row: T) => ({ ...row, key: leaveYearKey(row.endDate) })

const createLeaveYear = async (payload: ICreateLeaveYearPayload, user: IRequestUser) => {
    const companyId = tenantUtils.resolveCompanyId(user, payload.companyId);
    await assertNoOverlap(companyId, payload.startDate, payload.endDate);

    return withKey(await prisma.leaveYear.create({
        data: {
            companyId,
            name: payload.name,
            startDate: dateTimeUtils.toDbDate(payload.startDate),
            endDate: dateTimeUtils.toDbDate(payload.endDate),
        },
    }));
}

/** All leave years, newest first, plus which one is running today. */
const getLeaveYears = async (user: IRequestUser, companyId?: string) => {
    const rows = await prisma.leaveYear.findMany({
        where: tenantUtils.companyScope(user, companyId),
        orderBy: { startDate: "desc" },
    })

    const resolvedCompanyId = user.companyId ?? companyId;
    const current = resolvedCompanyId ? await leaveCalendar.currentLeaveYear(resolvedCompanyId) : null;

    return { current, data: rows.map(withKey) };
}

const updateLeaveYear = async (id: string, payload: IUpdateLeaveYearPayload, user: IRequestUser) => {
    const row = await findLeaveYear(id, user);
    if (row.isClosed) throw new AppError(status.BAD_REQUEST, "A closed leave year cannot be changed");

    const startDate = payload.startDate ?? dateTimeUtils.fromDbDate(row.startDate);
    const endDate = payload.endDate ?? dateTimeUtils.fromDbDate(row.endDate);
    if (endDate <= startDate) throw new AppError(status.BAD_REQUEST, "End date must be after start date");
    await assertNoOverlap(row.companyId, startDate, endDate, id);

    return withKey(await prisma.leaveYear.update({
        where: { id },
        data: {
            ...(payload.name && { name: payload.name }),
            startDate: dateTimeUtils.toDbDate(startDate),
            endDate: dateTimeUtils.toDbDate(endDate),
        },
    }));
}

const deleteLeaveYear = async (id: string, user: IRequestUser) => {
    const row = await findLeaveYear(id, user);
    if (row.isClosed) throw new AppError(status.BAD_REQUEST, "A closed leave year cannot be deleted");

    await prisma.leaveYear.delete({ where: { id } });
    return { message: "Leave year deleted" };
}

/** What closing would do: pending applications that block it and the next year. */
const getClosePreview = async (id: string, user: IRequestUser) => {
    const row = await findLeaveYear(id, user);
    const range = { fromDate: { lte: row.endDate }, toDate: { gte: row.startDate } };

    const [pendingLeaves, pendingVisits, next] = await Promise.all([
        prisma.leaveApplication.count({ where: { companyId: row.companyId, status: PENDING, ...range } }),
        prisma.visitApplication.count({ where: { companyId: row.companyId, status: PENDING, ...range } }),
        prisma.leaveYear.findFirst({ where: { companyId: row.companyId, startDate: { gt: row.endDate } }, orderBy: { startDate: "asc" } }),
    ]);

    return { leaveYear: withKey(row), pendingLeaves, pendingVisits, nextLeaveYear: next ? withKey(next) : null };
}

/**
 * Close a leave year: no pending leave / visit may remain in it. Unused paid leave is carried into the
 * next leave year (created with the same length if it doesn't exist), capped by the employee's leave
 * group "max carry forward" (no group → nothing is carried). After closing, the year's applications,
 * balances and encashments can't change.
 */
const closeLeaveYear = async (id: string, user: IRequestUser) => {
    const preview = await getClosePreview(id, user);
    const row = preview.leaveYear;

    if (row.isClosed) throw new AppError(status.BAD_REQUEST, "This leave year is already closed");
    if (preview.pendingLeaves || preview.pendingVisits) {
        throw new AppError(
            status.CONFLICT,
            `Approve or reject the pending applications first (${preview.pendingLeaves} leave, ${preview.pendingVisits} visit)`,
        );
    }

    // next leave year: the configured one, or a new one of the same length starting the day after
    let next = preview.nextLeaveYear;
    if (!next) {
        const from = dateTimeUtils.addDays(dateTimeUtils.fromDbDate(row.endDate), 1);
        const length = dateTimeUtils.diffInDays(dateTimeUtils.fromDbDate(row.startDate), dateTimeUtils.fromDbDate(row.endDate));
        const to = dateTimeUtils.addDays(from, length);
        const name = from.slice(0, 4) === to.slice(0, 4) ? from.slice(0, 4) : `${from.slice(0, 4)}-${to.slice(2, 4)}`;
        await assertNoOverlap(row.companyId, from, to);
        next = withKey(await prisma.leaveYear.create({
            data: { companyId: row.companyId, name, startDate: dateTimeUtils.toDbDate(from), endDate: dateTimeUtils.toDbDate(to) },
        }));
    }

    // carry-forward per employee in a leave group, per paid type with a carry-forward limit
    const employees = await prisma.employee.findMany({
        where: { companyId: row.companyId, isDeleted: false, leaveGroupId: { not: null } },
        select: { id: true, leaveGroupId: true },
    })
    const groupTypes = await prisma.leaveGroupType.findMany({
        where: { leaveGroup: { companyId: row.companyId }, maxCarryForward: { gt: 0 } },
    })
    const limitBy = new Map(groupTypes.map((g) => [`${g.leaveGroupId}|${g.leaveTypeId}`, g.maxCarryForward]));

    const balances = await leaveCalendar.computeBalancesBulk(row.companyId, employees, {
        key: row.key,
        name: row.name,
        from: dateTimeUtils.fromDbDate(row.startDate),
        to: dateTimeUtils.fromDbDate(row.endDate),
        isClosed: false,
        id: row.id,
    });

    const carries: { employeeId: string; leaveTypeId: string; days: number }[] = [];
    for (const e of employees) {
        for (const b of balances.get(e.id) ?? []) {
            const limit = limitBy.get(`${e.leaveGroupId}|${b.leaveType.id}`);
            if (!limit || b.remaining === null || b.remaining <= 0) continue;
            carries.push({ employeeId: e.id, leaveTypeId: b.leaveType.id, days: Math.min(b.remaining, limit) });
        }
    }

    const nextKey = next.key;
    await prisma.$transaction([
        ...carries.map((c) =>
            prisma.leaveBalance.upsert({
                where: { employeeId_leaveTypeId_year: { employeeId: c.employeeId, leaveTypeId: c.leaveTypeId, year: nextKey } },
                create: { companyId: row.companyId, employeeId: c.employeeId, leaveTypeId: c.leaveTypeId, year: nextKey, carried: c.days, remarks: `Carried forward from ${row.name}` },
                update: { carried: c.days },
            })),
        prisma.leaveYear.update({ where: { id }, data: { isClosed: true, closedById: user.userId, closedAt: new Date() } }),
    ]);

    return {
        leaveYear: withKey(await prisma.leaveYear.findUniqueOrThrow({ where: { id } })),
        nextLeaveYear: next,
        carriedBalances: carries.length,
        carriedDays: carries.reduce((s, c) => s + c.days, 0),
    };
}

export const LeaveYearService = {
    createLeaveYear,
    getLeaveYears,
    updateLeaveYear,
    deleteLeaveYear,
    getClosePreview,
    closeLeaveYear,
}
