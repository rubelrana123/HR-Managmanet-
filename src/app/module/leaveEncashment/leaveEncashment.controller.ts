import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { LeaveEncashmentService } from "./leaveEncashment.service";
import { encashmentQuerySchema, previewQuerySchema } from "./leaveEncashment.validation";

const getEncashable = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveEncashmentService.getEncashable(req.user, previewQuerySchema.parse(req.query));
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Encashable days fetched successfully", data: result });
})

const createEncashment = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveEncashmentService.createEncashment(req.body, req.user);
    sendResponse(res, { httpStatusCode: status.CREATED, success: true, message: "Leave encashed successfully", data: result });
})

const getEncashments = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveEncashmentService.getEncashments(req.user, encashmentQuerySchema.parse(req.query));
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Encashments fetched successfully", data: result });
})

const deleteEncashment = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveEncashmentService.deleteEncashment(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Encashment deleted successfully", data: result });
})

export const LeaveEncashmentController = {
    getEncashable,
    createEncashment,
    getEncashments,
    deleteEncashment,
}
