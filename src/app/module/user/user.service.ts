import status from "http-status";
import { Role } from "../../../generated/prisma/enums";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { auth } from "../../lib/auth";
import { prisma } from "../../lib/prisma";
import { readGrants } from "../../utils/permissions";
import { tenantUtils } from "../../utils/tenant";
import { ICreateAdminPayload, ICreateEmployeePayload, IResetPasswordPayload } from "./user.interface";

const assertEmailIsFree = async (email: string) => {
    const userExists = await prisma.user.findUnique({
        where: { email }
    })

    if (userExists) {
        throw new AppError(status.CONFLICT, "User with this email already exists");
    }
}

const assertCompanyExists = async (companyId: string) => {
    const company = await prisma.company.findFirst({
        where: { id: companyId, isDeleted: false }
    })

    if (!company) {
        throw new AppError(status.NOT_FOUND, "Company not found");
    }
}

/**
 * Super admin creates another SUPER_ADMIN (no company) or a company ADMIN.
 */
const createAdmin = async (payload: ICreateAdminPayload) => {
    const { admin, role, password } = payload;
    const companyId = role === Role.ADMIN ? payload.companyId! : null;

    if (companyId) {
        await assertCompanyExists(companyId);
    }

    await assertEmailIsFree(admin.email);

    const userData = await auth.api.signUpEmail({
        body: {
            name: admin.name,
            email: admin.email,
            password,
        }
    })

    try {
        const result = await prisma.$transaction(async (tx) => {
            // role / company are `input: false` in better-auth, so set them here
            await tx.user.update({
                where: { id: userData.user.id },
                data: {
                    role,
                    companyId,
                    needPasswordChange: true,
                    emailVerified: true,
                }
            })

            return tx.admin.create({
                data: {
                    userId: userData.user.id,
                    companyId,
                    ...admin,
                },
                include: {
                    company: true,
                }
            })
        })

        return result;
    } catch (error) {
        console.log("Error creating admin: ", error);
        await prisma.user.delete({
            where: { id: userData.user.id }
        })
        throw error;
    }
}

/**
 * Admin / HR creates an employee (+ login account) in their company.
 */
const createEmployee = async (payload: ICreateEmployeePayload, user: IRequestUser) => {
    const { password, employee } = payload;
    const role = Role.EMPLOYEE;
    if (employee.supervisorId && user.role === Role.EMPLOYEE) {
        throw new AppError(status.FORBIDDEN, "Only an admin can assign a supervisor");
    }

    const companyId = tenantUtils.resolveCompanyId(user, payload.companyId);
    await assertCompanyExists(companyId);
    await assertEmailIsFree(employee.email);

    const codeExists = await prisma.employee.findUnique({
        where: {
            companyId_employeeCode: { companyId, employeeCode: employee.employeeCode }
        }
    })

    if (codeExists) {
        throw new AppError(status.CONFLICT, `Employee code ${employee.employeeCode} already exists`);
    }

    // every linked org record must belong to the same company
    const { branchId, departmentId, designationId, supervisorId } = employee;
    const [branch, department, designation, supervisor] = await Promise.all([
        branchId ? prisma.branch.findFirst({ where: { id: branchId, companyId, isDeleted: false } }) : null,
        departmentId ? prisma.department.findFirst({ where: { id: departmentId, companyId, isDeleted: false } }) : null,
        designationId ? prisma.designation.findFirst({ where: { id: designationId, companyId, isDeleted: false } }) : null,
        supervisorId ? prisma.employee.findFirst({ where: { id: supervisorId, companyId, isDeleted: false } }) : null,
    ]);

    if (branchId && !branch) throw new AppError(status.NOT_FOUND, "Branch not found");
    if (departmentId && !department) throw new AppError(status.NOT_FOUND, "Department not found");
    if (designationId && !designation) throw new AppError(status.NOT_FOUND, "Designation not found");
    if (supervisorId && !supervisor) throw new AppError(status.NOT_FOUND, "Supervisor not found");

    const fullName = [employee.firstName, employee.middleName, employee.lastName].filter(Boolean).join(" ");

    const userData = await auth.api.signUpEmail({
        body: {
            name: fullName,
            email: employee.email,
            password,
        }
    })

    try {
        const result = await prisma.$transaction(async (tx) => {
            await tx.user.update({
                where: { id: userData.user.id },
                data: {
                    role,
                    companyId,
                    needPasswordChange: true,
                    emailVerified: true,
                }
            })

            const createdEmployee = await tx.employee.create({
                data: {
                    userId: userData.user.id,
                    companyId,
                    ...employee,
                },
                include: {
                    branch: true,
                    department: true,
                    designation: true,
                    supervisor: {
                        select: { id: true, employeeCode: true, firstName: true, lastName: true }
                    },
                    user: {
                        select: { id: true, email: true, name: true, role: true, status: true, emailVerified: true }
                    },
                }
            });
            if (supervisorId) {
                await tx.userAccessAudit.create({ data: {
                    targetUserId: userData.user.id, actorUserId: user.userId,
                    previous: { supervisorId: null }, current: { supervisorId },
                } });
            }
            return createdEmployee;
        });

        return result;
    } catch (error) {
        console.log("Error creating employee: ", error);
        await prisma.user.delete({
            where: { id: userData.user.id }
        })
        throw error;
    }
}

/**
 * Admin / HR sets a user's password (there is no email-based reset).
 * - SUPER_ADMIN: any user
 * - ADMIN: employees in their own company
 * - Delegated employees: employees without grants in their own company
 * All of the target's sessions are revoked, so old logins stop working.
 */
const resetUserPassword = async (targetUserId: string, payload: IResetPasswordPayload, user: IRequestUser) => {
    if (targetUserId === user.userId) {
        throw new AppError(status.BAD_REQUEST, "Use change-password to change your own password");
    }

    const target = await prisma.user.findFirst({
        where: { id: targetUserId, isDeleted: false },
        select: { id: true, role: true, companyId: true },
    })

    if (!target) {
        throw new AppError(status.NOT_FOUND, "User not found");
    }

    if (user.role !== Role.SUPER_ADMIN) {
        if (!user.companyId || target.companyId !== user.companyId) {
            throw new AppError(status.NOT_FOUND, "User not found");
        }

        if (target.role !== Role.EMPLOYEE) {
            throw new AppError(status.FORBIDDEN, "You cannot reset the password of this user");
        }
    }

    const ctx = await auth.$context;
    const hashedPassword = await ctx.password.hash(payload.newPassword);

    await prisma.$transaction(async (tx) => {
        if (user.role === Role.EMPLOYEE) {
            await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${target.id} FOR UPDATE`;
            const current = await tx.user.findUniqueOrThrow({ where: { id: target.id, isDeleted: false }, select: {
                permissionGrants: true,
                employee: { select: { _count: { select: { subordinates: { where: { isDeleted: false } } } } } },
            } });
            if (readGrants(current.permissionGrants).length || current.employee?._count.subordinates) {
                throw new AppError(status.FORBIDDEN, "Only an admin can reset this employee?s password");
            }
        }
        const updated = await tx.account.updateMany({
            where: { userId: target.id, providerId: "credential" },
            data: { password: hashedPassword },
        })

        if (updated.count === 0) {
            throw new AppError(status.BAD_REQUEST, "This user has no password login");
        }

        await tx.session.deleteMany({ where: { userId: target.id } });
    })

    return { userId: target.id, sessionsRevoked: true };
}

export const UserService = {
    createAdmin,
    createEmployee,
    resetUserPassword,
}
