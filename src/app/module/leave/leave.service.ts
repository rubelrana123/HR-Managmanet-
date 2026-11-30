/**
 * Leave applications (spec LV-1, 5.4).
 *
 * - Day count skips holidays and policy weekends; a half day counts 0.5.
 * - Balance per calendar year: (entitled ?? leaveType.yearlyDays) + carried + adjusted − taken − pending.
 *   Unpaid leave types have no balance limit.
 * - Approving recomputes the employee's daily attendance for the past / current days of the
 *   leave, so the flags become L / LFH / LSH. Future days pick the flag up when they are processed.
 */
import status from "http-status";
import { Prisma } from "../../../generated/prisma/client";
import { DayType, JobStatus, LeaveDayType, RequestStatus } from "../../../generated/prisma/enums";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { dateTimeUtils } from "../../utils/dateTime";
import { employeeAccess } from "../../utils/employeeAccess";
import { paginationUtils } from "../../utils/pagination";
import { tenantUtils } from "../../utils/tenant";
import { IN_SERVICE_STATUSES, attendanceEngine } from "../attendance/attendance.engine";
import {
    IApplyLeavePayload,
    IBalanceQuery,
    IDecideLeavePayload,
    ILeavePreviewQuery,
    ILeaveQuery,
    IMyLeaveQuery,
    IUpsertLeaveBalancePayload,
} from "./leave.interface";

const MAX_LEAVE_SPAN_DAYS = 90;
const ACTIVE_STATUSES = [RequestStatus.PENDING, RequestStatus.APPROVED];

const employeeBrief = {
    id: true,
    employeeCode: true,
    firstName: true,
    lastName: true,
    department: { select: { id: true, name: true } },
    designation: { select: { id: true, name: true } },
} satisfies Prisma.EmployeeSelect;

const leaveTypeBrief = { id: true, name: true, code: true, isUnpaid: true } satisfies Prisma.LeaveTypeSelect;

type LeaveEmployee = {
    id: string;
    companyId: string;
    branchId: string | null;
    departmentId: string | null;
    joinDate: Date;
    separationDate: Date | null;
};

const yearRange = (year: number) => ({
    gte: dateTimeUtils.toDbDate(`${year}-01-01`),
    lte: dateTimeUtils.toDbDate(`${year}-12-31`),
});

/** Calendar year today in the given office time zone. */
const currentYear = (timeZone: string) => Number(dateTimeUtils.todayIn(timeZone).slice(0, 4));

// ───────────── balances ─────────────

/** Balance of every (or the given) leave type of an employee for a calendar year. */
const computeBalances = async (employee: { id: string; companyId: string }, year: number, leaveTypeIds?: string[]) => {
    const [types, balances, sums] = await Promise.all([
        prisma.leaveType.findMany({
            where: { companyId: employee.companyId, isDeleted: false, ...(leaveTypeIds && { id: { in: leaveTypeIds } }) },
            orderBy: { name: "asc" },
        }),
        prisma.leaveBalance.findMany({ where: { employeeId: employee.id, year } }),
        prisma.leaveApplication.groupBy({
            by: ["leaveTypeId", "status"],
            where: { employeeId: employee.id, status: { in: ACTIVE_STATUSES }, fromDate: yearRange(year) },
            _sum: { dayCount: true },
        }),
    ]);

    const balanceByType = new Map(balances.map((b) => [b.leaveTypeId, b]));
    const sumOf = (leaveTypeId: string, s: RequestStatus) =>
        sums.find((x) => x.leaveTypeId === leaveTypeId && x.status === s)?._sum.dayCount ?? 0;

    return types.map((type) => {
        const balance = balanceByType.get(type.id);
        const entitled = balance?.entitled ?? type.yearlyDays;
        const carried = balance?.carried ?? 0;
        const adjusted = balance?.adjusted ?? 0;
        const taken = sumOf(type.id, RequestStatus.APPROVED);
        const pending = sumOf(type.id, RequestStatus.PENDING);
        const total = entitled + carried + adjusted;

        return {
            leaveType: { id: type.id, name: type.name, code: type.code, isUnpaid: type.isUnpaid, isActive: type.isActive, isHalfDayAllowed: type.isHalfDayAllowed },
            year,
            entitled,
            carried,
            adjusted,
            total,
            taken,
            pending,
            // unpaid leave is not limited by a balance
            remaining: type.isUnpaid ? null : total - taken - pending,
        };
    });
}

