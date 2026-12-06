/**
 * Read-only reports for the web dashboard (spec ATT-14, LV-8).
 *
 * Unlike the operational list endpoints these are not paginated: they return the whole
 * result for a bounded range (attendance ≤ 92 days, punches ≤ 31 days, leave ≤ 366 days)
 * so the client can pivot, total and export it.
 */
import status from "http-status";
import { AttendanceFlag, Prisma, RequestStatus } from "../../../generated/prisma/client";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { dateTimeUtils } from "../../utils/dateTime";
import { employeeAccess } from "../../utils/employeeAccess";
import { tenantUtils } from "../../utils/tenant";
import { IN_SERVICE_STATUSES, attendanceEngine } from "../attendance/attendance.engine";
import { AttendanceService } from "../attendance/attendance.service";
import { ILeaveBalance, ILeaveYear, leaveCalendar } from "../leave/leave.calendar";
import {
    IAttendanceReportQuery,
    ILeaveAdjustmentReportQuery,
    ILeaveApplicationReportQuery,
    ILeaveBalanceReportQuery,
    IPolicyAssignmentQuery,
    IPunchReportQuery,
    IVisitReportQuery,
} from "./report.validation";

const MAX_PUNCH_RANGE_DAYS = 31;
const MAX_LEAVE_RANGE_DAYS = 366;

const employeeBrief = {
    id: true,
    employeeCode: true,
    firstName: true,
    lastName: true,
    branch: { select: { id: true, name: true } },
    department: { select: { id: true, name: true } },
    designation: { select: { id: true, name: true } },
} satisfies Prisma.EmployeeSelect;

const leaveTypeBrief = { id: true, name: true, code: true, isUnpaid: true } satisfies Prisma.LeaveTypeSelect;

const byEmployeeCode = { employee: { employeeCode: "asc" } } as const;

interface IScopeQuery {
    companyId?: string;
    branchId?: string;
    departmentId?: string;
    employeeId?: string;
}

/** Employees the user may report on (managers: company, supervisors: direct reports), narrowed by filters. */
const employeeWhere = (user: IRequestUser, q: IScopeQuery): Prisma.EmployeeWhereInput => ({
    ...employeeAccess.employeeScope(user, q.companyId),
    isDeleted: false,
    ...(q.branchId && { branchId: q.branchId }),
    ...(q.departmentId && { departmentId: q.departmentId }),
    ...(q.employeeId && { id: q.employeeId }),
});

const rangeFor = async (user: IRequestUser, q: IScopeQuery & { fromDate?: string; toDate?: string }, maxDays?: number) =>
    AttendanceService.resolveDateRange(await tenantUtils.companyTimeZone(user, q.companyId), q.fromDate, q.toDate, maxDays);

const dbRange = (from: string, to: string) => ({ gte: dateTimeUtils.toDbDate(from), lte: dateTimeUtils.toDbDate(to) });

/** Leave / visit rows overlapping [from, to]. */
const overlapping = (from: string, to: string) => ({
    fromDate: { lte: dateTimeUtils.toDbDate(to) },
    toDate: { gte: dateTimeUtils.toDbDate(from) },
});

// ───────────── attendance ─────────────

const NON_WORKING: AttendanceFlag[] = [AttendanceFlag.W, AttendanceFlag.H];
const PRESENT: AttendanceFlag[] = [AttendanceFlag.P, AttendanceFlag.D, AttendanceFlag.E];
const LATE: AttendanceFlag[] = [AttendanceFlag.D, AttendanceFlag.E];
const LEAVE: AttendanceFlag[] = [AttendanceFlag.L, AttendanceFlag.LFH, AttendanceFlag.LSH, AttendanceFlag.HL];

/**
 * Minutes worked beyond the policy day. On a weekend or holiday every worked minute is extra.
 * An estimate until an OT policy exists (spec ATT-11): no minimum, no monthly cap, no ratios.
 */
