import status from "http-status";
import { RequestStatus } from "../../../generated/prisma/enums";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { permissionScope } from "../../utils/permissions";
import { tenantUtils } from "../../utils/tenant";
import { ICreateLeaveTypePayload, ILeaveTypeQuery, IUpdateLeaveTypePayload } from "./leaveType.interface";

const createLeaveType = async (payload: ICreateLeaveTypePayload, user: IRequestUser) => {
    const { companyId: requestedCompanyId, ...data } = payload;
    const companyId = tenantUtils.resolveCompanyId(user, requestedCompanyId);

    return prisma.leaveType.create({ data: { ...data, companyId } });
}

// employees only see active types (the apply screen); managers may ask for inactive ones too
const getAllLeaveTypes = async (user: IRequestUser, query: ILeaveTypeQuery) => {
    const showInactive = permissionScope(user, "leave.settings.inactive") && query.includeInactive;

    return prisma.leaveType.findMany({
        where: {
            ...tenantUtils.companyScope(user, query.companyId),
            isDeleted: false,
            ...(!showInactive && { isActive: true }),
        },
        orderBy: { name: "asc" },
    })
}

const getLeaveTypeById = async (id: string, user: IRequestUser) => {
    const leaveType = await prisma.leaveType.findFirst({
        where: { id, ...tenantUtils.companyScope(user), isDeleted: false },
    })

    if (!leaveType) {
        throw new AppError(status.NOT_FOUND, "Leave type not found");
    }

    return leaveType;
}

const updateLeaveType = async (id: string, payload: IUpdateLeaveTypePayload, user: IRequestUser) => {
    await getLeaveTypeById(id, user);

    return prisma.leaveType.update({ where: { id }, data: payload });
}

// soft delete; blocked while applications are still waiting for a decision
const deleteLeaveType = async (id: string, user: IRequestUser) => {
    await getLeaveTypeById(id, user);

    const pending = await prisma.leaveApplication.count({ where: { leaveTypeId: id, status: RequestStatus.PENDING } });

    if (pending > 0) {
        throw new AppError(status.CONFLICT, `This leave type has ${pending} pending application(s). Decide them first.`);
    }

    return prisma.leaveType.update({
        where: { id },
        data: { isDeleted: true, isActive: false, deletedAt: new Date() },
    })
}

export const LeaveTypeService = {
    createLeaveType,
    getAllLeaveTypes,
    getLeaveTypeById,
    updateLeaveType,
    deleteLeaveType,
}
