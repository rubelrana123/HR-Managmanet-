import status from "http-status";
import { Role, UserStatus } from "../../../generated/prisma/enums";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { ICreateCompanyPayload, IUpdateCompanyPayload } from "./company.interface";

// non super-admins may only touch their own company
const assertCanAccessCompany = (id: string, user: IRequestUser) => {
    if (user.role !== Role.SUPER_ADMIN && user.companyId !== id) {
        throw new AppError(status.FORBIDDEN, "You can only access your own company");
    }
}

const createCompany = async (payload: ICreateCompanyPayload) => {
    const subDomainExists = await prisma.company.findUnique({
        where: { subDomain: payload.subDomain }
    })

    if (subDomainExists) {
        throw new AppError(status.CONFLICT, "Sub domain is already taken");
    }

    return prisma.company.create({
        data: payload
    })
}

const getAllCompanies = async () => {
    return prisma.company.findMany({
        where: { isDeleted: false },
        include: {
            _count: {
                select: { employees: true, branches: true, departments: true }
            }
        },
        orderBy: { createdAt: "desc" },
    })
}

const getCompanyById = async (id: string, user: IRequestUser) => {
    assertCanAccessCompany(id, user);

    const company = await prisma.company.findFirst({
        where: { id, isDeleted: false },
        include: {
            _count: {
                select: { employees: true, branches: true, departments: true, designations: true }
            }
        }
    })

    if (!company) {
        throw new AppError(status.NOT_FOUND, "Company not found");
    }

    return company;
}

const updateCompany = async (id: string, payload: IUpdateCompanyPayload, user: IRequestUser) => {
    await getCompanyById(id, user);

    // only the platform owner controls subscription fields and sub domain
    if (user.role !== Role.SUPER_ADMIN) {
        delete payload.subDomain;
        delete payload.serviceExpiryDate;
        delete payload.paymentReminderStartDate;
    }

    if (payload.subDomain) {
        const subDomainExists = await prisma.company.findFirst({
            where: { subDomain: payload.subDomain, NOT: { id } }
        })

        if (subDomainExists) {
            throw new AppError(status.CONFLICT, "Sub domain is already taken");
        }
    }

    return prisma.company.update({
        where: { id },
        data: payload,
    })
}

// soft delete company; block all its users and end their sessions
const deleteCompany = async (id: string, user: IRequestUser) => {
    await getCompanyById(id, user);

    await prisma.$transaction(async (tx) => {
        await tx.company.update({
            where: { id },
            data: { isDeleted: true, deletedAt: new Date() },
        })

        await tx.user.updateMany({
            where: { companyId: id },
            data: { status: UserStatus.BLOCKED },
        })

        await tx.session.deleteMany({
            where: { user: { companyId: id } }
        })
    })

    return { message: "Company deleted successfully" };
}

export const CompanyService = {
    createCompany,
    getAllCompanies,
    getCompanyById,
    updateCompany,
    deleteCompany,
}
