import z from "zod";
import { RequestStatus } from "../../../generated/prisma/enums";
import { zDateString, zTimeString } from "../../shared/zodHelpers";

export const createReconciliationZodSchema = z.object({
    attendanceDate: zDateString("Attendance date"),
    requestedInTime: zTimeString("Requested in time").optional(),
    requestedOutTime: zTimeString("Requested out time").optional(),
    reason: z.string("Reason is required").min(3, "Reason must be at least 3 characters").max(255),
}).refine((r) => r.requestedInTime || r.requestedOutTime, "Provide requestedInTime and/or requestedOutTime")

export const decideReconciliationZodSchema = z.object({
    status: z.enum(["APPROVED", "REJECTED"], "Status must be APPROVED or REJECTED"),
    remarks: z.string().max(255).optional(),
})

export const eligibilityQuerySchema = z.object({
    date: zDateString("Date").optional(),
})

export const reconciliationQuerySchema = z.object({
    companyId: z.uuid().optional(),
    status: z.enum(RequestStatus).optional(),
    employeeId: z.uuid().optional(),
    fromDate: zDateString("From date").optional(),
    toDate: zDateString("To date").optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
})
