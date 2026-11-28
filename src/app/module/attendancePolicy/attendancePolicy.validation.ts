import z from "zod";
import { DayType } from "../../../generated/prisma/enums";
import { zDateString, zTimeString } from "../../shared/zodHelpers";

const weekday = z.int("Weekday must be an integer").min(0, "Weekday must be 0 (Sunday) to 6 (Saturday)").max(6, "Weekday must be 0 (Sunday) to 6 (Saturday)");
const minutes = (label: string) => z.int(`${label} must be an integer`).min(0, `${label} cannot be negative`).max(720, `${label} must be at most 720 minutes`);
const workingHours = z.number("Working hours must be a number").positive("Working hours must be greater than 0").max(24, "Working hours must be at most 24");

const policyDaySchema = z.object({
    weekday,
    dayType: z.enum(DayType, "Day type must be WORKING or WEEKEND").optional(),
    inTime: zTimeString("In time").optional(),
    workingHours: workingHours.optional(),
    delayBufferMinutes: minutes("Delay buffer").optional(),
    extremeDelayBufferMinutes: minutes("Extreme delay buffer").optional(),
    earlyOutTime: zTimeString("Early out time").nullable().optional(),
    breakTimeMinutes: minutes("Break time").optional(),
})

const scheduleSchema = z.object({
    inTime: zTimeString("In time"),
    workingHours,
    delayBufferMinutes: minutes("Delay buffer"),
    extremeDelayBufferMinutes: minutes("Extreme delay buffer"),
    earlyOutTime: zTimeString("Early out time").nullable().optional(),
    breakTimeMinutes: minutes("Break time").optional(),
    weekendDays: z.array(weekday, "weekendDays must be an array of weekdays").max(6, "At least one working day is required"),
    days: z.array(policyDaySchema).max(7).optional(),
}).refine((s) => s.extremeDelayBufferMinutes >= s.delayBufferMinutes, {
    message: "Extreme delay buffer must be greater than or equal to delay buffer",
    path: ["extremeDelayBufferMinutes"],
})

const policyFields = {
    name: z.string("Policy name is required").min(2, "Policy name must be at least 2 characters").max(100, "Policy name must be at most 100 characters"),
    effectiveFrom: zDateString("Effective from"),
    hasDifferentInTimes: z.boolean().optional(),
    excludeFromOtAndDeduction: z.boolean().optional(),
    excludeFromAttendanceReport: z.boolean().optional(),
    discardWeekendAttendance: z.boolean().optional(),
    isActive: z.boolean().optional(),
    schedule: scheduleSchema,
}

export const createAttendancePolicyZodSchema = z.object({
    companyId: z.uuid("Company ID must be a valid UUID").optional(),
    ...policyFields,
})

export const updateAttendancePolicyZodSchema = z.object(policyFields).partial()

export const createPolicyMappingZodSchema = z.object({
    companyId: z.uuid("Company ID must be a valid UUID").optional(),
    policyId: z.uuid("Policy ID must be a valid UUID"),
    effectiveDate: zDateString("Effective date"),
    branchId: z.uuid("Branch ID must be a valid UUID").optional(),
    departmentId: z.uuid("Department ID must be a valid UUID").optional(),
    employeeId: z.uuid("Employee ID must be a valid UUID").optional(),
})
