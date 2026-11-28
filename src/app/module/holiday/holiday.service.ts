import status from "http-status";
import { Prisma } from "../../../generated/prisma/client";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { dateTimeUtils } from "../../utils/dateTime";
import { tenantUtils } from "../../utils/tenant";
import { ICreateHolidayPayload, IHolidayQuery, IHolidayScopeInput, IUpdateHolidayPayload } from "./holiday.interface";

const holidayInclude = {
    scopes: {
        include: {
            branch: { select: { id: true, name: true } },
            department: { select: { id: true, name: true } },
        }
    }
}

const assertScopesBelongToCompany = async (scopes: IHolidayScopeInput[], companyId: string) => {
    for (const scope of scopes) {
        if (scope.branchId) {
            const branch = await prisma.branch.findFirst({ where: { id: scope.branchId, companyId, isDeleted: false } });
            if (!branch) throw new AppError(status.NOT_FOUND, `Branch ${scope.branchId} not found`);
        }
        if (scope.departmentId) {
            const department = await prisma.department.findFirst({ where: { id: scope.departmentId, companyId, isDeleted: false } });
            if (!department) throw new AppError(status.NOT_FOUND, `Department ${scope.departmentId} not found`);
        }
    }
}

const createHoliday = async (payload: ICreateHolidayPayload, user: IRequestUser) => {
    const companyId = tenantUtils.resolveCompanyId(user, payload.companyId);
    const scopes = payload.scopes ?? [];

    await assertScopesBelongToCompany(scopes, companyId);

    return prisma.holiday.create({
        data: {
            companyId,
            description: payload.description,
            fromDate: dateTimeUtils.toDbDate(payload.fromDate),
            toDate: dateTimeUtils.toDbDate(payload.toDate),
            numberOfDays: dateTimeUtils.diffInDays(payload.fromDate, payload.toDate) + 1,
            scopes: { create: scopes.map((s) => ({ branchId: s.branchId ?? null, departmentId: s.departmentId ?? null })) },
        },
        include: holidayInclude,
    })
}

const getAllHolidays = async (user: IRequestUser, query: IHolidayQuery) => {
    const where: Prisma.HolidayWhereInput = {
        ...tenantUtils.companyScope(user, query.companyId),
        isDeleted: false,
    };

    // overlap with [fromDate, toDate] or a calendar year
    const rangeFrom = query.fromDate ?? (query.year ? `${query.year}-01-01` : undefined);
    const rangeTo = query.toDate ?? (query.year ? `${query.year}-12-31` : undefined);

    if (rangeFrom) where.toDate = { gte: dateTimeUtils.toDbDate(rangeFrom) };
    if (rangeTo) where.fromDate = { lte: dateTimeUtils.toDbDate(rangeTo) };

    return prisma.holiday.findMany({
        where,
        include: holidayInclude,
        orderBy: { fromDate: "asc" },
    })
}

const getHolidayById = async (id: string, user: IRequestUser) => {
    const holiday = await prisma.holiday.findFirst({
        where: { id, ...tenantUtils.companyScope(user), isDeleted: false },
        include: holidayInclude,
    })

    if (!holiday) {
        throw new AppError(status.NOT_FOUND, "Holiday not found");
    }

    return holiday;
}

const updateHoliday = async (id: string, payload: IUpdateHolidayPayload, user: IRequestUser) => {
    const holiday = await getHolidayById(id, user);

    const fromDate = payload.fromDate ?? dateTimeUtils.fromDbDate(holiday.fromDate);
    const toDate = payload.toDate ?? dateTimeUtils.fromDbDate(holiday.toDate);

    if (toDate < fromDate) {
        throw new AppError(status.BAD_REQUEST, "To date must be on or after from date");
    }

    if (payload.scopes) {
        await assertScopesBelongToCompany(payload.scopes, holiday.companyId);
    }

    await prisma.$transaction(async (tx) => {
        await tx.holiday.update({
            where: { id },
            data: {
                ...(payload.description && { description: payload.description }),
                fromDate: dateTimeUtils.toDbDate(fromDate),
                toDate: dateTimeUtils.toDbDate(toDate),
                numberOfDays: dateTimeUtils.diffInDays(fromDate, toDate) + 1,
            },
        })

        if (payload.scopes) {
            await tx.holidayScope.deleteMany({ where: { holidayId: id } });
            await tx.holidayScope.createMany({
                data: payload.scopes.map((s) => ({ holidayId: id, branchId: s.branchId ?? null, departmentId: s.departmentId ?? null })),
            });
        }
    })

    return getHolidayById(id, user);
}

const deleteHoliday = async (id: string, user: IRequestUser) => {
    await getHolidayById(id, user);

    return prisma.holiday.update({
        where: { id },
        data: { isDeleted: true, deletedAt: new Date() },
    })
}

export const HolidayService = {
    createHoliday,
    getAllHolidays,
    getHolidayById,
    updateHoliday,
    deleteHoliday,
}
