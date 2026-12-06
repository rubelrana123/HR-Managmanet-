import status from "http-status";
import { Prisma } from "../../generated/prisma/client";
import { Role } from "../../generated/prisma/enums";
import AppError from "../errorHelpers/AppError";
import { IRequestUser } from "../interfaces/requestUser.interface";
import { prisma } from "../lib/prisma";
import { permissionScope, type Permission } from "./permissions";
import { tenantUtils } from "./tenant";

const isManager = (user: IRequestUser) => user.role !== Role.EMPLOYEE || user.managementScope === "COMPANY";

/** Employee profile of the logged-in user (punch, my-attendance, apply requests). */
const getEmployeeOfUser = async (user: IRequestUser) => {
    const employee = await prisma.employee.findFirst({
        where: { userId: user.userId, isDeleted: false },
        include: { branch: true, company: { select: { timeZone: true } } },
    })

    if (!employee) {
        throw new AppError(status.NOT_FOUND, "No employee profile is linked to your account");
    }

    return employee;
}

/**
 * Who an application (leave, visit) is for: the user themself, or — when a manager passes
 * `employeeId` — that employee of the manager's company (HR applying on an employee's behalf).
 */
const getApplicant = async (user: IRequestUser, employeeId: string | undefined, permission: Permission) => {
    if (!employeeId) {
        return getEmployeeOfUser(user);
    }

    if (permissionScope(user, permission) !== "COMPANY") {
        throw new AppError(status.FORBIDDEN, "Only HR or admins can apply on behalf of another employee");
    }

    const employee = await prisma.employee.findFirst({
        where: { id: employeeId, isDeleted: false, ...tenantUtils.companyScope(user) },
        include: { branch: true, company: { select: { timeZone: true } } },
    })

    if (!employee) {
        throw new AppError(status.NOT_FOUND, "Employee not found");
    }

    return employee;
}

/**
 * Which employees the user may see / act on:
 * managers → their company (super admin: all or ?companyId), employees → their direct subordinates.
 */
const employeeScope = (user: IRequestUser, companyId?: string): Prisma.EmployeeWhereInput => {
    if (isManager(user)) {
        return tenantUtils.companyScope(user, companyId);
    }

    return { ...tenantUtils.companyScope(user, companyId), supervisor: { userId: user.userId, isDeleted: false } };
}

/** Throws unless the user is a manager of that company or the employee's direct supervisor. */
const assertCanManageEmployee = async (user: IRequestUser, employee: { id: string; companyId: string; supervisorId: string | null; userId: string }) => {
    if (employee.userId === user.userId) {
        throw new AppError(status.FORBIDDEN, "You cannot approve or edit your own attendance");
    }

    if (isManager(user)) {
        if (user.role !== Role.SUPER_ADMIN && employee.companyId !== user.companyId) {
            throw new AppError(status.NOT_FOUND, "Employee not found");
        }
        return;
    }

    if (user.managementScope !== "DIRECT_REPORTS" || employee.companyId !== user.companyId) {
        throw new AppError(status.FORBIDDEN, "Permission required for this employee");
    }
    const me = await prisma.employee.findFirst({
        where: { userId: user.userId, isDeleted: false },
        select: { id: true },
    })

    if (!me || employee.supervisorId !== me.id) {
        throw new AppError(status.FORBIDDEN, "Only the assigned supervisor can act on this employee");
    }
}

export const employeeAccess = {
    isManager,
    getEmployeeOfUser,
    getApplicant,
    employeeScope,
    assertCanManageEmployee,
}
