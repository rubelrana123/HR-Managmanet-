import z from "zod";
import { timeZoneSchema } from "../../shared/zodHelpers";

const branchFields = {
    name: z.string("Branch name is required").min(2, "Branch name must be at least 2 characters").max(100, "Branch name must be at most 100 characters"),
    isHeadOffice: z.boolean("isHeadOffice must be a boolean").optional(),
    allowRemoteAttendance: z.boolean("allowRemoteAttendance must be a boolean").optional(),
    requiredRemoteAttendanceApproval: z.boolean("requiredRemoteAttendanceApproval must be a boolean").optional(),
    // geofence radius for mobile punch — must be > 0 (spec 5.2)
    allowRadius: z.int("Radius must be an integer (metres)").positive("Radius must be greater than 0").optional(),
    // null = follow the company's time zone
    timeZone: timeZoneSchema.nullable().optional(),
    address: z.string("Address must be string").max(255).optional(),
}

export const createBranchZodSchema = z.object({
    companyId: z.uuid("Company ID must be a valid UUID").optional(),
    ...branchFields,
})

export const updateBranchZodSchema = z.object(branchFields).partial()
