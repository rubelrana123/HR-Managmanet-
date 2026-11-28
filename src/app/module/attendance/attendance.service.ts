import status from "http-status";
import { Prisma } from "../../../generated/prisma/client";
import { AttendanceApprovalStatus, PunchSource, PunchType } from "../../../generated/prisma/enums";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { dateTimeUtils } from "../../utils/dateTime";
import { employeeAccess } from "../../utils/employeeAccess";
import { haversineDistance } from "../../utils/geo";
import { paginationUtils } from "../../utils/pagination";
import { tenantUtils } from "../../utils/tenant";
import { VisitService } from "../visit/visit.service";
import { IN_SERVICE_STATUSES, attendanceEngine } from "./attendance.engine";
import {
    IApprovalQuery,
    ICreateDailyAttendancePayload,
    IDailyAttendanceQuery,
    IMyAttendanceQuery,
    IDecideApprovalPayload,
    IDeleteDailyAttendancePayload,
    IProcessAttendancePayload,
    IPunchPayload,
    IUpdateAttendanceConfigurationPayload,
    IUpdateDailyAttendancePayload,
} from "./attendance.interface";

const MAX_QUERY_RANGE_DAYS = 92;
const MAX_PROCESS_RANGE_DAYS = 31;
const PROCESS_BATCH_SIZE = 10;
const DUPLICATE_PUNCH_WINDOW_MS = 60_000;

const employeeBrief = {
    id: true,
    employeeCode: true,
    firstName: true,
    lastName: true,
    branch: { select: { id: true, name: true } },
    department: { select: { id: true, name: true } },
    designation: { select: { id: true, name: true } },
} satisfies Prisma.EmployeeSelect;

/** Default range = last 30 days up to today in the office time zone; validates order and max length. */
const resolveDateRange = (timeZone: string, fromDate?: string, toDate?: string, maxDays = MAX_QUERY_RANGE_DAYS) => {
    const to = toDate ?? dateTimeUtils.todayIn(timeZone);
    const from = fromDate ?? dateTimeUtils.addDays(to, -30);

    if (to < from) {
        throw new AppError(status.BAD_REQUEST, "To date must be on or after from date");
    }

    if (dateTimeUtils.diffInDays(from, to) + 1 > maxDays) {
        throw new AppError(status.BAD_REQUEST, `Date range can be at most ${maxDays} days`);
    }

    return { from, to };
}

const getConfigurationForCompany = (companyId: string) =>
    prisma.attendanceConfiguration.upsert({
        where: { companyId },
        create: { companyId },
        update: {},
    });

// ───────────── Punch (mobile app) ─────────────

/**
 * Spec 5.2 punch acceptance:
 * - inside the nearest hotspot radius → APPROVED (PENDING when the hotspot belongs to another
 *   branch and requires approval for other-branch employees)
 * - outside → PENDING if remote attendance is allowed (hotspot or branch), else rejected
 */
