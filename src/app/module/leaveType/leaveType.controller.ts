import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { LeaveTypeService } from "./leaveType.service";
import { leaveTypeQuerySchema } from "./leaveType.validation";

const createLeaveType = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveTypeService.createLeaveType(req.body, req.user);
    sendResponse(res, { httpStatusCode: status.CREATED, success: true, message: "Leave type created successfully", data: result });
})

const getAllLeaveTypes = catchAsync(async (req: Request, res: Response) => {
    const query = leaveTypeQuerySchema.parse(req.query);
    const result = await LeaveTypeService.getAllLeaveTypes(req.user, query);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave types fetched successfully", data: result });
})

const getLeaveTypeById = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveTypeService.getLeaveTypeById(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave type fetched successfully", data: result });
})

const updateLeaveType = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveTypeService.updateLeaveType(req.params.id as string, req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave type updated successfully", data: result });
})

const deleteLeaveType = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveTypeService.deleteLeaveType(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave type deleted successfully", data: result });
})

export const LeaveTypeController = {
    createLeaveType,
    getAllLeaveTypes,
    getLeaveTypeById,
    updateLeaveType,
    deleteLeaveType,
}
