import { Request, Response } from "express";
import status from "http-status";
import z from "zod";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { ReportService } from "./report.service";
import {
    attendanceReportQuerySchema,
    leaveAdjustmentReportQuerySchema,
    leaveApplicationReportQuerySchema,
    leaveBalanceReportQuerySchema,
    policyAssignmentQuerySchema,
    punchReportQuerySchema,
    visitReportQuerySchema,
} from "./report.validation";

/** Builds a GET handler: parse the query with `schema`, run `fn`, send `data`. */
const report = <S extends z.ZodType, R>(schema: S, fn: (user: IRequestUser, q: z.infer<S>) => Promise<R>, message: string) =>
    catchAsync(async (req: Request, res: Response) => {
        const result = await fn(req.user, schema.parse(req.query));
        sendResponse(res, { httpStatusCode: status.OK, success: true, message, data: result });
    })

export const ReportController = {
    daily: report(attendanceReportQuerySchema, ReportService.getDailyReport, "Attendance report fetched successfully"),
    summary: report(attendanceReportQuerySchema, ReportService.getSummaryReport, "Attendance summary report fetched successfully"),
    punches: report(punchReportQuerySchema, ReportService.getPunchReport, "Punch report fetched successfully"),
    policyAssignment: report(policyAssignmentQuerySchema, ReportService.getPolicyAssignment, "Policy assignment report fetched successfully"),
    leaveBalances: report(leaveBalanceReportQuerySchema, ReportService.getLeaveBalanceReport, "Leave balance report fetched successfully"),
    leaveApplications: report(leaveApplicationReportQuerySchema, ReportService.getLeaveApplicationReport, "Leave report fetched successfully"),
    visits: report(visitReportQuerySchema, ReportService.getVisitReport, "Visit report fetched successfully"),
    leaveAdjustments: report(leaveAdjustmentReportQuerySchema, ReportService.getLeaveAdjustmentReport, "Leave adjustment report fetched successfully"),
}