const punch = async (user: IRequestUser, payload: IPunchPayload) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);

    if (!IN_SERVICE_STATUSES.includes(employee.jobStatus)) {
        throw new AppError(status.FORBIDDEN, "Only in-service employees can punch");
    }

    const config = await getConfigurationForCompany(employee.companyId);

    if (config.isPhotoMandatory && !payload.photoUrl) {
        throw new AppError(status.BAD_REQUEST, "A photo is required to punch");
    }

    const hotspots = await prisma.hotspot.findMany({
        where: { companyId: employee.companyId, isActive: true, isDeleted: false },
    })

    const nearest = hotspots
        .map((h) => ({ hotspot: h, distance: haversineDistance(payload.latitude, payload.longitude, h.latitude, h.longitude) }))
        .sort((a, b) => a.distance - b.distance)[0];

    // Inside an office zone: approved automatically (unless it's another branch's zone that asks
    // for approval). Outside every zone, or no zone set up: accepted but PENDING until a
    // supervisor / HR approves it in "Remote Att. Approval". Out-of-range punches are never refused.
    let punchStatus: AttendanceApprovalStatus;

    if (nearest && nearest.distance <= nearest.hotspot.approvalRadius) {
        const otherBranch = nearest.hotspot.branchId !== employee.branchId;
        punchStatus = otherBranch && nearest.hotspot.approvalRequiredForOtherBranchEmployees
            ? AttendanceApprovalStatus.PENDING
            : AttendanceApprovalStatus.APPROVED;
    } else {
        punchStatus = AttendanceApprovalStatus.PENDING;
    }

    const timeZone = attendanceEngine.getTimeZone(employee);
    const now = new Date();
    let attendanceDate = dateTimeUtils.getZonedParts(now, timeZone).dateStr;

    // double tap guard: same punch type again within a minute
    const recentSameType = await prisma.attendancePunch.findFirst({
        where: {
            employeeId: employee.id,
            punchType: payload.punchType,
            punchTime: { gte: new Date(now.getTime() - DUPLICATE_PUNCH_WINDOW_MS) },
            status: { in: [AttendanceApprovalStatus.APPROVED, AttendanceApprovalStatus.PENDING] },
        },
    })

    if (recentSameType) {
        throw new AppError(status.CONFLICT, `You already punched ${payload.punchType} less than a minute ago`);
    }

    // an OUT that closes an open IN from an earlier date (night shift) belongs to that date
    if (payload.punchType === PunchType.OUT) {
        const lastPunch = await findOpenPunchWindow(employee.id, now, config.maxHoursCheckInToOut);

        if (lastPunch?.punchType === PunchType.IN) {
            attendanceDate = dateTimeUtils.fromDbDate(lastPunch.attendanceDate);
        }
    }

    const created = await prisma.attendancePunch.create({
        data: {
            companyId: employee.companyId,
            employeeId: employee.id,
            punchTime: now,
            attendanceDate: dateTimeUtils.toDbDate(attendanceDate),
            punchType: payload.punchType,
            source: PunchSource.APP,
            status: punchStatus,
            latitude: payload.latitude,
            longitude: payload.longitude,
            address: payload.address,
            deviceId: payload.deviceId,
            photoUrl: payload.photoUrl,
            remarks: payload.remarks,
            hotspotId: nearest?.hotspot.id,
            distanceMeters: nearest ? Math.round(nearest.distance) : null,
        },
        include: { hotspot: { select: { id: true, name: true } } },
    })

    // checking out ends a field visit that is still running, at the check-out time and place
    if (payload.punchType === PunchType.OUT) {
        await VisitService.endOngoingAtCheckout(employee.id, now, payload);
    }

    const dailyAttendance = punchStatus === AttendanceApprovalStatus.APPROVED
        ? await attendanceEngine.computeDailyAttendance(employee.id, attendanceDate)
        : null;

    return {
        punch: created,
        needsApproval: punchStatus === AttendanceApprovalStatus.PENDING,
        dailyAttendance,
    };
}

// ───────────── My attendance (employee app) ─────────────

/** Most recent punch inside the check-in→out window; an open IN means the next punch is OUT. */
const findOpenPunchWindow = (employeeId: string, now: Date, maxHoursCheckInToOut: number) =>
    prisma.attendancePunch.findFirst({
        where: {
            employeeId,
            punchTime: { gte: new Date(now.getTime() - maxHoursCheckInToOut * 3_600_000) },
            status: { in: [AttendanceApprovalStatus.APPROVED, AttendanceApprovalStatus.PENDING] },
        },
        orderBy: { punchTime: "desc" },
    });

/**
 * App home screen: which button to show (IN / OUT), today's policy times,
 * holiday / weekend, punches so far and the current flag.
 */
