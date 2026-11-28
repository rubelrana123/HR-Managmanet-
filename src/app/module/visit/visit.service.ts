import status from "http-status";
import { Prisma } from "../../../generated/prisma/client";
import { VisitStatus } from "../../../generated/prisma/enums";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { dateTimeUtils } from "../../utils/dateTime";
import { employeeAccess } from "../../utils/employeeAccess";
import { haversineDistance } from "../../utils/geo";
import { tenantUtils } from "../../utils/tenant";
import { TrackingService } from "../tracking/tracking.service";

export interface IStartVisitPayload {
    clientName: string;
    purpose?: string;
    latitude: number;
    longitude: number;
    address?: string;
}

export interface IEndVisitPayload {
    notes?: string;
    latitude: number;
    longitude: number;
    address?: string;
}

const employeeBrief = {
    select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        profilePhoto: true,
        designation: { select: { name: true } },
        department: { select: { name: true } },
    },
} as const;

/** Distance to the nearest active office zone of the company. */
const distanceFromOffice = async (companyId: string, latitude: number, longitude: number) => {
    const zones = await prisma.hotspot.findMany({
        where: { companyId, isActive: true, isDeleted: false },
        select: { latitude: true, longitude: true },
    });
    if (zones.length === 0) return null;
    return Math.min(...zones.map((z) => haversineDistance(latitude, longitude, z.latitude, z.longitude)));
}

// ───────────── employee ─────────────

/** Start a field visit. Only while checked in, and one visit at a time. */
const startVisit = async (user: IRequestUser, payload: IStartVisitPayload) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);

    if (!(await TrackingService.isOnDuty(employee.id))) {
        throw new AppError(status.BAD_REQUEST, "Check in for the day first, then start the field visit");
    }

    const ongoing = await prisma.fieldVisit.findFirst({ where: { employeeId: employee.id, status: VisitStatus.ONGOING } });
    if (ongoing) {
        throw new AppError(status.CONFLICT, `You are already on a visit to ${ongoing.clientName}. End it first.`);
    }

    const now = new Date();
    const timeZone = dateTimeUtils.timeZoneOf(employee);

    return prisma.fieldVisit.create({
        data: {
            companyId: employee.companyId,
            employeeId: employee.id,
            visitDate: dateTimeUtils.toDbDate(dateTimeUtils.getZonedParts(now, timeZone).dateStr),
            clientName: payload.clientName,
            purpose: payload.purpose,
            startedAt: now,
            startLatitude: payload.latitude,
            startLongitude: payload.longitude,
            startAddress: payload.address,
            startDistanceMeters: await distanceFromOffice(employee.companyId, payload.latitude, payload.longitude),
        },
    })
}

/** End my ongoing visit. */
const endVisit = async (user: IRequestUser, payload: IEndVisitPayload) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);
    const visit = await prisma.fieldVisit.findFirst({ where: { employeeId: employee.id, status: VisitStatus.ONGOING } });

    if (!visit) {
        throw new AppError(status.NOT_FOUND, "You have no visit in progress");
    }

    return prisma.fieldVisit.update({
        where: { id: visit.id },
        data: {
            status: VisitStatus.COMPLETED,
            notes: payload.notes,
            endedAt: new Date(),
            endLatitude: payload.latitude,
            endLongitude: payload.longitude,
            endAddress: payload.address,
        },
    })
}

/**
 * Called when the employee checks out: a visit still running ends at the check-out time and place,
 * so a forgotten "End visit" never runs overnight.
 */
const endOngoingAtCheckout = async (
    employeeId: string,
    at: Date,
    position: { latitude: number; longitude: number; address?: string | null },
) => {
    await prisma.fieldVisit.updateMany({
        where: { employeeId, status: VisitStatus.ONGOING },
        data: {
            status: VisitStatus.COMPLETED,
            endedAt: at,
            endLatitude: position.latitude,
            endLongitude: position.longitude,
            endAddress: position.address ?? null,
            endedByCheckout: true,
        },
    })
}

/** My visits for a day (default today) and the one in progress. */
const getMyVisits = async (user: IRequestUser, query: { date?: string }) => {
    const employee = await employeeAccess.getEmployeeOfUser(user);
    const date = query.date ?? dateTimeUtils.todayIn(dateTimeUtils.timeZoneOf(employee));

    const [visits, ongoing] = await Promise.all([
        prisma.fieldVisit.findMany({
            where: { employeeId: employee.id, visitDate: dateTimeUtils.toDbDate(date) },
            orderBy: { startedAt: "asc" },
        }),
        prisma.fieldVisit.findFirst({ where: { employeeId: employee.id, status: VisitStatus.ONGOING } }),
    ]);

    return { date, ongoing, visits };
}

// ───────────── admin / supervisor ─────────────

/** Visits of the employees I manage for a day (default today in the company time zone). */
const getVisits = async (user: IRequestUser, query: { date?: string; employeeId?: string; companyId?: string }) => {
    const date = query.date ?? dateTimeUtils.todayIn(await tenantUtils.companyTimeZone(user, query.companyId));

    const where: Prisma.FieldVisitWhereInput = {
        visitDate: dateTimeUtils.toDbDate(date),
        ...(query.employeeId && { employeeId: query.employeeId }),
        employee: { ...employeeAccess.employeeScope(user, query.companyId), isDeleted: false },
    };

    const visits = await prisma.fieldVisit.findMany({
        where,
        include: { employee: employeeBrief },
        orderBy: { startedAt: "desc" },
    })

    return {
        date,
        counts: {
            total: visits.length,
            ongoing: visits.filter((v) => v.status === VisitStatus.ONGOING).length,
            employees: new Set(visits.map((v) => v.employeeId)).size,
        },
        visits,
    };
}

export const VisitService = {
    startVisit,
    endVisit,
    endOngoingAtCheckout,
    getMyVisits,
    getVisits,
}