const overtimeMinutes = (r: { flag: AttendanceFlag; workingMinutes: number; policyInTime: string | null; policyOutTime: string | null }) => {
    if (r.workingMinutes <= 0) return 0;
    if (NON_WORKING.includes(r.flag)) return r.workingMinutes;
    if (!PRESENT.includes(r.flag) || !r.policyInTime || !r.policyOutTime) return 0;

    let expected = dateTimeUtils.timeToMinutes(r.policyOutTime) - dateTimeUtils.timeToMinutes(r.policyInTime);
    if (expected <= 0) expected += 24 * 60; // night shift

    return Math.max(0, r.workingMinutes - expected);
}

const findDailyRecords = async (user: IRequestUser, q: IAttendanceReportQuery) => {
    const { from, to } = await rangeFor(user, q);

    const records = await prisma.dailyAttendance.findMany({
        where: {
            attendanceDate: dbRange(from, to),
            employee: employeeWhere(user, q),
            ...(q.flag && { flag: q.flag }),
            // days under a policy marked "exclude from attendance reports" are left out
            OR: [{ attendancePolicyId: null }, { attendancePolicy: { excludeFromAttendanceReport: false } }],
        },
        include: {
            employee: { select: employeeBrief },
            attendancePolicy: { select: { id: true, name: true } },
        },
        orderBy: [byEmployeeCode, { attendanceDate: "asc" }],
    })

    return { from, to, records };
}

/** Every daily record in the range (month-wise grid, job card, history, extra work days, OT, continuous absent). */
const getDailyReport = async (user: IRequestUser, q: IAttendanceReportQuery) => {
    const { from, to, records } = await findDailyRecords(user, q);

    return {
        fromDate: from,
        toDate: to,
        data: records.map((r) => ({ ...r, overtimeMinutes: overtimeMinutes(r) })),
    };
}

/** Per-employee totals (monthly summary, analysis, % rank). */
const getSummaryReport = async (user: IRequestUser, q: IAttendanceReportQuery) => {
    const { from, to, records } = await findDailyRecords(user, { ...q, flag: undefined });

    type Row = {
        employee: (typeof records)[number]["employee"];
        flagCounts: Partial<Record<AttendanceFlag, number>>;
        days: number;
        presentDays: number;
        lateDays: number;
        leaveDays: number;
        lateMinutes: number;
        earlyOutDays: number;
        earlyOutMinutes: number;
        missedOutDays: number;
        workingMinutes: number;
        overtimeMinutes: number;
        inMinutesTotal: number;
        inCount: number;
    };

    const rows = new Map<string, Row>();

    for (const r of records) {
        let row = rows.get(r.employeeId);
        if (!row) {
            row = {
                employee: r.employee, flagCounts: {}, days: 0, presentDays: 0, lateDays: 0, leaveDays: 0,
                lateMinutes: 0, earlyOutDays: 0, earlyOutMinutes: 0, missedOutDays: 0,
                workingMinutes: 0, overtimeMinutes: 0, inMinutesTotal: 0, inCount: 0,
            };
            rows.set(r.employeeId, row);
        }

        row.flagCounts[r.flag] = (row.flagCounts[r.flag] ?? 0) + 1;
        row.days += 1;
        if (PRESENT.includes(r.flag)) row.presentDays += 1;
        if (LATE.includes(r.flag)) row.lateDays += 1;
        if (LEAVE.includes(r.flag)) row.leaveDays += r.flag === AttendanceFlag.L || r.flag === AttendanceFlag.HL ? 1 : 0.5;
        row.lateMinutes += r.lateMinutes;
        if (r.isEarlyOut) {
            row.earlyOutDays += 1;
            row.earlyOutMinutes += r.earlyOutMinutes;
        }
        if (r.isMissedOut) row.missedOutDays += 1;
        row.workingMinutes += r.workingMinutes;
        row.overtimeMinutes += overtimeMinutes(r);
        if (r.inTime && r.policyInTime) {
            // in-time as minutes after midnight, in the policy's clock: policy in-time + late minutes
            row.inMinutesTotal += dateTimeUtils.timeToMinutes(r.policyInTime) + r.lateMinutes;
            row.inCount += 1;
        }
    }

    const data = [...rows.values()].map(({ inMinutesTotal, inCount, ...row }) => {
        const nonWorking = (row.flagCounts.W ?? 0) + (row.flagCounts.H ?? 0);
        const workingDays = row.days - nonWorking;
        // days the employee was expected at work: leave doesn't count against them
        const expectedDays = workingDays - row.leaveDays;
        const attended = row.presentDays + (row.flagCounts.V ?? 0);

        return {
            ...row,
            workingDays,
            attendancePercent: expectedDays > 0 ? Math.round((attended / expectedDays) * 1000) / 10 : null,
            avgLateMinutes: row.lateDays > 0 ? Math.round(row.lateMinutes / row.lateDays) : 0,
            avgWorkingMinutes: row.presentDays > 0 ? Math.round(row.workingMinutes / row.presentDays) : 0,
            // approximate average arrival ("on time" days count as the policy in-time)
            avgInTime: inCount > 0 ? dateTimeUtils.minutesToTime(Math.round(inMinutesTotal / inCount)) : null,
        };
    })

    return { fromDate: from, toDate: to, data };
}

