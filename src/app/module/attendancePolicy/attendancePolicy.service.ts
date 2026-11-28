import status from "http-status";
import { DayType } from "../../../generated/prisma/enums";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { dateTimeUtils } from "../../utils/dateTime";
import { tenantUtils } from "../../utils/tenant";
import { ICreateAttendancePolicyPayload, ICreatePolicyMappingPayload, IPolicySchedule, IUpdateAttendancePolicyPayload } from "./attendancePolicy.interface";

const policyInclude = {
    days: { orderBy: { weekday: "asc" as const } },
    _count: { select: { mappings: true } },
}

/** Expand a schedule into exactly 7 weekday rows. */
const buildPolicyDays = (schedule: IPolicySchedule) => {
    const days = Array.from({ length: 7 }, (_, weekday) => ({
        weekday,
        dayType: schedule.weekendDays.includes(weekday) ? DayType.WEEKEND : DayType.WORKING,
        inTime: schedule.inTime,
        workingHours: schedule.workingHours,
        delayBufferMinutes: schedule.delayBufferMinutes,
        extremeDelayBufferMinutes: schedule.extremeDelayBufferMinutes,
        earlyOutTime: schedule.earlyOutTime ?? null,
        breakTimeMinutes: schedule.breakTimeMinutes ?? 0,
    }));

    for (const override of schedule.days ?? []) {
        const day = days[override.weekday];
        Object.assign(day, Object.fromEntries(Object.entries(override).filter(([, v]) => v !== undefined)));

        if (day.extremeDelayBufferMinutes < day.delayBufferMinutes) {
            throw new AppError(status.BAD_REQUEST, `Weekday ${override.weekday}: extreme delay buffer must be >= delay buffer`);
        }
    }

    if (!days.some((d) => d.dayType === DayType.WORKING)) {
        throw new AppError(status.BAD_REQUEST, "A policy needs at least one working day");
    }

    return days;
}

// ───────────── Policy ─────────────

const createPolicy = async (payload: ICreateAttendancePolicyPayload, user: IRequestUser) => {
    const { companyId: payloadCompanyId, schedule, effectiveFrom, ...data } = payload;
    const companyId = tenantUtils.resolveCompanyId(user, payloadCompanyId);

    const nameExists = await prisma.attendancePolicy.findUnique({
        where: { companyId_name: { companyId, name: data.name } }
    })

    if (nameExists) {
        throw new AppError(status.CONFLICT, `Attendance policy ${data.name} already exists`);
    }

    return prisma.attendancePolicy.create({
        data: {
            ...data,
            companyId,
            effectiveFrom: dateTimeUtils.toDbDate(effectiveFrom),
            days: { create: buildPolicyDays(schedule) },
        },
        include: policyInclude,
    })
}

const getAllPolicies = async (user: IRequestUser, companyId?: string) => {
    return prisma.attendancePolicy.findMany({
        where: { ...tenantUtils.companyScope(user, companyId), isDeleted: false },
        include: policyInclude,
        orderBy: { effectiveFrom: "desc" },
    })
}

const getPolicyById = async (id: string, user: IRequestUser) => {
    const policy = await prisma.attendancePolicy.findFirst({
        where: { id, ...tenantUtils.companyScope(user), isDeleted: false },
        include: {
            ...policyInclude,
            mappings: {
                include: {
                    branch: { select: { id: true, name: true } },
                    department: { select: { id: true, name: true } },
                    employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
                },
                orderBy: { effectiveDate: "desc" },
            },
        },
    })

    if (!policy) {
        throw new AppError(status.NOT_FOUND, "Attendance policy not found");
    }

    return policy;
}

const updatePolicy = async (id: string, payload: IUpdateAttendancePolicyPayload, user: IRequestUser) => {
    const policy = await getPolicyById(id, user);
    const { schedule, effectiveFrom, ...data } = payload;

    if (data.name && data.name !== policy.name) {
        const nameExists = await prisma.attendancePolicy.findUnique({
            where: { companyId_name: { companyId: policy.companyId, name: data.name } }
        })

        if (nameExists) {
            throw new AppError(status.CONFLICT, `Attendance policy ${data.name} already exists`);
        }
    }

    await prisma.$transaction(async (tx) => {
        await tx.attendancePolicy.update({
            where: { id },
            data: {
                ...data,
                ...(effectiveFrom && { effectiveFrom: dateTimeUtils.toDbDate(effectiveFrom) }),
            },
        })

        // a new schedule replaces all 7 weekday rows
        if (schedule) {
            await tx.attendancePolicyDay.deleteMany({ where: { policyId: id } });
            await tx.attendancePolicyDay.createMany({
                data: buildPolicyDays(schedule).map((day) => ({ ...day, policyId: id })),
            });
        }
    })

    return getPolicyById(id, user);
}

