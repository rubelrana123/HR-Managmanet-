import status from "http-status";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { tenantUtils } from "../../utils/tenant";
import { ICreateBranchPayload, IUpdateBranchPayload } from "./branch.interface";

const createBranch = async (payload: ICreateBranchPayload, user: IRequestUser) => {
    const { companyId: payloadCompanyId, ...data } = payload;
    const companyId = tenantUtils.resolveCompanyId(user, payloadCompanyId);

    const nameExists = await prisma.branch.findUnique({
        where: { companyId_name: { companyId, name: data.name } }
    })

    if (nameExists) {
        throw new AppError(status.CONFLICT, `Branch ${data.name} already exists`);
    }

    // only one head office per company
    if (data.isHeadOffice) {
        await prisma.branch.updateMany({
            where: { companyId, isHeadOffice: true },
            data: { isHeadOffice: false },
        })
    }

    return prisma.branch.create({
        data: { ...data, companyId }
    })
}

const getAllBranches = async (user: IRequestUser, companyId?: string) => {
    return prisma.branch.findMany({
        where: {
            ...tenantUtils.companyScope(user, companyId),
            isDeleted: false,
        },
        include: {
            _count: { select: { employees: true } }
        },
        orderBy: { name: "asc" },
    })
}

const getBranchById = async (id: string, user: IRequestUser) => {
    const branch = await prisma.branch.findFirst({
        where: {
            id,
            ...tenantUtils.companyScope(user),
            isDeleted: false,
        },
        include: {
            _count: { select: { employees: true } }
        }
    })

    if (!branch) {
        throw new AppError(status.NOT_FOUND, "Branch not found");
    }

    return branch;
}

const updateBranch = async (id: string, payload: IUpdateBranchPayload, user: IRequestUser) => {
    const branch = await getBranchById(id, user);

    if (payload.name && payload.name !== branch.name) {
        const nameExists = await prisma.branch.findUnique({
            where: { companyId_name: { companyId: branch.companyId, name: payload.name } }
        })

        if (nameExists) {
            throw new AppError(status.CONFLICT, `Branch ${payload.name} already exists`);
        }
    }

    if (payload.isHeadOffice) {
        await prisma.branch.updateMany({
            where: { companyId: branch.companyId, isHeadOffice: true, NOT: { id } },
            data: { isHeadOffice: false },
        })
    }

    return prisma.branch.update({
        where: { id },
        data: payload,
    })
}

// soft delete — refused while employees are still assigned
const deleteBranch = async (id: string, user: IRequestUser) => {
    const branch = await getBranchById(id, user);

    if (branch._count.employees > 0) {
        throw new AppError(status.BAD_REQUEST, "Branch has employees assigned. Move them before deleting.");
    }

    return prisma.branch.update({
        where: { id },
        data: { isDeleted: true, deletedAt: new Date() },
    })
}

export const BranchService = {
    createBranch,
    getAllBranches,
    getBranchById,
    updateBranch,
    deleteBranch,
}