const getMyToday = async (user: IRequestUser) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);
    const timeZone = attendanceEngine.getTimeZone(employee);
    const now = new Date();
    const config = await getConfigurationForCompany(employee.companyId);

    const lastPunch = await findOpenPunchWindow(employee.id, now, config.maxHoursCheckInToOut);
    const hasOpenIn = lastPunch?.punchType === PunchType.IN;

    // night shift: while an IN is open, "today" is the date of that IN
    const workDate = hasOpenIn && lastPunch
        ? dateTimeUtils.fromDbDate(lastPunch.attendanceDate)
        : dateTimeUtils.todayIn(timeZone);
    const date = dateTimeUtils.toDbDate(workDate);

    const [calendar, punches, record] = await Promise.all([
        attendanceEngine.loadCompanyCalendar(employee.companyId, workDate, workDate),
        prisma.attendancePunch.findMany({
            where: { employeeId: employee.id, attendanceDate: date },
            include: { hotspot: { select: { id: true, name: true } } },
            orderBy: { punchTime: "asc" },
        }),
        prisma.dailyAttendance.findUnique({ where: { employeeId_attendanceDate: { employeeId: employee.id, attendanceDate: date } } }),
    ]);

    const policy = attendanceEngine.pickPolicy(calendar.mappings, employee, workDate);
    const holiday = attendanceEngine.pickHoliday(calendar.holidays, employee, workDate);
    const day = policy?.days.find((d) => d.weekday === dateTimeUtils.weekdayOf(workDate)) ?? null;
    const leave = attendanceEngine.pickLeave(calendar.leaves, employee.id, workDate);
    const visit = attendanceEngine.pickVisit(calendar.visits, employee.id, workDate);
    const preview = attendanceEngine.evaluateDay({ dateStr: workDate, today: workDate, timeZone, day, isHoliday: Boolean(holiday), leaveDayType: leave?.dayType ?? null, isOnVisit: Boolean(visit), punches: [] });

    return {
        date: workDate,
        timeZone,
        nextPunchType: hasOpenIn ? PunchType.OUT : PunchType.IN,
        isPhotoMandatory: config.isPhotoMandatory,
        policy: policy
            ? { id: policy.id, name: policy.name, dayType: day?.dayType ?? null, inTime: preview.policyInTime, outTime: preview.policyOutTime }
            : null,
        holiday: holiday ? { id: holiday.id, description: holiday.description } : null,
        leave: leave ? { id: leave.id, dayType: leave.dayType } : null,
        // approved visit application covering today (flag V)
        visitApplication: visit ? { id: visit.id } : null,
        flag: record?.flag ?? preview.flag,
        isProvisional: record === null,
        attendance: record,
        punches,
        pendingPunches: punches.filter((p) => p.status === AttendanceApprovalStatus.PENDING).length,
    };
}

/**
 * Attendance history: one entry per day in the range (from joining date up to today).
 * Days without a stored record get a provisional W / H / A from the calendar.
 */
const getMyAttendance = async (user: IRequestUser, query: IMyAttendanceQuery) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);
    const timeZone = attendanceEngine.getTimeZone(employee);
    const today = dateTimeUtils.todayIn(timeZone);

    // ?month=YYYY-MM shortcut, else fromDate / toDate (default: last 30 days)
    let fromDate = query.fromDate;
    let toDate = query.toDate;

    if (query.month) {
        fromDate = `${query.month}-01`;
        const nextMonthStart = `${dateTimeUtils.addDays(fromDate, 31).slice(0, 7)}-01`;
        toDate = dateTimeUtils.addDays(nextMonthStart, -1);
    }

    const { from, to } = resolveDateRange(timeZone, fromDate, toDate ?? today);

    const joined = dateTimeUtils.fromDbDate(employee.joinDate);
    const separated = employee.separationDate ? dateTimeUtils.fromDbDate(employee.separationDate) : null;
    const start = from < joined ? joined : from;
    let end = to > today ? today : to;
    if (separated && end > separated) end = separated;

    if (start > end) {
        return { fromDate: from, toDate: to, flagCounts: {}, totalWorkingMinutes: 0, days: [] };
    }

    const [records, pending, calendar] = await Promise.all([
        prisma.dailyAttendance.findMany({
            where: { employeeId: employee.id, attendanceDate: { gte: dateTimeUtils.toDbDate(start), lte: dateTimeUtils.toDbDate(end) } },
        }),
        prisma.attendancePunch.groupBy({
            by: ["attendanceDate"],
            where: {
                employeeId: employee.id,
                status: AttendanceApprovalStatus.PENDING,
                attendanceDate: { gte: dateTimeUtils.toDbDate(start), lte: dateTimeUtils.toDbDate(end) },
            },
            _count: { _all: true },
        }),
        attendanceEngine.loadCompanyCalendar(employee.companyId, start, end),
    ]);

    const recordByDate = new Map(records.map((r) => [dateTimeUtils.fromDbDate(r.attendanceDate), r]));
    const pendingByDate = new Map(pending.map((p) => [dateTimeUtils.fromDbDate(p.attendanceDate), p._count._all]));

    const flagCounts: Record<string, number> = {};
    let totalWorkingMinutes = 0;

    const days = dateTimeUtils.eachDate(start, end).reverse().map((date) => {
        const attendance = recordByDate.get(date) ?? null;
        const flag = attendance?.flag ?? attendanceEngine.previewFlag(calendar, employee, date, timeZone);

        flagCounts[flag] = (flagCounts[flag] ?? 0) + 1;
        totalWorkingMinutes += attendance?.workingMinutes ?? 0;

        return {
            date,
            flag,
            isProvisional: attendance === null,
            pendingPunches: pendingByDate.get(date) ?? 0,
            attendance,
        };
    });

    return { fromDate: start, toDate: end, flagCounts, totalWorkingMinutes, days };
}

