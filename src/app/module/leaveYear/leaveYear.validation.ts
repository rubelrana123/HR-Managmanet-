import z from "zod";
import { zDateString } from "../../shared/zodHelpers";

const fields = {
    name: z.string("Name is required").trim().min(2, "Name must be at least 2 characters").max(60),
    startDate: zDateString("Start date"),
    endDate: zDateString("End date"),
};

const checkRange = (d: { startDate?: string; endDate?: string }, ctx: z.RefinementCtx) => {
    if (d.startDate && d.endDate && d.endDate <= d.startDate) {
        ctx.addIssue({ code: "custom", message: "End date must be after start date", path: ["endDate"] });
    }
}

export const createLeaveYearZodSchema = z.object({ companyId: z.uuid().optional(), ...fields }).superRefine(checkRange)

export const updateLeaveYearZodSchema = z.object(fields).partial().superRefine(checkRange)

export const leaveYearQuerySchema = z.object({ companyId: z.uuid().optional() })

export type ICreateLeaveYearPayload = z.infer<typeof createLeaveYearZodSchema>;
export type IUpdateLeaveYearPayload = z.infer<typeof updateLeaveYearZodSchema>;
