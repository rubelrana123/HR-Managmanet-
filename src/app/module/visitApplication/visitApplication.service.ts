/**
 * Visit applications (reference LV-2): an employee applies in advance for whole days at a client
 * or site; their supervisor / HR approves. Approved days get attendance flag V instead of A, and
 * approving (or a later change) recomputes the past / current days right away, like leave.
 */
import status from "http-status";
import { Prisma } from "../../../generated/prisma/client";
import { DayType, RequestStatus } from "../../../generated/prisma/enums";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { dateTimeUtils } from "../../utils/dateTime";
import { employeeAccess } from "../../utils/employeeAccess";
import { paginationUtils } from "../../utils/pagination";
import { IN_SERVICE_STATUSES, attendanceEngine } from "../attendance/attendance.engine";
import { leaveCalendar } from "../leave/leave.calendar";

const ACTIVE = [RequestStatus.PENDING, RequestStatus.APPROVED];

export interface IApplyVisitPayload {
    fromDate: string;
    toDate: string;
    clientName: string;
    purpose: string;
    /** HR / admin applying on an employee's behalf; omitted = the logged-in user */
    employeeId?: string;
}

export interface IDecideVisitPayload {
    status: typeof RequestStatus.APPROVED | typeof RequestStatus.REJECTED;
    remarks?: string;
}

const employeeBrief = {
    id: true,
    employeeCode: true,
    firstName: true,
    lastName: true,
    profilePhoto: true,
    department: { select: { id: true, name: true } },
    designation: { select: { id: true, name: true } },
} satisfies Prisma.EmployeeSelect;

type PlanEmployee = { id: string; companyId: string; branchId: string | null; departmentId: string | null; joinDate: Date; separationDate: Date | null };

/** Validate dates and count working days (weekends / holidays are not visit days). */
const planVisit = async (employee: PlanEmployee, fromDate: string, toDate: string, excludeId?: string) => {
    if (toDate < fromDate) {
        throw new AppError(status.BAD_REQUEST, "To date must be on or after from date");
    }
    // longest visit and same-day visits come from the company's leave process policy
    const policy = await leaveCalendar.getProcessPolicy(employee.companyId);

    if (dateTimeUtils.diffInDays(fromDate, toDate) + 1 > policy.maxVisitDays) {
        throw new AppError(status.BAD_REQUEST, `One application can cover at most ${policy.maxVisitDays} days`);
    }
    if (fromDate < dateTimeUtils.fromDbDate(employee.joinDate)) {
        throw new AppError(status.BAD_REQUEST, "A visit cannot start before the joining date");
    }
    if (employee.separationDate && toDate > dateTimeUtils.fromDbDate(employee.separationDate)) {
        throw new AppError(status.BAD_REQUEST, "A visit cannot end after the separation date");
    }

    const calendar = await attendanceEngine.loadCompanyCalendar(employee.companyId, fromDate, toDate);
    const dayCount = dateTimeUtils.eachDate(fromDate, toDate).filter((date) => {
        if (attendanceEngine.pickHoliday(calendar.holidays, employee, date)) return false;
        const policy = attendanceEngine.pickPolicy(calendar.mappings, employee, date);
        const day = policy?.days.find((d) => d.weekday === dateTimeUtils.weekdayOf(date));
        return day?.dayType !== DayType.WEEKEND;
    }).length;

    if (dayCount === 0) {
        throw new AppError(status.BAD_REQUEST, "The selected dates are all weekends or holidays");
    }

    const range = { fromDate: { lte: dateTimeUtils.toDbDate(toDate) }, toDate: { gte: dateTimeUtils.toDbDate(fromDate) } };
    const [visit, leave] = await Promise.all([
        prisma.visitApplication.findFirst({
            where: { employeeId: employee.id, status: { in: ACTIVE }, ...range, ...(excludeId && { id: { not: excludeId } }) },
        }),
        prisma.leaveApplication.findFirst({ where: { employeeId: employee.id, status: { in: ACTIVE }, ...range } }),
    ]);

    if (visit && !policy.allowMultipleVisitsSameDate) {
        throw new AppError(status.CONFLICT, `You already have a ${visit.status.toLowerCase()} visit from ${dateTimeUtils.fromDbDate(visit.fromDate)} to ${dateTimeUtils.fromDbDate(visit.toDate)}`);
    }
    if (leave) {
        throw new AppError(status.CONFLICT, `These dates overlap your ${leave.status.toLowerCase()} leave from ${dateTimeUtils.fromDbDate(leave.fromDate)} to ${dateTimeUtils.fromDbDate(leave.toDate)}`);
    }

    return { dayCount };
}

/** Recompute attendance for the past / current days of an application (V on or off). */
const recompute = async (employeeId: string, fromDate: Date, toDate: Date) => {
    const employee = await attendanceEngine.loadEmployee(employeeId);
    if (!employee) return 0;
    const today = dateTimeUtils.todayIn(attendanceEngine.getTimeZone(employee));
    const from = dateTimeUtils.fromDbDate(fromDate);
    const to = dateTimeUtils.fromDbDate(toDate);
    if (from > today) return 0;
    const records = await attendanceEngine.computeRange(employee.id, from, to < today ? to : today);
    return records.length;
}

// ───────────── employee ─────────────