// manual: "If a policy applies to an employee, that policy cannot be deleted."
const deletePolicy = async (id: string, user: IRequestUser) => {
    const policy = await getPolicyById(id, user);

    if (policy._count.mappings > 0) {
        throw new AppError(status.BAD_REQUEST, "Policy is mapped to branches / departments / employees. Remove the mappings first.");
    }

    return prisma.attendancePolicy.update({
        where: { id },
        data: { isDeleted: true, deletedAt: new Date(), isActive: false },
    })
}

// ───────────── Policy mapping ─────────────

const createMapping = async (payload: ICreatePolicyMappingPayload, user: IRequestUser) => {
    const companyId = tenantUtils.resolveCompanyId(user, payload.companyId);
    const { policyId, effectiveDate } = payload;

    // an employee mapping is the most specific scope; branch / department are irrelevant then
    const employeeId = payload.employeeId ?? null;
    const branchId = employeeId ? null : payload.branchId ?? null;
    const departmentId = employeeId ? null : payload.departmentId ?? null;

    const [policy, branch, department, employee] = await Promise.all([
        prisma.attendancePolicy.findFirst({ where: { id: policyId, companyId, isDeleted: false } }),
        branchId ? prisma.branch.findFirst({ where: { id: branchId, companyId, isDeleted: false } }) : true,
        departmentId ? prisma.department.findFirst({ where: { id: departmentId, companyId, isDeleted: false } }) : true,
        employeeId ? prisma.employee.findFirst({ where: { id: employeeId, companyId, isDeleted: false } }) : true,
    ]);

    if (!policy) throw new AppError(status.NOT_FOUND, "Attendance policy not found");
    if (!branch) throw new AppError(status.NOT_FOUND, "Branch not found");
    if (!department) throw new AppError(status.NOT_FOUND, "Department not found");
    if (!employee) throw new AppError(status.NOT_FOUND, "Employee not found");

    // manual: "Multiple policies will not apply to one employee" → one mapping per scope per date
    const duplicate = await prisma.attendancePolicyMapping.findFirst({
        where: { companyId, branchId, departmentId, employeeId, effectiveDate: dateTimeUtils.toDbDate(effectiveDate) }
    })

    if (duplicate) {
        throw new AppError(status.CONFLICT, "A policy is already mapped to this scope from the same effective date");
    }

    return prisma.attendancePolicyMapping.create({
        data: {
            companyId,
            policyId,
            branchId,
            departmentId,
            employeeId,
            effectiveDate: dateTimeUtils.toDbDate(effectiveDate),
        },
        include: {
            policy: { select: { id: true, name: true } },
            branch: { select: { id: true, name: true } },
            department: { select: { id: true, name: true } },
            employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        },
    })
}

const getAllMappings = async (user: IRequestUser, query: { companyId?: string; policyId?: string; employeeId?: string }) => {
    return prisma.attendancePolicyMapping.findMany({
        where: {
            ...tenantUtils.companyScope(user, query.companyId),
            ...(query.policyId && { policyId: query.policyId }),
            ...(query.employeeId && { employeeId: query.employeeId }),
        },
        include: {
            policy: { select: { id: true, name: true } },
            branch: { select: { id: true, name: true } },
            department: { select: { id: true, name: true } },
            employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        },
        orderBy: { effectiveDate: "desc" },
    })
}

const deleteMapping = async (id: string, user: IRequestUser) => {
    const mapping = await prisma.attendancePolicyMapping.findFirst({
        where: { id, ...tenantUtils.companyScope(user) }
    })

    if (!mapping) {
        throw new AppError(status.NOT_FOUND, "Policy mapping not found");
    }

    return prisma.attendancePolicyMapping.delete({ where: { id } });
}

export const AttendancePolicyService = {
    createPolicy,
    getAllPolicies,
    getPolicyById,
    updatePolicy,
    deletePolicy,
    createMapping,
    getAllMappings,
    deleteMapping,
}
