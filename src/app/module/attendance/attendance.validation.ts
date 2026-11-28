import z from "zod";
import { AttendanceApprovalStatus, AttendanceFlag, PunchType } from "../../../generated/prisma/enums";
import { zDateString, zTimeString } from "../../shared/zodHelpers";

// ───────────── bodies ─────────────

export const punchZodSchema = z.object({
    punchType: z.enum(PunchType, "Punch type must be IN or OUT"),
    latitude: z.number("Latitude is required").min(-90).max(90),
    longitude: z.number("Longitude is required").min(-180).max(180),
    address: z.string().max(255).optional(),
    deviceId: z.string().max(200).optional(),
    photoUrl: z.url("Photo must be a valid URL").optional(),
    remarks: z.string().max(255).optional(),
})

export const updateDailyAttendanceZodSchema = z.object({
    inTime: zTimeString("In time").optional(),
    outTime: zTimeString("Out time").optional(),
    remarks: z.string().max(255).optional(),
}).refine((d) => d.inTime || d.outTime, "Provide inTime and/or outTime")

export const createDailyAttendanceZodSchema = z.object({
    employeeId: z.uuid("Employee ID must be a valid UUID"),
    attendanceDate: zDateString("Attendance date"),
    inTime: zTimeString("In time").optional(),
    outTime: zTimeString("Out time").optional(),
    remarks: z.string().max(255).optional(),
}).refine((d) => d.inTime || d.outTime, "Provide inTime and/or outTime")

export const deleteDailyAttendanceZodSchema = z.object({
    reason: z.string("Reason is required").min(3, "Reason must be at least 3 characters").max(255),
})

export const decideApprovalZodSchema = z.object({
    status: z.enum(["APPROVED", "REJECTED"], "Status must be APPROVED or REJECTED"),
    remarks: z.string().max(255).optional(),
})

export const processAttendanceZodSchema = z.object({
    companyId: z.uuid().optional(),
    fromDate: zDateString("From date"),
    toDate: zDateString("To date"),
    employeeId: z.uuid().optional(),
    branchId: z.uuid().optional(),
    departmentId: z.uuid().optional(),
}).refine((d) => d.toDate >= d.fromDate, { message: "To date must be on or after from date", path: ["toDate"] })

export const updateAttendanceConfigurationZodSchema = z.object({
    companyId: z.uuid().optional(),
    reconciliationDaysBack: z.int().min(0).max(90).optional(),
    reconciliationMaxPerMonth: z.int().min(0).max(31).optional(),
    maxHoursCheckInToOut: z.int().min(1).max(24).optional(),
    isPhotoMandatory: z.boolean().optional(),
})

// ───────────── queries (parsed in the controller) ─────────────

const dateRange = {
    fromDate: zDateString("From date").optional(),
    toDate: zDateString("To date").optional(),
}

export const dailyAttendanceQuerySchema = z.object({
    companyId: z.uuid().optional(),
    ...dateRange,
    employeeId: z.uuid().optional(),
    branchId: z.uuid().optional(),
    departmentId: z.uuid().optional(),
    flag: z.enum(AttendanceFlag).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
})

export const dateRangeQuerySchema = z.object({
    companyId: z.uuid().optional(),
    ...dateRange,
    branchId: z.uuid().optional(),
    departmentId: z.uuid().optional(),
})

export const myAttendanceQuerySchema = z.object({
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be YYYY-MM").optional(),
    ...dateRange,
})

export const dateParamSchema = z.object({
    date: zDateString("Date"),
})

export const todayQuerySchema = z.object({
    companyId: z.uuid().optional(),
    branchId: z.uuid().optional(),
    departmentId: z.uuid().optional(),
})

export const approvalQuerySchema = z.object({
    companyId: z.uuid().optional(),
    status: z.enum(AttendanceApprovalStatus).optional(),
    ...dateRange,
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
})
