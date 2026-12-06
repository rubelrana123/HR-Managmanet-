import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { LeaveYearService } from "./leaveYear.service";
import { leaveYearQuerySchema } from "./leaveYear.validation";

const createLeaveYear = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveYearService.createLeaveYear(req.body, req.user);
    sendResponse(res, { httpStatusCode: status.CREATED, success: true, message: "Leave year created successfully", data: result });
})

const getLeaveYears = catchAsync(async (req: Request, res: Response) => {
    const { companyId } = leaveYearQuerySchema.parse(req.query);
    const result = await LeaveYearService.getLeaveYears(req.user, companyId);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave years fetched successfully", data: result });
})

const updateLeaveYear = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveYearService.updateLeaveYear(req.params.id as string, req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave year updated successfully", data: result });
})

const deleteLeaveYear = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveYearService.deleteLeaveYear(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave year deleted successfully", data: result });
})

const getClosePreview = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveYearService.getClosePreview(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Close preview fetched successfully", data: result });
})

const closeLeaveYear = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveYearService.closeLeaveYear(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave year closed successfully", data: result });
})

export const LeaveYearController = {
    createLeaveYear,
    getLeaveYears,
    updateLeaveYear,
    deleteLeaveYear,
    getClosePreview,
    closeLeaveYear,
}