// ───────────── planning (shared by preview, apply and approve) ─────────────

interface IPlanOptions {
    // re-validating a pending application on approval: skip it in the overlap check
    // and give its own days back to the balance (they are already counted as pending)
    existing?: { id: string; dayCount: number };
    requireActiveType?: boolean; // new applications need an active type
}

/** Validate a leave request and work out its day count, without saving anything. */
const planLeave = async (employee: LeaveEmployee, input: ILeavePreviewQuery, options: IPlanOptions = {}) => {
    const { fromDate, toDate } = input;
    const dayType = input.dayType ?? LeaveDayType.FULL;
    const isHalfDay = dayType !== LeaveDayType.FULL;

    if (isHalfDay && fromDate !== toDate) {
        throw new AppError(status.BAD_REQUEST, "Half-day leave must start and end on the same day");
    }

    if (fromDate.slice(0, 4) !== toDate.slice(0, 4)) {
        throw new AppError(status.BAD_REQUEST, "Leave cannot span two calendar years. Apply for each year separately.");
    }

    if (dateTimeUtils.diffInDays(fromDate, toDate) + 1 > MAX_LEAVE_SPAN_DAYS) {
        throw new AppError(status.BAD_REQUEST, `One application can cover at most ${MAX_LEAVE_SPAN_DAYS} days`);
    }

    if (fromDate < dateTimeUtils.fromDbDate(employee.joinDate)) {
        throw new AppError(status.BAD_REQUEST, "Leave cannot start before the joining date");
    }

    if (employee.separationDate && toDate > dateTimeUtils.fromDbDate(employee.separationDate)) {
        throw new AppError(status.BAD_REQUEST, "Leave cannot end after the separation date");
    }

    const leaveType = await prisma.leaveType.findFirst({
        where: {
            id: input.leaveTypeId,
            companyId: employee.companyId,
            isDeleted: false,
            ...(options.requireActiveType && { isActive: true }),
        },
    })

    if (!leaveType) {
        throw new AppError(status.NOT_FOUND, "Leave type not found");
    }

    if (isHalfDay && !leaveType.isHalfDayAllowed) {
        throw new AppError(status.BAD_REQUEST, `${leaveType.name} cannot be taken as a half day`);
    }

    // working days only: holidays and policy weekends inside the range are free
    const calendar = await attendanceEngine.loadCompanyCalendar(employee.companyId, fromDate, toDate);

    const days = dateTimeUtils.eachDate(fromDate, toDate).map((date) => {
        const holiday = attendanceEngine.pickHoliday(calendar.holidays, employee, date);
        if (holiday) return { date, counted: false, reason: `Holiday: ${holiday.description}` };

        const policy = attendanceEngine.pickPolicy(calendar.mappings, employee, date);
        const day = policy?.days.find((d) => d.weekday === dateTimeUtils.weekdayOf(date));
        if (day?.dayType === DayType.WEEKEND) return { date, counted: false, reason: "Weekend" };

        return { date, counted: true, reason: null };
    });

    const workingDays = days.filter((d) => d.counted).length;
    const dayCount = isHalfDay ? workingDays * 0.5 : workingDays;

    if (dayCount === 0) {
        throw new AppError(status.BAD_REQUEST, "The selected dates are all weekends or holidays");
    }

    // overlap with another pending / approved application (two different halves of one day are fine)
    const overlapping = await prisma.leaveApplication.findMany({
        where: {
            employeeId: employee.id,
            status: { in: ACTIVE_STATUSES },
            fromDate: { lte: dateTimeUtils.toDbDate(toDate) },
            toDate: { gte: dateTimeUtils.toDbDate(fromDate) },
            ...(options.existing && { id: { not: options.existing.id } }),
        },
    })

    const conflict = overlapping.find((o) =>
        !(isHalfDay && o.dayType !== LeaveDayType.FULL && o.dayType !== dayType));

    if (conflict) {
        throw new AppError(
            status.CONFLICT,
            `You already have a ${conflict.status.toLowerCase()} leave from ${dateTimeUtils.fromDbDate(conflict.fromDate)} to ${dateTimeUtils.fromDbDate(conflict.toDate)}`,
        );
    }

    const year = Number(fromDate.slice(0, 4));
    const [balance] = await computeBalances(employee, year, [leaveType.id]);

    if (balance.remaining !== null) {
        const available = balance.remaining + (options.existing?.dayCount ?? 0);

        if (dayCount > available) {
            throw new AppError(
                status.BAD_REQUEST,
                `Not enough ${leaveType.name} balance: ${Math.max(0, available)} day(s) left, ${dayCount} requested`,
            );
        }
    }

    return { leaveType, fromDate, toDate, dayType, dayCount, days, balance };
}