const applyVisit = async (user: IRequestUser, payload: IApplyVisitPayload) => {
    const employee = await employeeAccess.getApplicant(user, payload.employeeId, "visits.applyFor");
    if (!IN_SERVICE_STATUSES.includes(employee.jobStatus)) {
        throw new AppError(status.FORBIDDEN, "Only in-service employees can apply for a visit");
    }

    const { dayCount } = await planVisit(employee, payload.fromDate, payload.toDate);

    // per-company serial number (retry once if two applications race for the same number)
    for (let attempt = 0; ; attempt++) {
        const last = await prisma.visitApplication.findFirst({
            where: { companyId: employee.companyId },
            orderBy: { serialNo: "desc" },
            select: { serialNo: true },
        });
        try {
            return await prisma.visitApplication.create({
                data: {
                    companyId: employee.companyId,
                    employeeId: employee.id,
                    serialNo: (last?.serialNo ?? 0) + 1,
                    fromDate: dateTimeUtils.toDbDate(payload.fromDate),
                    toDate: dateTimeUtils.toDbDate(payload.toDate),
                    dayCount,
                    clientName: payload.clientName,
                    purpose: payload.purpose,
                },
            });
        } catch (error) {
            const unique = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
            if (!unique || attempt > 0) throw error;
        }
    }
}

const getMyVisits = async (user: IRequestUser, query: { status?: RequestStatus; year?: string }) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);
    const year = query.year ? Number(query.year) : null;

    return prisma.visitApplication.findMany({
        where: {
            employeeId: employee.id,
            ...(query.status && { status: query.status }),
            ...(year && { fromDate: { gte: dateTimeUtils.toDbDate(`${year}-01-01`), lte: dateTimeUtils.toDbDate(`${year}-12-31`) } }),
        },
        orderBy: [{ fromDate: "desc" }, { createdAt: "desc" }],
    })
}

/** Requester may cancel while pending. */
const cancelVisit = async (id: string, user: IRequestUser) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);
    const { count } = await prisma.visitApplication.updateMany({
        where: { id, employeeId: employee.id, status: RequestStatus.PENDING },
        data: { status: RequestStatus.CANCELLED, actionById: user.userId, actionAt: new Date() },
    })

    if (count === 0) {
        const exists = await prisma.visitApplication.findFirst({ where: { id, employeeId: employee.id }, select: { status: true } });
        if (!exists) throw new AppError(status.NOT_FOUND, "Visit application not found");
        throw new AppError(status.BAD_REQUEST, `Only pending applications can be cancelled (this one is ${exists.status.toLowerCase()})`);
    }

    return prisma.visitApplication.findUniqueOrThrow({ where: { id } });
}

// ───────────── approvers (managers / direct supervisor) ─────────────

const getAllVisits = async (user: IRequestUser, query: { status?: RequestStatus; employeeId?: string; companyId?: string; page?: string; limit?: string }) => {
    const { page, limit, skip } = paginationUtils.calculatePagination({ page: query.page, limit: query.limit });
    const where: Prisma.VisitApplicationWhereInput = {
        status: query.status ?? RequestStatus.PENDING,
        employee: { ...employeeAccess.employeeScope(user, query.companyId), isDeleted: false },
        ...(query.employeeId && { employeeId: query.employeeId }),
    };

    const [data, total] = await Promise.all([
        prisma.visitApplication.findMany({
            where,
            skip,
            take: limit,
            include: { employee: { select: employeeBrief } },
            orderBy: [{ createdAt: "desc" }],
        }),
        prisma.visitApplication.count({ where }),
    ]);

    return { meta: { page, limit, total, totalPages: Math.ceil(total / limit) }, data };
}

const decideVisit = async (id: string, payload: IDecideVisitPayload, user: IRequestUser) => {
    const application = await prisma.visitApplication.findFirst({
        where: { id, employee: { ...employeeAccess.employeeScope(user), isDeleted: false } },
        include: { employee: true },
    })

    if (!application) {
        throw new AppError(status.NOT_FOUND, "Visit application not found");
    }
    if (application.employee.userId === user.userId) {
        throw new AppError(status.FORBIDDEN, "You cannot approve or reject your own visit");
    }
    if (application.status !== RequestStatus.PENDING) {
        throw new AppError(status.BAD_REQUEST, `Visit application is already ${application.status.toLowerCase()}`);
    }

    await employeeAccess.assertCanManageEmployee(user, application.employee);

    let dayCount = application.dayCount;
    if (payload.status === RequestStatus.APPROVED) {
        // holidays or a newer leave may have changed since the employee applied
        const plan = await planVisit(
            application.employee,
            dateTimeUtils.fromDbDate(application.fromDate),
            dateTimeUtils.fromDbDate(application.toDate),
            application.id,
        );
        dayCount = plan.dayCount;
    }

    // the status guard lets only one approver win
    const { count } = await prisma.visitApplication.updateMany({
        where: { id, status: RequestStatus.PENDING },
        data: { status: payload.status, dayCount, actionById: user.userId, actionAt: new Date(), actionRemarks: payload.remarks },
    })
    if (count === 0) {
        throw new AppError(status.CONFLICT, "This visit application was already decided or cancelled");
    }

    const recomputedDays = payload.status === RequestStatus.APPROVED
        ? await recompute(application.employeeId, application.fromDate, application.toDate)
        : 0;

    const visit = await prisma.visitApplication.findUniqueOrThrow({
        where: { id },
        include: { employee: { select: employeeBrief } },
    })

    return { visit, recomputedDays };
}

export const VisitApplicationService = {
    applyVisit,
    getMyVisits,
    cancelVisit,
    getAllVisits,
    decideVisit,
}
