import z from "zod";
import { zDateString } from "../../shared/zodHelpers";

const scopeSchema = z.object({
    branchId: z.uuid("Branch ID must be a valid UUID").optional(),
    departmentId: z.uuid("Department ID must be a valid UUID").optional(),
}).refine((s) => s.branchId || s.departmentId, "A scope needs a branchId or departmentId")

const holidayFields = {
    description: z.string("Description is required").min(2, "Description must be at least 2 characters").max(200, "Description must be at most 200 characters"),
    fromDate: zDateString("From date"),
    toDate: zDateString("To date"),
    scopes: z.array(scopeSchema).optional(),
}

export const createHolidayZodSchema = z.object({
    companyId: z.uuid("Company ID must be a valid UUID").optional(),
    ...holidayFields,
}).refine((h) => h.toDate >= h.fromDate, { message: "To date must be on or after from date", path: ["toDate"] })

export const updateHolidayZodSchema = z.object(holidayFields).partial()
