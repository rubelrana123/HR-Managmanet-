import status from "http-status";
import { recordProfileChange } from "./employmentHistory";
import { Prisma } from "../../../generated/prisma/client";
import { Role, UserStatus } from "../../../generated/prisma/enums";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { IPaginationOptions, paginationUtils } from "../../utils/pagination";
import { tenantUtils } from "../../utils/tenant";
import { employeeAccess } from "../../utils/employeeAccess";
import { employeeSearchableFields, employeeSortableFields } from "./employee.constant";
import { IEmployeeFilters, IUpdateEmployeePayload } from "./employee.interface";

const employeeListInclude = {
    branch: { select: { id: true, name: true } },
    department: { select: { id: true, code: true, name: true } },
    designation: { select: { id: true, code: true, name: true } },
    supervisor: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
    user: { select: { id: true, role: true, status: true, emailVerified: true } },
} satisfies Prisma.EmployeeInclude;

const getAllEmployees = async (user: IRequestUser, filters: IEmployeeFilters, options: IPaginationOptions, lookup = false) => {
    const { page, limit, skip, sortBy, sortOrder } = paginationUtils.calculatePagination(options);
    const { searchTerm, companyId, ...exactFilters } = filters;

    const andConditions: Prisma.EmployeeWhereInput[] = [
        { ...(lookup ? employeeAccess.employeeScope(user, companyId) : tenantUtils.companyScope(user, companyId)), isDeleted: false },
    ];

    if (searchTerm) {
        andConditions.push({
            OR: [
                ...employeeSearchableFields.map(field => ({ [field]: { contains: searchTerm, mode: "insensitive" } })),
                { designation: { name: { contains: searchTerm, mode: "insensitive" } } },
                { AND: searchTerm.trim().split(/\s+/).map(word => ({ OR: [
                    { firstName: { contains: word, mode: "insensitive" } }, { lastName: { contains: word, mode: "insensitive" } },
                ] })) },
            ],
        });
    }

    if (Object.keys(exactFilters).length > 0) {
        andConditions.push(exactFilters as Prisma.EmployeeWhereInput);
    }

    const where: Prisma.EmployeeWhereInput = { AND: andConditions };

    const orderField = (employeeSortableFields as readonly string[]).includes(sortBy) ? sortBy : "createdAt";

    const query = { where, skip, take:limit, orderBy:[{[orderField]:sortOrder}, {id:"asc"}] } satisfies Prisma.EmployeeFindManyArgs;
    const [data, total] = await Promise.all([
        lookup
            ? prisma.employee.findMany({...query, select:{id:true, employeeCode:true, firstName:true, lastName:true}})
            : prisma.employee.findMany({...query, include:employeeListInclude}),
        prisma.employee.count({ where }),
    ]);

    return {
        meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
        data,
    };
}

const getEmployeeById = async (id: string, user: IRequestUser) => {
    const employee = await prisma.employee.findFirst({
        where: {
            id,
            ...tenantUtils.companyScope(user),
            isDeleted: false,
        },
        include: {
            ...employeeListInclude,
            familyMembers: { orderBy: { id: "asc" } },
            educationRecords: { orderBy: { id: "asc" } },
            employmentChanges: { orderBy: [{effectiveDate:"desc"}, {createdAt:"desc"}, {id:"desc"}] },
            subordinates: {
                where: { isDeleted: false },
                select: { id: true, employeeCode: true, firstName: true, lastName: true },
            },
        }
    })

    if (!employee) {
        throw new AppError(status.NOT_FOUND, "Employee not found");
    }

    return employee;
}

const updateEmployee = async (id: string, payload: IUpdateEmployeePayload, user: IRequestUser) => {
    const existing = await getEmployeeById(id, user);
    const { employee } = payload;

    if (!employee) {
        return existing;
    }

    const { companyId } = existing;
    const { branchId, departmentId, designationId, supervisorId } = employee;

    if (supervisorId !== undefined && user.role === Role.EMPLOYEE) {
        throw new AppError(status.FORBIDDEN, "Only an admin can change the supervisor");
    }
    if (supervisorId === id) {
        throw new AppError(status.BAD_REQUEST, "An employee cannot be their own supervisor");
    }

    // linked records must belong to the employee's company
    const [branch, department, designation, supervisor] = await Promise.all([
        branchId ? prisma.branch.findFirst({ where: { id: branchId, companyId, isDeleted: false } }) : true,
        departmentId ? prisma.department.findFirst({ where: { id: departmentId, companyId, isDeleted: false } }) : true,
        designationId ? prisma.designation.findFirst({ where: { id: designationId, companyId, isDeleted: false } }) : true,
        supervisorId ? prisma.employee.findFirst({ where: { id: supervisorId, companyId, isDeleted: false } }) : true,
    ]);

    if (!branch) throw new AppError(status.NOT_FOUND, "Branch not found");
    if (!department) throw new AppError(status.NOT_FOUND, "Department not found");
    if (!designation) throw new AppError(status.NOT_FOUND, "Designation not found");
    if (!supervisor) throw new AppError(status.NOT_FOUND, "Supervisor not found");

    await prisma.$transaction(async (tx) => {
        await recordProfileChange(tx, id, employee, user.userId);
        if (supervisorId) {
            const checked = new Set([id]);
            let nextId: string | null = supervisorId;
            while (nextId) {
                if (checked.has(nextId)) {
                    throw new AppError(status.BAD_REQUEST, "This supervisor assignment would create or join a reporting cycle");
                }
                checked.add(nextId);
                const ancestor: { supervisorId: string | null } | null = await tx.employee.findFirst({
                    where: { id: nextId, companyId, isDeleted: false },
                    select: { supervisorId: true },
                });
                nextId = ancestor?.supervisorId ?? null;
            }
        }
        await tx.employee.update({
            where: { id },
            data: employee,
        })

        if (supervisorId !== undefined && supervisorId !== existing.supervisorId) {
            await tx.userAccessAudit.create({ data: {
                targetUserId: existing.userId, actorUserId: user.userId,
                previous: { supervisorId: existing.supervisorId }, current: { supervisorId },
            } });
        }

        // keep the login display name in sync
        if (employee.firstName !== undefined || employee.middleName !== undefined || employee.lastName !== undefined) {
            const name = [
                employee.firstName ?? existing.firstName,
                employee.middleName === undefined ? existing.middleName : employee.middleName,
                employee.lastName === undefined ? existing.lastName : employee.lastName,
            ].filter(Boolean).join(" ");

            await tx.user.update({
                where: { id: existing.userId },
                data: { name },
            })
        }
    }, supervisorId ? { isolationLevel: Prisma.TransactionIsolationLevel.Serializable } : undefined)

    return getEmployeeById(id, user);
}

// soft delete employee + block login
const deleteEmployee = async (id: string, user: IRequestUser) => {
    const existing = await getEmployeeById(id, user);

    if (existing.userId === user.userId) {
        throw new AppError(status.BAD_REQUEST, "You cannot delete yourself");
    }

    await prisma.$transaction(async (tx) => {
        await tx.employee.update({
            where: { id },
            data: {
                isDeleted: true,
                deletedAt: new Date(),
            },
        })

        // subordinates lose this supervisor
        await tx.employee.updateMany({
            where: { supervisorId: id },
            data: { supervisorId: null },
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
    })

    return { message: "Employee deleted successfully" };
}

export const EmployeeService = {
    getAllEmployees,
    getEmployeeById,
    updateEmployee,
    deleteEmployee,
}