// ───────────── employee (mobile app) ─────────────

const assertInService = (employee: { jobStatus: JobStatus }) => {
    if (!IN_SERVICE_STATUSES.includes(employee.jobStatus)) {
        throw new AppError(status.FORBIDDEN, "Only in-service employees can apply for leave");
    }
}

/** Apply screen: day count + balance for the chosen dates (same checks as applying). */
const previewLeave = async (user: IRequestUser, query: ILeavePreviewQuery) => {
    const employee = await employeeAccess.getApplicant(user, query.employeeId);
    assertInService(employee);

    const existing = query.excludeId ? await findMyPending(query.excludeId, employee.id) : undefined;
    return planLeave(employee, query, { requireActiveType: true, existing });
}

/** My own pending application (only pending ones can be edited). */
const findMyPending = async (id: string, employeeId: string) => {
    const leave = await prisma.leaveApplication.findFirst({ where: { id, employeeId }, select: { id: true, dayCount: true, status: true } });

    if (!leave) throw new AppError(status.NOT_FOUND, "Leave application not found");
    if (leave.status !== RequestStatus.PENDING) {
        throw new AppError(status.BAD_REQUEST, `Only pending applications can be changed (this one is ${leave.status.toLowerCase()})`);
    }
    return { id: leave.id, dayCount: leave.dayCount };
}

/** Requester edits a pending application: same checks as applying, against the new dates / type. */
const updateMyLeave = async (id: string, user: IRequestUser, payload: IApplyLeavePayload) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);
    assertInService(employee);

    const existing = await findMyPending(id, employee.id);
    const plan = await planLeave(employee, payload, { requireActiveType: true, existing });

    // the status guard stops an edit racing with the approver's decision
    const { count } = await prisma.leaveApplication.updateMany({
        where: { id, employeeId: employee.id, status: RequestStatus.PENDING },
        data: {
            leaveTypeId: plan.leaveType.id,
            fromDate: dateTimeUtils.toDbDate(plan.fromDate),
            toDate: dateTimeUtils.toDbDate(plan.toDate),
            dayType: plan.dayType,
            dayCount: plan.dayCount,
            reason: payload.reason,
        },
    })

    if (count === 0) {
        throw new AppError(status.CONFLICT, "This application was decided or cancelled in the meantime");
    }

    return prisma.leaveApplication.findUniqueOrThrow({ where: { id }, include: { leaveType: { select: leaveTypeBrief } } });
}

/** Apply for yourself, or (HR / admin) for `payload.employeeId`. */
const applyLeave = async (user: IRequestUser, payload: IApplyLeavePayload) => {
    const employee = await employeeAccess.getApplicant(user, payload.employeeId);
    assertInService(employee);

    const plan = await planLeave(employee, payload, { requireActiveType: true });

    return prisma.leaveApplication.create({
        data: {
            companyId: employee.companyId,
            employeeId: employee.id,
            leaveTypeId: plan.leaveType.id,
            fromDate: dateTimeUtils.toDbDate(plan.fromDate),
            toDate: dateTimeUtils.toDbDate(plan.toDate),
            dayType: plan.dayType,
            dayCount: plan.dayCount,
            reason: payload.reason,
        },
        include: { leaveType: { select: leaveTypeBrief } },
    })
}

