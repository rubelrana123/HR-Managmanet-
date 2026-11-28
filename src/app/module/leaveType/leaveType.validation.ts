import z from "zod";

const fields = {
    name: z.string("Leave type name is required").trim().min(2, "Leave type name must be at least 2 characters").max(60),
    code: z.string("Leave type code is required").trim().toUpperCase()
        .regex(/^[A-Z0-9_]{1,10}$/, "Code may only contain letters, numbers and _ (max 10)"),
    yearlyDays: z.number().min(0, "Yearly days cannot be negative").max(365),
    isUnpaid: z.boolean(),
    isHalfDayAllowed: z.boolean(),
    isActive: z.boolean(),
};

export const createLeaveTypeZodSchema = z.object({
    companyId: z.uuid().optional(),
    name: fields.name,
    code: fields.code,
    yearlyDays: fields.yearlyDays.optional(),
    isUnpaid: fields.isUnpaid.optional(),
    isHalfDayAllowed: fields.isHalfDayAllowed.optional(),
    isActive: fields.isActive.optional(),
})

export const updateLeaveTypeZodSchema = z.object({
    name: fields.name.optional(),
    code: fields.code.optional(),
    yearlyDays: fields.yearlyDays.optional(),
    isUnpaid: fields.isUnpaid.optional(),
    isHalfDayAllowed: fields.isHalfDayAllowed.optional(),
    isActive: fields.isActive.optional(),
})

export const leaveTypeQuerySchema = z.object({
    companyId: z.uuid().optional(),
    includeInactive: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
})