/** One day of my attendance: record, every punch (any status) and reconciliation requests. */
const getMyAttendanceByDate = async (user: IRequestUser, dateStr: string) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);
    const date = dateTimeUtils.toDbDate(dateStr);

    const [attendance, punches, reconciliations] = await Promise.all([
        prisma.dailyAttendance.findUnique({
            where: { employeeId_attendanceDate: { employeeId: employee.id, attendanceDate: date } },
            include: { attendancePolicy: { select: { id: true, name: true } } },
        }),
        prisma.attendancePunch.findMany({
            where: { employeeId: employee.id, attendanceDate: date },
            include: { hotspot: { select: { id: true, name: true } } },
            orderBy: { punchTime: "asc" },
        }),
        prisma.attendanceReconciliation.findMany({
            where: { employeeId: employee.id, attendanceDate: date },
            orderBy: { createdAt: "desc" },
        }),
    ]);

    let flag = attendance?.flag ?? null;

    if (!flag) {
        const calendar = await attendanceEngine.loadCompanyCalendar(employee.companyId, dateStr, dateStr);
        flag = attendanceEngine.previewFlag(calendar, employee, dateStr, attendanceEngine.getTimeZone(employee));
    }

    return { date: dateStr, flag, isProvisional: attendance === null, attendance, punches, reconciliations };
}

// ───────────── Daily attendance (managers / supervisors) ─────────────

const getDailyAttendance = async (user: IRequestUser, query: IDailyAttendanceQuery) => {
    const { from, to } = resolveDateRange(await tenantUtils.companyTimeZone(user, query.companyId), query.fromDate, query.toDate);
    const { page, limit, skip } = paginationUtils.calculatePagination({ page: query.page, limit: query.limit });

    const where: Prisma.DailyAttendanceWhereInput = {
        attendanceDate: { gte: dateTimeUtils.toDbDate(from), lte: dateTimeUtils.toDbDate(to) },
        employee: {
            ...employeeAccess.employeeScope(user, query.companyId),
            isDeleted: false,
            ...(query.branchId && { branchId: query.branchId }),
            ...(query.departmentId && { departmentId: query.departmentId }),
        },
        ...(query.employeeId && { employeeId: query.employeeId }),
        ...(query.flag && { flag: query.flag }),
    };

    const [data, total] = await Promise.all([
        prisma.dailyAttendance.findMany({
            where,
            skip,
            take: limit,
            orderBy: [{ attendanceDate: "desc" }, { inTime: "asc" }],
            include: {
                employee: { select: employeeBrief },
                attendancePolicy: { select: { id: true, name: true } },
            },
        }),
        prisma.dailyAttendance.count({ where }),
    ]);

    return { meta: { page, limit, total, totalPages: Math.ceil(total / limit) }, data };
}