/** Every punch (any status / source) in the range: multiple check-in / out log. */
const getPunchReport = async (user: IRequestUser, q: IPunchReportQuery) => {
    const { from, to } = await rangeFor(user, q, MAX_PUNCH_RANGE_DAYS);

    const data = await prisma.attendancePunch.findMany({
        where: { attendanceDate: dbRange(from, to), employee: employeeWhere(user, q) },
        include: {
            employee: { select: employeeBrief },
            hotspot: { select: { id: true, name: true } },
        },
        orderBy: [byEmployeeCode, { punchTime: "asc" }],
    })

    return { fromDate: from, toDate: to, data };
}

/** The policy each in-service employee is on for a date, resolved like the engine does. */
const getPolicyAssignment = async (user: IRequestUser, q: IPolicyAssignmentQuery) => {
    const date = q.date ?? dateTimeUtils.todayIn(await tenantUtils.companyTimeZone(user, q.companyId));

    const employees = await prisma.employee.findMany({
        where: { ...employeeWhere(user, q), jobStatus: { in: IN_SERVICE_STATUSES } },
        select: { ...employeeBrief, companyId: true, branchId: true, departmentId: true },
        orderBy: { employeeCode: "asc" },
    })

    const companyIds = [...new Set(employees.map((e) => e.companyId))];
    const calendars = new Map(
        await Promise.all(companyIds.map(async (id) => [id, await attendanceEngine.loadCompanyCalendar(id, date, date)] as const)),
    );

    const data = employees.map(({ companyId, branchId, departmentId, ...employee }) => {
        const policy = attendanceEngine.pickPolicy(calendars.get(companyId)!.mappings, { id: employee.id, branchId, departmentId }, date);
        const day = policy?.days.find((d) => d.weekday === dateTimeUtils.weekdayOf(date));

        return {
            employee,
            policy: policy
                ? {
                    id: policy.id,
                    name: policy.name,
                    effectiveFrom: policy.effectiveFrom,
                    weekendDays: policy.days.filter((d) => d.dayType === "WEEKEND").map((d) => d.weekday),
                    today: day ? { dayType: day.dayType, inTime: day.inTime, workingHours: day.workingHours, delayBufferMinutes: day.delayBufferMinutes } : null,
                }
                : null,
        };
    })

    return { date, data };
}

// ───────────── leave ─────────────

/**
 * All employees' balances per leave type for a leave year, using the same calculation as
 * /leaves/balances (leave.calendar.ts). `year` is the leave-year key; default = each company's running year.
 */
