import status from "http-status";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { tenantUtils } from "../../utils/tenant";
import { ICreateDesignationPayload, IUpdateDesignationPayload } from "./designation.interface";

const createDesignation = async (payload: ICreateDesignationPayload, user: IRequestUser) => {
    const { companyId: payloadCompanyId, ...data } = payload;
    const companyId = tenantUtils.resolveCompanyId(user, payloadCompanyId);

    const codeExists = await prisma.designation.findUnique({
        where: { companyId_code: { companyId, code: data.code } }
    })

    if (codeExists) {
        throw new AppError(status.CONFLICT, `Designation code ${data.code} already exists`);
    }

    return prisma.designation.create({
        data: { ...data, companyId }
    })
}

const getAllDesignations = async (user: IRequestUser, companyId?: string) => {
    return prisma.designation.findMany({
        where: {
            ...tenantUtils.companyScope(user, companyId),
            isDeleted: false,
        },
        include: {
            _count: { select: { employees: true } }
        },
        orderBy: [{ position: "asc" }, { name: "asc" }],
    })
}

const getDesignationById = async (id: string, user: IRequestUser) => {
    const designation = await prisma.designation.findFirst({
        where: {
            id,
            ...tenantUtils.companyScope(user),
            isDeleted: false,
        },
        include: {
            _count: { select: { employees: true } }
        }
    })

    if (!designation) {
        throw new AppError(status.NOT_FOUND, "Designation not found");
    }

    return designation;
}

const updateDesignation = async (id: string, payload: IUpdateDesignationPayload, user: IRequestUser) => {
    const designation = await getDesignationById(id, user);

    if (payload.code && payload.code !== designation.code) {
        const codeExists = await prisma.designation.findUnique({
            where: { companyId_code: { companyId: designation.companyId, code: payload.code } }
        })

        if (codeExists) {
            throw new AppError(status.CONFLICT, `Designation code ${payload.code} already exists`);
        }
    }

    return prisma.designation.update({
        where: { id },
        data: payload,
    })
}

// soft delete — refused while employees are still assigned
const deleteDesignation = async (id: string, user: IRequestUser) => {
    const designation = await getDesignationById(id, user);

    if (designation._count.employees > 0) {
        throw new AppError(status.BAD_REQUEST, "Designation has employees assigned. Move them before deleting.");
    }

    return prisma.designation.update({
        where: { id },
        data: { isDeleted: true, deletedAt: new Date() },
    })
}

export const DesignationService = {
    createDesignation,
    getAllDesignations,
    getDesignationById,
    updateDesignation,
    deleteDesignation,
}