const findDailyAttendanceForUser = async (id: string, user: IRequestUser) => {
    const record = await prisma.dailyAttendance.findFirst({
        where: { id, employee: { ...employeeAccess.employeeScope(user), isDeleted: false } },
        include: {
            employee: { select: { ...employeeBrief, userId: true, companyId: true, supervisorId: true } },
            attendancePolicy: { select: { id: true, name: true } },
        },
    })

    if (!record) {
        throw new AppError(status.NOT_FOUND, "Attendance record not found");
    }

    return record;
}

// record + every punch of that day (multiple check-in log)
const getDailyAttendanceById = async (id: string, user: IRequestUser) => {
    const record = await findDailyAttendanceForUser(id, user);

    const punches = await prisma.attendancePunch.findMany({
        where: { employeeId: record.employeeId, attendanceDate: record.attendanceDate },
        include: { hotspot: { select: { id: true, name: true } } },
        orderBy: { punchTime: "asc" },
    })

    return { ...record, punches };
}

const updateDailyAttendance = async (id: string, payload: IUpdateDailyAttendancePayload, user: IRequestUser) => {
    const record = await findDailyAttendanceForUser(id, user);
    await employeeAccess.assertCanManageEmployee(user, record.employee);

    const employee = await attendanceEngine.loadEmployee(record.employeeId);

    return attendanceEngine.replaceDayPunches({
        employee: employee!,
        dateStr: dateTimeUtils.fromDbDate(record.attendanceDate),
        inTime: payload.inTime,
        outTime: payload.outTime,
        actorUserId: user.userId,
        remarks: payload.remarks ?? "Edited by admin",
    })
}

/**
 * Manual entry for a day that may have no record yet (e.g. employee forgot their phone).
 * Creates MANUAL punches and (re)computes the day.
 */
const createDailyAttendance = async (payload: ICreateDailyAttendancePayload, user: IRequestUser) => {
    const employee = await attendanceEngine.loadEmployee(payload.employeeId);

    if (!employee || employee.isDeleted) {
        throw new AppError(status.NOT_FOUND, "Employee not found");
    }

    await employeeAccess.assertCanManageEmployee(user, employee);

    const today = dateTimeUtils.todayIn(attendanceEngine.getTimeZone(employee));

    if (payload.attendanceDate > today) {
        throw new AppError(status.BAD_REQUEST, "Attendance cannot be entered for a future date");
    }

    if (payload.attendanceDate < dateTimeUtils.fromDbDate(employee.joinDate)) {
        throw new AppError(status.BAD_REQUEST, "Date is before the employee's joining date");
    }

    if (employee.separationDate && payload.attendanceDate > dateTimeUtils.fromDbDate(employee.separationDate)) {
        throw new AppError(status.BAD_REQUEST, "Date is after the employee's separation date");
    }

    return attendanceEngine.replaceDayPunches({
        employee,
        dateStr: payload.attendanceDate,
        inTime: payload.inTime,
        outTime: payload.outTime,
        actorUserId: user.userId,
        remarks: payload.remarks ?? "Manual entry",
    })
}

// ATT-8: delete with reason; punches of the day are discarded so the day becomes Absent on recompute
const deleteDailyAttendance = async (id: string, payload: IDeleteDailyAttendancePayload, user: IRequestUser) => {
    const record = await findDailyAttendanceForUser(id, user);
    await employeeAccess.assertCanManageEmployee(user, record.employee);

    const { employee, ...snapshot } = record;

    await prisma.$transaction(async (tx) => {
        await tx.attendanceDeletion.create({
            data: {
                companyId: record.companyId,
                employeeId: record.employeeId,
                attendanceDate: record.attendanceDate,
                reason: payload.reason,
                snapshot: JSON.parse(JSON.stringify({ ...snapshot, employeeCode: employee.employeeCode })),
                deletedById: user.userId,
            },
        })

        await tx.attendancePunch.updateMany({
            where: {
                employeeId: record.employeeId,
                attendanceDate: record.attendanceDate,
                status: { in: [AttendanceApprovalStatus.APPROVED, AttendanceApprovalStatus.PENDING] },
            },
            data: {
                status: AttendanceApprovalStatus.DISCARDED,
                actionById: user.userId,
                actionAt: new Date(),
                actionRemarks: `Attendance deleted: ${payload.reason}`,
            },
        })

        await tx.dailyAttendance.delete({ where: { id } });
    })

    return { message: "Attendance deleted successfully" };
}

