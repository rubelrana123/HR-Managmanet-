/**
 * Leave groups (spec LV-4): which leave types an employee gets and how many days per leave year,
 * plus the carry-forward limit used when a leave year is closed and an optional cap per application.
 * An employee belongs to at most one group; without a group the leave types' own yearly days apply.
 */
import status from "http-status";
import { Prisma } from "../../../generated/prisma/client";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { tenantUtils } from "../../utils/tenant";
import { IN_SERVICE_STATUSES } from "../attendance/attendance.engine";
import { IAssignLeaveGroupPayload, ICreateLeaveGroupPayload, IMembersQuery, IUpdateLeaveGroupPayload } from "./leaveGroup.validation";

const groupInclude = {
    types: {
        include: { leaveType: { select: { id: true, name: true, code: true, isUnpaid: true, isActive: true } } },
        orderBy: { leaveType: { name: "asc" } },
    },
    _count: { select: { employees: { where: { isDeleted: false } } } },
} satisfies Prisma.LeaveGroupInclude;

const findGroup = async (id: string, user: IRequestUser) => {
    const group = await prisma.leaveGroup.findFirst({ where: { id, ...tenantUtils.companyScope(user), isDeleted: false }, include: groupInclude });
    if (!group) throw new AppError(status.NOT_FOUND, "Leave group not found");
    return group;
}

/** Every leave type in the list must belong to the company and not be deleted. */
const assertTypes = async (companyId: string, types: { leaveTypeId: string }[]) => {
    if (!types.length) return;
    const found = await prisma.leaveType.count({ where: { companyId, isDeleted: false, id: { in: types.map((t) => t.leaveTypeId) } } });
    if (found !== types.length) throw new AppError(status.BAD_REQUEST, "One or more leave types were not found");
}

const assertUniqueName = async (companyId: string, name: string, excludeId?: string) => {
    const clash = await prisma.leaveGroup.findFirst({
        where: { companyId, isDeleted: false, name: { equals: name, mode: "insensitive" }, ...(excludeId && { id: { not: excludeId } }) },
    })
    if (clash) throw new AppError(status.CONFLICT, `A leave group named "${name}" already exists`);
}

const typeRows = (types: ICreateLeaveGroupPayload["types"]) =>
    types.map((t) => ({
        leaveTypeId: t.leaveTypeId,
        days: t.days,
        maxCarryForward: t.maxCarryForward ?? 0,
        maxDaysPerApplication: t.maxDaysPerApplication ?? null,
    }));

const createLeaveGroup = async (payload: ICreateLeaveGroupPayload, user: IRequestUser) => {
    const companyId = tenantUtils.resolveCompanyId(user, payload.companyId);
    await assertUniqueName(companyId, payload.name);
    await assertTypes(companyId, payload.types);

    return prisma.leaveGroup.create({
        data: {
            companyId,
            name: payload.name,
            description: payload.description ?? null,
            types: { create: typeRows(payload.types) },
        },
        include: groupInclude,
    })
}

const getLeaveGroups = async (user: IRequestUser, companyId?: string) =>
    prisma.leaveGroup.findMany({
        where: { ...tenantUtils.companyScope(user, companyId), isDeleted: false },
        include: groupInclude,
        orderBy: { name: "asc" },
    })

/** `types`, when sent, replaces the group's whole type list. */
const updateLeaveGroup = async (id: string, payload: IUpdateLeaveGroupPayload, user: IRequestUser) => {
    const group = await findGroup(id, user);
    if (payload.name) await assertUniqueName(group.companyId, payload.name, id);
    if (payload.types) await assertTypes(group.companyId, payload.types);

    await prisma.$transaction(async (tx) => {
        await tx.leaveGroup.update({
            where: { id },
            data: {
                ...(payload.name && { name: payload.name }),
                ...(payload.description !== undefined && { description: payload.description }),
            },
        })
        if (payload.types) {
            await tx.leaveGroupType.deleteMany({ where: { leaveGroupId: id } });
            await tx.leaveGroupType.createMany({ data: typeRows(payload.types).map((t) => ({ ...t, leaveGroupId: id })) });
        }
    })

    return findGroup(id, user);
}

/** Soft delete; members fall back to the leave types' default days. */
const deleteLeaveGroup = async (id: string, user: IRequestUser) => {
    await findGroup(id, user);
    await prisma.$transaction([
        prisma.employee.updateMany({ where: { leaveGroupId: id }, data: { leaveGroupId: null } }),
        prisma.leaveGroup.update({ where: { id }, data: { isDeleted: true, deletedAt: new Date() } }),
    ]);
    return { message: "Leave group deleted" };
}

/** Put employees into a group (or take them out with `leaveGroupId: null`). */
const assignLeaveGroup = async (payload: IAssignLeaveGroupPayload, user: IRequestUser) => {
    const scope = tenantUtils.companyScope(user);
    let companyId: string | undefined;

    if (payload.leaveGroupId) {
        const group = await findGroup(payload.leaveGroupId, user);
        companyId = group.companyId;
    }

    const employees = await prisma.employee.findMany({
        where: { id: { in: payload.employeeIds }, ...scope, ...(companyId && { companyId }), isDeleted: false },
        select: { id: true },
    })
    if (employees.length !== payload.employeeIds.length) {
        throw new AppError(status.BAD_REQUEST, "Some employees were not found in this company");
    }

    const { count } = await prisma.employee.updateMany({
        where: { id: { in: payload.employeeIds } },
        data: { leaveGroupId: payload.leaveGroupId },
    })
    return { updated: count };
}

/** Employees with their current leave group (Current Leave Status). */
const getMembers = async (user: IRequestUser, query: IMembersQuery) =>
    prisma.employee.findMany({
        where: {
            ...tenantUtils.companyScope(user, query.companyId),
            isDeleted: false,
            jobStatus: { in: IN_SERVICE_STATUSES },
            ...(query.leaveGroupId === "none" ? { leaveGroupId: null } : query.leaveGroupId ? { leaveGroupId: query.leaveGroupId } : {}),
            ...(query.branchId && { branchId: query.branchId }),
            ...(query.departmentId && { departmentId: query.departmentId }),
        },
        select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            branch: { select: { id: true, name: true } },
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
            leaveGroup: { select: { id: true, name: true } },
        },
        orderBy: { employeeCode: "asc" },
    })

export const LeaveGroupService = {
    createLeaveGroup,
    getLeaveGroups,
    updateLeaveGroup,
    deleteLeaveGroup,
    assignLeaveGroup,
    getMembers,
}