const getMyLeaves = async (user: IRequestUser, query: IMyLeaveQuery) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);

    return prisma.leaveApplication.findMany({
        where: {
            employeeId: employee.id,
            ...(query.status && { status: query.status }),
            ...(query.year && { fromDate: yearRange(query.year) }),
        },
        include: { leaveType: { select: leaveTypeBrief } },
        orderBy: [{ fromDate: "desc" }, { createdAt: "desc" }],
    })
}

/** My balances: active types, plus inactive ones I have already used this year. */
const getMyBalances = async (user: IRequestUser, year?: number) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);
    const balances = await computeBalances(employee, year ?? currentYear(attendanceEngine.getTimeZone(employee)));

    return balances.filter((b) => b.leaveType.isActive || b.taken > 0 || b.pending > 0);
}

// requester may cancel while pending (same rule as reconciliation)
const cancelLeave = async (id: string, user: IRequestUser) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);

    const { count } = await prisma.leaveApplication.updateMany({
        where: { id, employeeId: employee.id, status: RequestStatus.PENDING },
        data: { status: RequestStatus.CANCELLED, actionById: user.userId, actionAt: new Date() },
    })

    if (count === 0) {
        const exists = await prisma.leaveApplication.findFirst({ where: { id, employeeId: employee.id }, select: { status: true } });

        if (!exists) throw new AppError(status.NOT_FOUND, "Leave application not found");
        throw new AppError(status.BAD_REQUEST, `Only pending applications can be cancelled (this one is ${exists.status.toLowerCase()})`);
    }

    return prisma.leaveApplication.findUniqueOrThrow({ where: { id }, include: { leaveType: { select: leaveTypeBrief } } });
}

// ───────────── approvers (managers / direct supervisor) ─────────────

const getAllLeaves = async (user: IRequestUser, query: ILeaveQuery) => {
    const { page, limit, skip } = paginationUtils.calculatePagination({ page: query.page, limit: query.limit });

    const where: Prisma.LeaveApplicationWhereInput = {
        status: query.status ?? RequestStatus.PENDING,
        employee: { ...employeeAccess.employeeScope(user, query.companyId), isDeleted: false },
        ...(query.employeeId && { employeeId: query.employeeId }),
        ...(query.leaveTypeId && { leaveTypeId: query.leaveTypeId }),
        // overlap with [fromDate, toDate]
        ...(query.toDate && { fromDate: { lte: dateTimeUtils.toDbDate(query.toDate) } }),
        ...(query.fromDate && { toDate: { gte: dateTimeUtils.toDbDate(query.fromDate) } }),
    };

    const [data, total] = await Promise.all([
        prisma.leaveApplication.findMany({
            where,
            skip,
            take: limit,
            include: { employee: { select: employeeBrief }, leaveType: { select: leaveTypeBrief } },
            orderBy: [{ createdAt: "desc" }],
        }),
        prisma.leaveApplication.count({ where }),
    ]);

    return { meta: { page, limit, total, totalPages: Math.ceil(total / limit) }, data };
}

/** Visible to approvers in scope, and to the requester. */
const getLeaveById = async (id: string, user: IRequestUser) => {
    const me = await prisma.employee.findFirst({ where: { userId: user.userId }, select: { id: true } });

    const application = await prisma.leaveApplication.findFirst({
        where: {
            id,
            OR: [
                { employee: { ...employeeAccess.employeeScope(user), isDeleted: false } },
                ...(me ? [{ employeeId: me.id }] : []),
            ],
        },
        include: {
            employee: { select: { ...employeeBrief, userId: true, companyId: true, supervisorId: true } },
            leaveType: { select: leaveTypeBrief },
        },
    })

    if (!application) {
        throw new AppError(status.NOT_FOUND, "Leave application not found");
    }

    return application;
}