const getDeletions = async (user: IRequestUser, query: { companyId?: string; fromDate?: string; toDate?: string }) => {
    const { from, to } = resolveDateRange(await tenantUtils.companyTimeZone(user, query.companyId), query.fromDate, query.toDate);

    return prisma.attendanceDeletion.findMany({
        where: {
            ...tenantUtils.companyScope(user, query.companyId),
            attendanceDate: { gte: dateTimeUtils.toDbDate(from), lte: dateTimeUtils.toDbDate(to) },
        },
        include: { employee: { select: employeeBrief } },
        orderBy: { createdAt: "desc" },
    })
}

// ───────────── Dashboard ─────────────

/**
 * DSH-2: today's list with flag counts. "Today" is each employee's branch-local date.
 * Employees with no record yet get a provisional flag from the calendar:
 * W (weekend) / H (holiday) / A (no punch yet).
 */
const getTodayAttendance = async (user: IRequestUser, query: { companyId?: string; branchId?: string; departmentId?: string }) => {
    const employees = await prisma.employee.findMany({
        where: {
            ...employeeAccess.employeeScope(user, query.companyId),
            isDeleted: false,
            jobStatus: { in: IN_SERVICE_STATUSES },
            ...(query.branchId && { branchId: query.branchId }),
            ...(query.departmentId && { departmentId: query.departmentId }),
        },
        select: {
            ...employeeBrief,
            companyId: true,
            branchId: true,
            departmentId: true,
            joinDate: true,
            branch: { select: { id: true, name: true, timeZone: true } },
            company: { select: { timeZone: true } },
        },
        orderBy: { employeeCode: "asc" },
    })

    const officeToday = dateTimeUtils.todayIn(await tenantUtils.companyTimeZone(user, query.companyId));

    const withToday = employees
        .map((e) => {
            const timeZone = dateTimeUtils.timeZoneOf(e);
            return { employee: e, timeZone, today: dateTimeUtils.todayIn(timeZone) };
        })
        .filter(({ employee, today }) => dateTimeUtils.fromDbDate(employee.joinDate) <= today);

    const todays = [...new Set(withToday.map((e) => e.today))];
    const minDay = todays.length ? todays.reduce((a, b) => (a < b ? a : b)) : officeToday;
    const maxDay = todays.length ? todays.reduce((a, b) => (a > b ? a : b)) : minDay;

    const [records, calendars] = await Promise.all([
        prisma.dailyAttendance.findMany({
            where: {
                employeeId: { in: withToday.map((e) => e.employee.id) },
                attendanceDate: { in: todays.map(dateTimeUtils.toDbDate) },
            },
        }),
        Promise.all([...new Set(withToday.map((e) => e.employee.companyId))].map(async (companyId) =>
            [companyId, await attendanceEngine.loadCompanyCalendar(companyId, minDay, maxDay)] as const)),
    ]);

    const recordByKey = new Map(records.map((r) => [`${r.employeeId}|${dateTimeUtils.fromDbDate(r.attendanceDate)}`, r]));
    const calendarByCompany = new Map(calendars);

    const flagCounts: Record<string, number> = {};

    const data = withToday.map(({ employee, timeZone, today }) => {
        const attendance = recordByKey.get(`${employee.id}|${today}`) ?? null;
        const flag = attendance?.flag
            ?? attendanceEngine.previewFlag(calendarByCompany.get(employee.companyId)!, employee, today, timeZone);

        flagCounts[flag] = (flagCounts[flag] ?? 0) + 1;

        const brief = {
            id: employee.id,
            employeeCode: employee.employeeCode,
            firstName: employee.firstName,
            lastName: employee.lastName,
            branch: employee.branch ? { id: employee.branch.id, name: employee.branch.name } : null,
            department: employee.department,
            designation: employee.designation,
        };

        return { employee: brief, date: today, flag, isProvisional: attendance === null, attendance };
    })

    return { date: officeToday, total: data.length, flagCounts, data };
}

