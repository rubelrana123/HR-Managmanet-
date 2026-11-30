import z from "zod";
import { RequestStatus } from "../../../generated/prisma/enums";
import { zDateString } from "../../shared/zodHelpers";

export const applyVisitZodSchema = z.object({
    fromDate: zDateString("From date"),
    toDate: zDateString("To date"),
    clientName: z.string("Client or place is required").trim().min(2, "Client or place must be at least 2 characters").max(120),
    purpose: z.string("Purpose is required").trim().min(3, "Purpose must be at least 3 characters").max(500),
    // HR / admin applying on an employee's behalf (omit to apply for yourself)
    employeeId: z.uuid("Employee ID must be a valid UUID").optional(),
})

export const decideVisitZodSchema = z.object({
    status: z.enum([RequestStatus.APPROVED, RequestStatus.REJECTED], "Status must be APPROVED or REJECTED"),
    remarks: z.string("Remarks must be string").trim().max(255).optional(),
})
