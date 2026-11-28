import status from "http-status";
import { Prisma } from "../../../generated/prisma/client";
import { RequestStatus } from "../../../generated/prisma/enums";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { dateTimeUtils } from "../../utils/dateTime";
import { employeeAccess } from "../../utils/employeeAccess";
import { paginationUtils } from "../../utils/pagination";
import { tenantUtils } from "../../utils/tenant";
import { attendanceEngine } from "../attendance/attendance.engine";
import { AttendanceService } from "../attendance/attendance.service";
import { ICreateReconciliationPayload, IDecideReconciliationPayload, IReconciliationQuery } from "./attendanceReconciliation.interface";

const employeeBrief = {
    id: true,
    employeeCode: true,
    firstName: true,
    lastName: true,
    department: { select: { id: true, name: true } },
} satisfies Prisma.EmployeeSelect;

// requests counted per calendar month of the attendance date (rejected / cancelled don't count)
const countUsedInMonth = (employeeId: string, dateStr: string) => {
    const monthStart = `${dateStr.slice(0, 7)}-01`;
    // the 1st + 31 days always lands in the next month
    const nextMonthStart = `${dateTimeUtils.addDays(monthStart, 31).slice(0, 7)}-01`;

    return prisma.attendanceReconciliation.count({
        where: {
            employeeId,
            attendanceDate: { gte: dateTimeUtils.toDbDate(monthStart), lt: dateTimeUtils.toDbDate(nextMonthStart) },
            status: { in: [RequestStatus.PENDING, RequestStatus.APPROVED] },
        },
    })
}

/**
 * App "apply" screen: which dates can be requested and how many requests are left
 * in the month of `date` (default: today).
 */
const getMyEligibility = async (user: IRequestUser, date?: string) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);
    const config = await AttendanceService.getConfigurationForCompany(employee.companyId);

    const today = dateTimeUtils.todayIn(attendanceEngine.getTimeZone(employee));
    const joined = dateTimeUtils.fromDbDate(employee.joinDate);
    const backLimit = dateTimeUtils.addDays(today, -config.reconciliationDaysBack);
    const earliestDate = backLimit < joined ? joined : backLimit;

    const forDate = date ?? today;
    const usedThisMonth = await countUsedInMonth(employee.id, forDate);

    const pendingDates = await prisma.attendanceReconciliation.findMany({
        where: { employeeId: employee.id, status: RequestStatus.PENDING },
        select: { attendanceDate: true },
    })

    return {
        earliestDate,
        latestDate: today,
        reconciliationDaysBack: config.reconciliationDaysBack,
        month: forDate.slice(0, 7),
        maxPerMonth: config.reconciliationMaxPerMonth,
        usedThisMonth,
        remainingThisMonth: Math.max(0, config.reconciliationMaxPerMonth - usedThisMonth),
        pendingDates: pendingDates.map((p) => dateTimeUtils.fromDbDate(p.attendanceDate)),
    };
}

/**
 * ATT-7: employee applies for a correction of their own day.
 * Limited by `reconciliationDaysBack` and `reconciliationMaxPerMonth` (attendance configuration).
 */
const createReconciliation = async (payload: ICreateReconciliationPayload, user: IRequestUser) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);
    const config = await AttendanceService.getConfigurationForCompany(employee.companyId);

    const today = dateTimeUtils.todayIn(attendanceEngine.getTimeZone(employee));
    const daysBack = dateTimeUtils.diffInDays(payload.attendanceDate, today);

    if (daysBack < 0) {
        throw new AppError(status.BAD_REQUEST, "You cannot reconcile a future date");
    }

    if (daysBack > config.reconciliationDaysBack) {
        throw new AppError(status.BAD_REQUEST, `Reconciliation is allowed only for the last ${config.reconciliationDaysBack} days`);
    }

    if (payload.attendanceDate < dateTimeUtils.fromDbDate(employee.joinDate)) {
        throw new AppError(status.BAD_REQUEST, "Date is before your joining date");
    }

    const attendanceDate = dateTimeUtils.toDbDate(payload.attendanceDate);

    const pendingSameDay = await prisma.attendanceReconciliation.findFirst({
        where: { employeeId: employee.id, attendanceDate, status: RequestStatus.PENDING },
    })

    if (pendingSameDay) {
        throw new AppError(status.CONFLICT, "You already have a pending reconciliation for this date");
    }

    const usedThisMonth = await countUsedInMonth(employee.id, payload.attendanceDate);

    if (usedThisMonth >= config.reconciliationMaxPerMonth) {
        throw new AppError(status.BAD_REQUEST, `You can apply at most ${config.reconciliationMaxPerMonth} reconciliations per month`);
    }

    return prisma.attendanceReconciliation.create({
        data: {
            companyId: employee.companyId,
            employeeId: employee.id,
            attendanceDate,
            requestedInTime: payload.requestedInTime,
            requestedOutTime: payload.requestedOutTime,
            reason: payload.reason,
        },
    })
}