/** DSH-3: flag counts per date for the attendance summary chart. */
const getAttendanceSummary = async (user: IRequestUser, query: { companyId?: string; fromDate?: string; toDate?: string; branchId?: string; departmentId?: string }) => {
    const { from, to } = resolveDateRange(await tenantUtils.companyTimeZone(user, query.companyId), query.fromDate, query.toDate);

    const groups = await prisma.dailyAttendance.groupBy({
        by: ["attendanceDate", "flag"],
        where: {
            attendanceDate: { gte: dateTimeUtils.toDbDate(from), lte: dateTimeUtils.toDbDate(to) },
            employee: {
                ...employeeAccess.employeeScope(user, query.companyId),
                isDeleted: false,
                ...(query.branchId && { branchId: query.branchId }),
                ...(query.departmentId && { departmentId: query.departmentId }),
            },
        },
        _count: { _all: true },
    })

    const byDate = new Map<string, Record<string, number>>();

    for (const date of dateTimeUtils.eachDate(from, to)) {
        byDate.set(date, {});
    }

    for (const g of groups) {
        const date = dateTimeUtils.fromDbDate(g.attendanceDate);
        byDate.get(date)![g.flag] = g._count._all;
    }

    return {
        fromDate: from,
        toDate: to,
        data: [...byDate.entries()].map(([date, flags]) => ({ date, flags })),
    };
}

/** Dashboard "Attendance Missed": in-time without out-time. */
const getMissedAttendance = async (user: IRequestUser, query: { companyId?: string; fromDate?: string; toDate?: string; branchId?: string; departmentId?: string }) => {
    const { from, to } = resolveDateRange(await tenantUtils.companyTimeZone(user, query.companyId), query.fromDate, query.toDate);

    return prisma.dailyAttendance.findMany({
        where: {
            isMissedOut: true,
            attendanceDate: { gte: dateTimeUtils.toDbDate(from), lte: dateTimeUtils.toDbDate(to) },
            employee: {
                ...employeeAccess.employeeScope(user, query.companyId),
                isDeleted: false,
                ...(query.branchId && { branchId: query.branchId }),
                ...(query.departmentId && { departmentId: query.departmentId }),
            },
        },
        include: { employee: { select: employeeBrief } },
        orderBy: { attendanceDate: "desc" },
    })
}

// ───────────── Processing ─────────────

/**
 * (Re)compute daily records for a date range — run after changing policies, holidays or
 * mappings, and nightly so absentees get an "A" row.
 */
const processAttendance = async (payload: IProcessAttendancePayload, user: IRequestUser) => {
    const companyId = tenantUtils.resolveCompanyId(user, payload.companyId);
    const { from, to } = resolveDateRange(await tenantUtils.companyTimeZone(user, payload.companyId), payload.fromDate, payload.toDate, MAX_PROCESS_RANGE_DAYS);

    const employees = await prisma.employee.findMany({
        where: {
            companyId,
            isDeleted: false,
            // in service, or left during the range (their earlier days still count)
            OR: [
                { jobStatus: { in: IN_SERVICE_STATUSES } },
                { separationDate: { gte: dateTimeUtils.toDbDate(from) } },
            ],
            ...(payload.employeeId && { id: payload.employeeId }),
            ...(payload.branchId && { branchId: payload.branchId }),
            ...(payload.departmentId && { departmentId: payload.departmentId }),
        },
        select: { id: true },
    })

    // policies + holidays are loaded once for the whole company and range
    const calendar = await attendanceEngine.loadCompanyCalendar(companyId, from, to);
    let processed = 0;

    for (let i = 0; i < employees.length; i += PROCESS_BATCH_SIZE) {
        const batch = employees.slice(i, i + PROCESS_BATCH_SIZE);
        const results = await Promise.all(batch.map((e) => attendanceEngine.computeRange(e.id, from, to, {}, calendar)));
        processed += results.reduce((sum, records) => sum + records.length, 0);
    }

    return { fromDate: from, toDate: to, employees: employees.length, recordsProcessed: processed };
}

