import z from "zod";
import { EncashmentBasis } from "../../../generated/prisma/enums";

export const processPolicyZodSchema = z.object({
    companyId: z.uuid().optional(),
    allowHalfDay: z.boolean(),
    allowMultipleApplications: z.boolean(),
    allowNegativeBalance: z.boolean(),
    maxDaysPerApplication: z.int().min(1).max(366),
    maxBackdatedDays: z.int().min(0).max(366).nullable(),
    minNoticeDays: z.int().min(0).max(90),
    autoApproveAdminApplications: z.boolean(),
    allowMultipleVisitsSameDate: z.boolean(),
    maxVisitDays: z.int().min(1).max(366),
})

export const encashmentPolicyZodSchema = z.object({
    companyId: z.uuid().optional(),
    isEnabled: z.boolean(),
    leaveTypeIds: z.array(z.uuid()).max(50),
    basis: z.enum(EncashmentBasis),
    fixedAmountPerDay: z.number().min(0).max(1_000_000).nullable(),
    perDayDivisor: z.int().min(1).max(31),
    maxDaysPerYear: z.number().min(0).max(366).nullable(),
    minBalanceToKeep: z.number().min(0).max(366),
}).refine((p) => !p.isEnabled || p.basis !== EncashmentBasis.FIXED || p.fixedAmountPerDay !== null, {
    message: "Set the amount per day for a fixed-amount policy",
    path: ["fixedAmountPerDay"],
})

export const policyQuerySchema = z.object({ companyId: z.uuid().optional() })

export type IProcessPolicyPayload = z.infer<typeof processPolicyZodSchema>;
export type IEncashmentPolicyPayload = z.infer<typeof encashmentPolicyZodSchema>;