const getMyReconciliations = async (user: IRequestUser, query: IReconciliationQuery) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);

    return prisma.attendanceReconciliation.findMany({
        where: {
            employeeId: employee.id,
            ...(query.status && { status: query.status }),
        },
        orderBy: { createdAt: "desc" },
    })
}

const getAllReconciliations = async (user: IRequestUser, query: IReconciliationQuery) => {
    const { from, to } = AttendanceService.resolveDateRange(await tenantUtils.companyTimeZone(user, query.companyId), query.fromDate, query.toDate);
    const { page, limit, skip } = paginationUtils.calculatePagination({ page: query.page, limit: query.limit });

    const where: Prisma.AttendanceReconciliationWhereInput = {
        status: query.status ?? RequestStatus.PENDING,
        attendanceDate: { gte: dateTimeUtils.toDbDate(from), lte: dateTimeUtils.toDbDate(to) },
        ...(query.employeeId && { employeeId: query.employeeId }),
        employee: { ...employeeAccess.employeeScope(user, query.companyId), isDeleted: false },
    };

    const [data, total] = await Promise.all([
        prisma.attendanceReconciliation.findMany({
            where,
            skip,
            take: limit,
            include: { employee: { select: employeeBrief } },
            orderBy: { createdAt: "desc" },
        }),
        prisma.attendanceReconciliation.count({ where }),
    ]);

    return { meta: { page, limit, total, totalPages: Math.ceil(total / limit) }, data };
}

const getReconciliationById = async (id: string, user: IRequestUser) => {
    const me = await prisma.employee.findFirst({ where: { userId: user.userId }, select: { id: true } });

    const reconciliation = await prisma.attendanceReconciliation.findFirst({
        where: {
            id,
            OR: [
                { employee: { ...employeeAccess.employeeScope(user), isDeleted: false } },
                ...(me ? [{ employeeId: me.id }] : []),
            ],
        },
        include: { employee: { select: { ...employeeBrief, userId: true, companyId: true, supervisorId: true } } },
    })

    if (!reconciliation) {
        throw new AppError(status.NOT_FOUND, "Reconciliation not found");
    }

    return reconciliation;
}

// approve → requested times become MANUAL punches and the day is recomputed
const decideReconciliation = async (id: string, payload: IDecideReconciliationPayload, user: IRequestUser) => {
    const reconciliation = await getReconciliationById(id, user);

    if (reconciliation.status !== RequestStatus.PENDING) {
        throw new AppError(status.BAD_REQUEST, `Reconciliation is already ${reconciliation.status.toLowerCase()}`);
    }

    await employeeAccess.assertCanManageEmployee(user, reconciliation.employee);

    const employee = await attendanceEngine.loadEmployee(reconciliation.employeeId);

    if (!employee) {
        throw new AppError(status.NOT_FOUND, "Employee not found");
    }

    const dateStr = dateTimeUtils.fromDbDate(reconciliation.attendanceDate);
    const remarks = `Reconciliation: ${reconciliation.reason}`;

    // status change + punch replacement commit together; the guard lets only one approver win
    const updated = await prisma.$transaction(async (tx) => {
        const { count } = await tx.attendanceReconciliation.updateMany({
            where: { id, status: RequestStatus.PENDING },
            data: {
                status: payload.status,
                actionById: user.userId,
                actionAt: new Date(),
                actionRemarks: payload.remarks,
            },
        })

        if (count === 0) {
            throw new AppError(status.CONFLICT, "This reconciliation was already decided or cancelled");
        }

        if (payload.status === RequestStatus.APPROVED) {
            await attendanceEngine.writeManualPunches(tx, {
                employee,
                dateStr,
                inTime: reconciliation.requestedInTime ?? undefined,
                outTime: reconciliation.requestedOutTime ?? undefined,
                actorUserId: user.userId,
                remarks,
            })
        }

        return tx.attendanceReconciliation.findUniqueOrThrow({ where: { id } });
    })

    const dailyAttendance = payload.status === RequestStatus.APPROVED
        ? await attendanceEngine.computeDailyAttendance(employee.id, dateStr, { isManuallyEdited: true, remarks })
        : null;

    return { reconciliation: updated, dailyAttendance };
}

// requester may cancel while pending (spec 5.6)
const cancelReconciliation = async (id: string, user: IRequestUser) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);

    const reconciliation = await prisma.attendanceReconciliation.findFirst({
        where: { id, employeeId: employee.id },
    })

    if (!reconciliation) {
        throw new AppError(status.NOT_FOUND, "Reconciliation not found");
    }

    if (reconciliation.status !== RequestStatus.PENDING) {
        throw new AppError(status.BAD_REQUEST, "Only pending reconciliations can be cancelled");
    }

    return prisma.attendanceReconciliation.update({
        where: { id },
        data: { status: RequestStatus.CANCELLED, actionById: user.userId, actionAt: new Date() },
    })
}

export const AttendanceReconciliationService = {
    createReconciliation,
    getMyEligibility,
    getMyReconciliations,
    getAllReconciliations,
    getReconciliationById,
    decideReconciliation,
    cancelReconciliation,
}