// ───────────── Approvals (out-of-zone punches) ─────────────

const getApprovals = async (user: IRequestUser, query: IApprovalQuery) => {
    const { from, to } = resolveDateRange(await tenantUtils.companyTimeZone(user, query.companyId), query.fromDate, query.toDate);
    const { page, limit, skip } = paginationUtils.calculatePagination({ page: query.page, limit: query.limit });

    const where: Prisma.AttendancePunchWhereInput = {
        status: query.status ?? AttendanceApprovalStatus.PENDING,
        source: PunchSource.APP,
        attendanceDate: { gte: dateTimeUtils.toDbDate(from), lte: dateTimeUtils.toDbDate(to) },
        employee: { ...employeeAccess.employeeScope(user, query.companyId), isDeleted: false },
    };

    const [data, total] = await Promise.all([
        prisma.attendancePunch.findMany({
            where,
            skip,
            take: limit,
            include: {
                employee: { select: employeeBrief },
                hotspot: { select: { id: true, name: true, latitude: true, longitude: true, approvalRadius: true } },
            },
            orderBy: { punchTime: "desc" },
        }),
        prisma.attendancePunch.count({ where }),
    ]);

    return { meta: { page, limit, total, totalPages: Math.ceil(total / limit) }, data };
}

const decideApproval = async (id: string, payload: IDecideApprovalPayload, user: IRequestUser) => {
    const punchRecord = await prisma.attendancePunch.findFirst({
        where: { id, employee: { ...employeeAccess.employeeScope(user), isDeleted: false } },
        include: { employee: { select: { id: true, userId: true, companyId: true, supervisorId: true } } },
    })

    if (!punchRecord) {
        throw new AppError(status.NOT_FOUND, "Punch not found");
    }

    if (punchRecord.status !== AttendanceApprovalStatus.PENDING) {
        throw new AppError(status.BAD_REQUEST, `Punch is already ${punchRecord.status.toLowerCase()}`);
    }

    await employeeAccess.assertCanManageEmployee(user, punchRecord.employee);

    // guarded update: only one approver can win if two act at the same time
    const { count } = await prisma.attendancePunch.updateMany({
        where: { id, status: AttendanceApprovalStatus.PENDING },
        data: {
            status: payload.status,
            actionById: user.userId,
            actionAt: new Date(),
            actionRemarks: payload.remarks,
        },
    })

    if (count === 0) {
        throw new AppError(status.CONFLICT, "This punch was already decided by someone else");
    }

    const updated = await prisma.attendancePunch.findUniqueOrThrow({ where: { id } });

    const dailyAttendance = payload.status === AttendanceApprovalStatus.APPROVED
        ? await attendanceEngine.computeDailyAttendance(punchRecord.employeeId, dateTimeUtils.fromDbDate(punchRecord.attendanceDate))
        : null;

    return { punch: updated, dailyAttendance };
}

// ───────────── Configuration ─────────────

const getConfiguration = async (user: IRequestUser, companyId?: string) =>
    getConfigurationForCompany(tenantUtils.resolveCompanyId(user, companyId));

const updateConfiguration = async (payload: IUpdateAttendanceConfigurationPayload, user: IRequestUser) => {
    const { companyId: payloadCompanyId, ...data } = payload;
    const companyId = tenantUtils.resolveCompanyId(user, payloadCompanyId);

    return prisma.attendanceConfiguration.upsert({
        where: { companyId },
        create: { companyId, ...data },
        update: data,
    })
}

export const AttendanceService = {
    getConfigurationForCompany,
    resolveDateRange,
    punch,
    getMyToday,
    getMyAttendance,
    getMyAttendanceByDate,
    getDailyAttendance,
    getDailyAttendanceById,
    createDailyAttendance,
    updateDailyAttendance,
    deleteDailyAttendance,
    getDeletions,
    getTodayAttendance,
    getAttendanceSummary,
    getMissedAttendance,
    processAttendance,
    getApprovals,
    decideApproval,
    getConfiguration,
    updateConfiguration,
}
