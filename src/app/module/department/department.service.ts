import status from "http-status";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { tenantUtils } from "../../utils/tenant";
import { ICreateDepartmentPayload, IUpdateDepartmentPayload } from "./department.interface";

const createDepartment = async (payload: ICreateDepartmentPayload, user: IRequestUser) => {
    const { companyId: payloadCompanyId, ...data } = payload;
    const companyId = tenantUtils.resolveCompanyId(user, payloadCompanyId);

    const codeExists = await prisma.department.findUnique({
        where: { companyId_code: { companyId, code: data.code } }
    })

    if (codeExists) {
        throw new AppError(status.CONFLICT, `Department code ${data.code} already exists`);
    }

    return prisma.department.create({
        data: { ...data, companyId }
    })
}

const getAllDepartments = async (user: IRequestUser, companyId?: string) => {
    return prisma.department.findMany({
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

const getDepartmentById = async (id: string, user: IRequestUser) => {
    const department = await prisma.department.findFirst({
        where: {
            id,
            ...tenantUtils.companyScope(user),
            isDeleted: false,
        },
        include: {
            _count: { select: { employees: true } }
        }
    })

    if (!department) {
        throw new AppError(status.NOT_FOUND, "Department not found");
    }

    return department;
}

const updateDepartment = async (id: string, payload: IUpdateDepartmentPayload, user: IRequestUser) => {
    const department = await getDepartmentById(id, user);

    if (payload.code && payload.code !== department.code) {
        const codeExists = await prisma.department.findUnique({
            where: { companyId_code: { companyId: department.companyId, code: payload.code } }
        })

        if (codeExists) {
            throw new AppError(status.CONFLICT, `Department code ${payload.code} already exists`);
        }
    }

    return prisma.department.update({
        where: { id },
        data: payload,
    })
}

// soft delete — refused while employees are still assigned
const deleteDepartment = async (id: string, user: IRequestUser) => {
    const department = await getDepartmentById(id, user);

    if (department._count.employees > 0) {
        throw new AppError(status.BAD_REQUEST, "Department has employees assigned. Move them before deleting.");
    }

    return prisma.department.update({
        where: { id },
        data: { isDeleted: true, deletedAt: new Date() },
    })
}

export const DepartmentService = {
    createDepartment,
    getAllDepartments,
    getDepartmentById,
    updateDepartment,
    deleteDepartment,
}