const decideLeave = async (id: string, payload: IDecideLeavePayload, user: IRequestUser) => {
    const application = await getLeaveById(id, user);

    if (application.employee.userId === user.userId) {
        throw new AppError(status.FORBIDDEN, "You cannot approve or reject your own leave");
    }

    if (application.status !== RequestStatus.PENDING) {
        throw new AppError(status.BAD_REQUEST, `Leave application is already ${application.status.toLowerCase()}`);
    }

    await employeeAccess.assertCanManageEmployee(user, application.employee);

    const fromDate = dateTimeUtils.fromDbDate(application.fromDate);
    const toDate = dateTimeUtils.fromDbDate(application.toDate);
    let dayCount = application.dayCount;

    if (payload.status === RequestStatus.APPROVED) {
        const employee = await prisma.employee.findUniqueOrThrow({ where: { id: application.employeeId } });

        // balance, overlap and holidays may have changed since the employee applied
        const plan = await planLeave(employee, {
            leaveTypeId: application.leaveTypeId,
            fromDate,
            toDate,
            dayType: application.dayType,
        }, { existing: { id, dayCount: application.dayCount } });

        dayCount = plan.dayCount;
    }

    // the status guard lets only one approver win
    const { count } = await prisma.leaveApplication.updateMany({
        where: { id, status: RequestStatus.PENDING },
        data: {
            status: payload.status,
            dayCount,
            actionById: user.userId,
            actionAt: new Date(),
            actionRemarks: payload.remarks,
        },
    })

    if (count === 0) {
        throw new AppError(status.CONFLICT, "This leave application was already decided or cancelled");
    }

    // past / current days of the leave get L / LFH / LSH now
    let recomputedDays = 0;

    if (payload.status === RequestStatus.APPROVED) {
        const employee = await attendanceEngine.loadEmployee(application.employeeId);
        const today = employee ? dateTimeUtils.todayIn(attendanceEngine.getTimeZone(employee)) : fromDate;

        if (employee && fromDate <= today) {
            const records = await attendanceEngine.computeRange(employee.id, fromDate, toDate < today ? toDate : today);
            recomputedDays = records.length;
        }
    }

    const leave = await prisma.leaveApplication.findUniqueOrThrow({
        where: { id },
        include: { employee: { select: employeeBrief }, leaveType: { select: leaveTypeBrief } },
    })

    return { leave, recomputedDays };
}

// ───────────── balances admin (managers) ─────────────

const findEmployeeInScope = async (user: IRequestUser, employeeId: string) => {
    const employee = await prisma.employee.findFirst({
        where: { id: employeeId, ...employeeAccess.employeeScope(user), isDeleted: false },
        select: { id: true, companyId: true },
    })

    if (!employee) {
        throw new AppError(status.NOT_FOUND, "Employee not found");
    }

    return employee;
}

const getEmployeeBalances = async (user: IRequestUser, query: IBalanceQuery) => {
    const employee = await findEmployeeInScope(user, query.employeeId);

    return computeBalances(employee, query.year ?? currentYear(await tenantUtils.companyTimeZone(user)));
}

/** Set entitlement override, carry-forward and adjustment for one employee / type / year. */
const upsertLeaveBalance = async (user: IRequestUser, payload: IUpsertLeaveBalancePayload) => {
    const employee = await findEmployeeInScope(user, payload.employeeId);

    const leaveType = await prisma.leaveType.findFirst({
        where: { id: payload.leaveTypeId, companyId: employee.companyId, isDeleted: false },
        select: { id: true },
    })

    if (!leaveType) {
        throw new AppError(status.NOT_FOUND, "Leave type not found");
    }

    const data = {
        ...(payload.entitled !== undefined && { entitled: payload.entitled }),
        ...(payload.carried !== undefined && { carried: payload.carried }),
        ...(payload.adjusted !== undefined && { adjusted: payload.adjusted }),
        ...(payload.remarks !== undefined && { remarks: payload.remarks }),
    };

    await prisma.leaveBalance.upsert({
        where: { employeeId_leaveTypeId_year: { employeeId: employee.id, leaveTypeId: leaveType.id, year: payload.year } },
        create: { companyId: employee.companyId, employeeId: employee.id, leaveTypeId: leaveType.id, year: payload.year, ...data },
        update: data,
    })

    const [balance] = await computeBalances(employee, payload.year, [leaveType.id]);
    return balance;
}

export const LeaveService = {
    computeBalances,
    planLeave,
    previewLeave,
    applyLeave,
    getMyLeaves,
    getMyBalances,
    cancelLeave,
    updateMyLeave,
    getAllLeaves,
    getLeaveById,
    decideLeave,
    getEmployeeBalances,
    upsertLeaveBalance,
}
