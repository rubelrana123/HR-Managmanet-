import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { AttendanceService } from "./attendance.service";
import { approvalQuerySchema, dailyAttendanceQuerySchema, dateParamSchema, dateRangeQuerySchema, myAttendanceQuerySchema, todayQuerySchema } from "./attendance.validation";

// ───────────── employee ─────────────

const punch = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendanceService.punch(req.user, req.body);
    sendResponse(res, {
        httpStatusCode: status.CREATED,
        success: true,
        message: result.needsApproval ? "Punch recorded outside the zone and sent for approval" : "Punch recorded successfully",
        data: result,
    });
})

const getMyToday = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendanceService.getMyToday(req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Today's attendance fetched successfully", data: result });
})

const getMyAttendance = catchAsync(async (req: Request, res: Response) => {
    const query = myAttendanceQuerySchema.parse(req.query);
    const result = await AttendanceService.getMyAttendance(req.user, query);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Attendance history fetched successfully", data: result });
})

const getMyAttendanceByDate = catchAsync(async (req: Request, res: Response) => {
    const { date } = dateParamSchema.parse(req.params);
    const result = await AttendanceService.getMyAttendanceByDate(req.user, date);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Attendance fetched successfully", data: result });
})

// ───────────── daily ─────────────

const getDailyAttendance = catchAsync(async (req: Request, res: Response) => {
    const query = dailyAttendanceQuerySchema.parse(req.query);
    const result = await AttendanceService.getDailyAttendance(req.user, query);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Daily attendance fetched successfully", meta: result.meta, data: result.data });
})

const getDailyAttendanceById = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendanceService.getDailyAttendanceById(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Attendance fetched successfully", data: result });
})

const createDailyAttendance = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendanceService.createDailyAttendance(req.body, req.user);
    sendResponse(res, { httpStatusCode: status.CREATED, success: true, message: "Attendance entered successfully", data: result });
})

const updateDailyAttendance = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendanceService.updateDailyAttendance(req.params.id as string, req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Attendance updated successfully", data: result });
})

const deleteDailyAttendance = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendanceService.deleteDailyAttendance(req.params.id as string, req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Attendance deleted successfully", data: result });
})

const getDeletions = catchAsync(async (req: Request, res: Response) => {
    const query = dateRangeQuerySchema.parse(req.query);
    const result = await AttendanceService.getDeletions(req.user, query);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Attendance deletions fetched successfully", data: result });
})

// ───────────── dashboard ─────────────

const getTodayAttendance = catchAsync(async (req: Request, res: Response) => {
    const query = todayQuerySchema.parse(req.query);
    const result = await AttendanceService.getTodayAttendance(req.user, query);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Today's attendance fetched successfully", data: result });
})

const getAttendanceSummary = catchAsync(async (req: Request, res: Response) => {
    const query = dateRangeQuerySchema.parse(req.query);
    const result = await AttendanceService.getAttendanceSummary(req.user, query);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Attendance summary fetched successfully", data: result });
})

const getMissedAttendance = catchAsync(async (req: Request, res: Response) => {
    const query = dateRangeQuerySchema.parse(req.query);
    const result = await AttendanceService.getMissedAttendance(req.user, query);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Missed attendance fetched successfully", data: result });
})

// ───────────── processing ─────────────

const processAttendance = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendanceService.processAttendance(req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Attendance processed successfully", data: result });
})

// ───────────── approvals ─────────────

const getApprovals = catchAsync(async (req: Request, res: Response) => {
    const query = approvalQuerySchema.parse(req.query);
    const result = await AttendanceService.getApprovals(req.user, query);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Attendance approvals fetched successfully", meta: result.meta, data: result.data });
})

const decideApproval = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendanceService.decideApproval(req.params.id as string, req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: `Punch ${req.body.status.toLowerCase()} successfully`, data: result });
})

// ───────────── configuration ─────────────

const getConfiguration = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendanceService.getConfiguration(req.user, req.query.companyId as string | undefined);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Attendance configuration fetched successfully", data: result });
})

const updateConfiguration = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendanceService.updateConfiguration(req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Attendance configuration updated successfully", data: result });
})

export const AttendanceController = {
    punch,
    getMyToday,
    getMyAttendance,
    getMyAttendanceByDate,
    getDailyAttendance,
    getDailyAttendanceById,
    createDailyAttendance,
    updateDailyAttendance,
    deleteDailyAttendance,
    getDeletions,
    getTodayAttendance,
    getAttendanceSummary,
    getMissedAttendance,
    processAttendance,
    getApprovals,
    decideApproval,
    getConfiguration,
    updateConfiguration,
}
