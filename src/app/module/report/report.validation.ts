import z from "zod";
import { AttendanceFlag, RequestStatus } from "../../../generated/prisma/enums";
import { zDateString } from "../../shared/zodHelpers";

// Report queries are parsed in the controller (GET query strings).

const scope = {
    companyId: z.uuid().optional(),
    branchId: z.uuid().optional(),
    departmentId: z.uuid().optional(),
    employeeId: z.uuid().optional(),
};

const range = {
    fromDate: zDateString("From date").optional(),
    toDate: zDateString("To date").optional(),
};

const zYear = z.coerce.number().int().min(2000).max(2100);

export const attendanceReportQuerySchema = z.object({ ...scope, ...range, flag: z.enum(AttendanceFlag).optional() });

export const punchReportQuerySchema = z.object({ ...scope, ...range });

export const policyAssignmentQuerySchema = z.object({ ...scope, date: zDateString("Date").optional() });

export const leaveBalanceReportQuerySchema = z.object({ ...scope, year: zYear.optional() });

export const leaveApplicationReportQuerySchema = z.object({
    ...scope,
    ...range,
    status: z.enum(RequestStatus).optional(),
    leaveTypeId: z.uuid().optional(),
    /** Approver history: only decided (approved / rejected) applications */
    decidedOnly: z.coerce.boolean().optional(),
});

export const visitReportQuerySchema = z.object({ ...scope, ...range, status: z.enum(RequestStatus).optional() });

export const leaveAdjustmentReportQuerySchema = z.object({ ...scope, year: zYear.optional() });

export type IAttendanceReportQuery = z.infer<typeof attendanceReportQuerySchema>;
export type IPunchReportQuery = z.infer<typeof punchReportQuerySchema>;
export type IPolicyAssignmentQuery = z.infer<typeof policyAssignmentQuerySchema>;
export type ILeaveBalanceReportQuery = z.infer<typeof leaveBalanceReportQuerySchema>;
export type ILeaveApplicationReportQuery = z.infer<typeof leaveApplicationReportQuerySchema>;
export type IVisitReportQuery = z.infer<typeof visitReportQuerySchema>;
export type ILeaveAdjustmentReportQuery = z.infer<typeof leaveAdjustmentReportQuerySchema>;