const getLeaveBalanceReport = async (user: IRequestUser, q: ILeaveBalanceReportQuery) => {
    const employees = await prisma.employee.findMany({
        where: employeeWhere(user, q),
        select: { ...employeeBrief, companyId: true, jobStatus: true, leaveGroupId: true, leaveGroup: { select: { id: true, name: true } } },
        orderBy: { employeeCode: "asc" },
    })

    // balances are computed per company (each has its own leave years, types and policy)
    const byCompany = new Map<string, typeof employees>();
    for (const e of employees) byCompany.set(e.companyId, [...(byCompany.get(e.companyId) ?? []), e]);

    const balances = new Map<string, ILeaveBalance[]>();
    let leaveYear: ILeaveYear | null = null;
    for (const [companyId, members] of byCompany) {
        const year = await leaveCalendar.resolveLeaveYear(companyId, q.year);
        leaveYear ??= year;
        const result = await leaveCalendar.computeBalancesBulk(companyId, members, year);
        result.forEach((rows, employeeId) => balances.set(employeeId, rows));
    }

    const data = employees.map((e) => ({
        employee: {
            id: e.id,
            employeeCode: e.employeeCode,
            firstName: e.firstName,
            lastName: e.lastName,
            branch: e.branch,
            department: e.department,
            designation: e.designation,
        },
        jobStatus: e.jobStatus,
        leaveGroup: e.leaveGroup,
        balances: balances.get(e.id) ?? [],
    }))

    return { year: leaveYear?.key ?? q.year ?? null, leaveYear, data };
}

/** User id → name, for "decided by" columns. */
const userNames = async (ids: (string | null)[]) => {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (unique.length === 0) return new Map<string, string>();
    const users = await prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, name: true } });
    return new Map(users.map((u) => [u.id, u.name]));
}

/** Leave applications overlapping the range (summary, analysis, approver history). */
const getLeaveApplicationReport = async (user: IRequestUser, q: ILeaveApplicationReportQuery) => {
    const { from, to } = await rangeFor(user, q, MAX_LEAVE_RANGE_DAYS);

    const rows = await prisma.leaveApplication.findMany({
        where: {
            ...overlapping(from, to),
            employee: employeeWhere(user, q),
            ...(q.leaveTypeId && { leaveTypeId: q.leaveTypeId }),
            ...(q.decidedOnly
                ? { status: { in: [RequestStatus.APPROVED, RequestStatus.REJECTED] } }
                : q.status && { status: q.status }),
        },
        include: { employee: { select: employeeBrief }, leaveType: { select: leaveTypeBrief } },
        orderBy: [{ fromDate: "asc" }, byEmployeeCode],
    })

    const names = await userNames(rows.map((r) => r.actionById));
    const data = rows.map((r) => ({ ...r, actionByName: r.actionById ? (names.get(r.actionById) ?? null) : null }));

    return { fromDate: from, toDate: to, data };
}

/** Visit applications overlapping the range. */
const getVisitReport = async (user: IRequestUser, q: IVisitReportQuery) => {
    const { from, to } = await rangeFor(user, q, MAX_LEAVE_RANGE_DAYS);

    const rows = await prisma.visitApplication.findMany({
        where: { ...overlapping(from, to), employee: employeeWhere(user, q), ...(q.status && { status: q.status }) },
        include: { employee: { select: employeeBrief } },
        orderBy: [{ fromDate: "asc" }, { serialNo: "asc" }],
    })

    const names = await userNames(rows.map((r) => r.actionById));
    const data = rows.map((r) => ({ ...r, actionByName: r.actionById ? (names.get(r.actionById) ?? null) : null }));

    return { fromDate: from, toDate: to, data };
}

/** Balance overrides (entitlement / carry-forward / adjustment) recorded for a year. */
const getLeaveAdjustmentReport = async (user: IRequestUser, q: ILeaveAdjustmentReportQuery) => {
    const year = q.year ?? Number(dateTimeUtils.todayIn(await tenantUtils.companyTimeZone(user, q.companyId)).slice(0, 4));

    if (!employeeAccess.isManager(user)) {
        throw new AppError(status.FORBIDDEN, "Only HR or admins can view leave adjustments");
    }

    const data = await prisma.leaveBalance.findMany({
        where: { year, employee: employeeWhere(user, q) },
        include: {
            employee: { select: employeeBrief },
            leaveType: { select: { ...leaveTypeBrief, yearlyDays: true } },
        },
        orderBy: [byEmployeeCode, { leaveType: { name: "asc" } }],
    })

    return { year, data };
}

export const ReportService = {
    getDailyReport,
    getSummaryReport,
    getPunchReport,
    getPolicyAssignment,
    getLeaveBalanceReport,
    getLeaveApplicationReport,
    getVisitReport,
    getLeaveAdjustmentReport,
}
