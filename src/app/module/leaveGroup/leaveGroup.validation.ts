import z from "zod";

const groupType = z.object({
    leaveTypeId: z.uuid("Leave type ID must be a valid UUID"),
    days: z.number("Days must be a number").min(0).max(365),
    maxCarryForward: z.number().min(0).max(365).optional(),
    maxDaysPerApplication: z.int().min(1).max(366).nullable().optional(),
})

const fields = {
    name: z.string("Name is required").trim().min(2, "Name must be at least 2 characters").max(80),
    description: z.string().trim().max(255).nullable().optional(),
    types: z.array(groupType).max(50).refine(
        (types) => new Set(types.map((t) => t.leaveTypeId)).size === types.length,
        "Each leave type can appear only once",
    ),
};

export const createLeaveGroupZodSchema = z.object({ companyId: z.uuid().optional(), ...fields })

export const updateLeaveGroupZodSchema = z.object(fields).partial()

export const assignLeaveGroupZodSchema = z.object({
    leaveGroupId: z.uuid().nullable(),
    employeeIds: z.array(z.uuid()).min(1, "Select at least one employee").max(500),
})

export const leaveGroupQuerySchema = z.object({ companyId: z.uuid().optional() })

export const membersQuerySchema = z.object({
    companyId: z.uuid().optional(),
    leaveGroupId: z.string().optional(), // a group id, or "none" for employees without a group
    branchId: z.uuid().optional(),
    departmentId: z.uuid().optional(),
})

export type ICreateLeaveGroupPayload = z.infer<typeof createLeaveGroupZodSchema>;
export type IUpdateLeaveGroupPayload = z.infer<typeof updateLeaveGroupZodSchema>;
export type IAssignLeaveGroupPayload = z.infer<typeof assignLeaveGroupZodSchema>;
export type IMembersQuery = z.infer<typeof membersQuerySchema>;
