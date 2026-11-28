import status from "http-status";
import { UserStatus } from "../../../generated/prisma/enums";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { tenantUtils } from "../../utils/tenant";
import { IUpdateAdminPayload } from "./admin.interface";

const getAllAdmins = async (user: IRequestUser, companyId?: string) => {
    return prisma.admin.findMany({
        where: {
            ...tenantUtils.companyScope(user, companyId),
            isDeleted: false,
        },
        include: {
            company: { select: { id: true, name: true, subDomain: true } },
            user: { select: { id: true, role: true, status: true, emailVerified: true } },
        },
        orderBy: { createdAt: "desc" },
    })
}

const getAdminById = async (id: string, user: IRequestUser) => {
    const admin = await prisma.admin.findFirst({
        where: {
            id,
            ...tenantUtils.companyScope(user),
            isDeleted: false,
        },
        include: {
            company: { select: { id: true, name: true, subDomain: true } },
            user: { select: { id: true, role: true, status: true, emailVerified: true } },
        }
    })

    if (!admin) {
        throw new AppError(status.NOT_FOUND, "Admin not found");
    }

    return admin;
}

// only SUPER_ADMIN reaches this (see route)
const updateAdmin = async (id: string, payload: IUpdateAdminPayload, user: IRequestUser) => {
    const existing = await getAdminById(id, user);

    const { admin } = payload;

    if (!admin) {
        return existing;
    }

    return prisma.$transaction(async (tx) => {
        if (admin.name) {
            await tx.user.update({
                where: { id: existing.userId },
                data: { name: admin.name },
            })
        }

        return tx.admin.update({
            where: { id },
            data: { ...admin },
        })
    })
}

// soft delete admin + block login (sessions & accounts removed)
const deleteAdmin = async (id: string, user: IRequestUser) => {
    const existing = await getAdminById(id, user);

    if (existing.userId === user.userId) {
        throw new AppError(status.BAD_REQUEST, "You cannot delete yourself");
    }

    await prisma.$transaction(async (tx) => {
        await tx.admin.update({
            where: { id },
            data: {
                isDeleted: true,
                deletedAt: new Date(),
            },
        })

        await tx.user.update({
            where: { id: existing.userId },
            data: {
                isDeleted: true,
                deletedAt: new Date(),
                status: UserStatus.DELETED,
            },
        })

        await tx.session.deleteMany({
            where: { userId: existing.userId }
        })

        await tx.account.deleteMany({
            where: { userId: existing.userId }
        })
    })

    return { message: "Admin deleted successfully" };
}

export const AdminService = {
    getAllAdmins,
    getAdminById,
    updateAdmin,
    deleteAdmin,
}
