import status from "http-status";
import { Role } from "../../generated/prisma/enums";
import AppError from "../errorHelpers/AppError";
import { IRequestUser } from "../interfaces/requestUser.interface";
import { prisma } from "../lib/prisma";
import { DEFAULT_TIME_ZONE } from "./dateTime";

/**
 * Company (tenant) the current request writes to.
 * - SUPER_ADMIN has no company of their own, so they must pass `companyId`.
 * - Everyone else is locked to their own company; a passed `companyId` is ignored.
 */
const resolveCompanyId = (user: IRequestUser, companyId?: string): string => {
    if (user.role === Role.SUPER_ADMIN) {
        if (!companyId) {
            throw new AppError(status.BAD_REQUEST, "companyId is required for super admin");
        }
        return companyId;
    }

    if (!user.companyId) {
        throw new AppError(status.FORBIDDEN, "You are not assigned to any company");
    }

    return user.companyId;
}

/**
 * Prisma `where` fragment that limits reads to the user's company.
 * SUPER_ADMIN sees every company, or one company when `companyId` is given.
 */
const companyScope = (user: IRequestUser, companyId?: string): { companyId?: string } => {
    if (user.role === Role.SUPER_ADMIN) {
        return companyId ? { companyId } : {};
    }

    return { companyId: resolveCompanyId(user) };
}

/**
 * The company's default office time zone, for company-wide "today" (dashboard, leave year).
 * SUPER_ADMIN has no company of their own: pass `companyId`, or Asia/Dhaka is used.
 */
const companyTimeZone = async (user: IRequestUser, companyId?: string): Promise<string> => {
    const id = user.role === Role.SUPER_ADMIN ? companyId : user.companyId;
    if (!id) return DEFAULT_TIME_ZONE;
    const company = await prisma.company.findUnique({ where: { id }, select: { timeZone: true } });
    return company?.timeZone || DEFAULT_TIME_ZONE;
}

export const tenantUtils = {
    resolveCompanyId,
    companyScope,
    companyTimeZone,
}
