import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { AttendanceReconciliationService } from "./attendanceReconciliation.service";
import { eligibilityQuerySchema, reconciliationQuerySchema } from "./attendanceReconciliation.validation";

const createReconciliation = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendanceReconciliationService.createReconciliation(req.body, req.user);
    sendResponse(res, { httpStatusCode: status.CREATED, success: true, message: "Reconciliation submitted successfully", data: result });
})

const getMyEligibility = catchAsync(async (req: Request, res: Response) => {
    const { date } = eligibilityQuerySchema.parse(req.query);
    const result = await AttendanceReconciliationService.getMyEligibility(req.user, date);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Reconciliation eligibility fetched successfully", data: result });
})

const getMyReconciliations = catchAsync(async (req: Request, res: Response) => {
    const query = reconciliationQuerySchema.parse(req.query);
    const result = await AttendanceReconciliationService.getMyReconciliations(req.user, query);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Reconciliations fetched successfully", data: result });
})

const getAllReconciliations = catchAsync(async (req: Request, res: Response) => {
    const query = reconciliationQuerySchema.parse(req.query);
    const result = await AttendanceReconciliationService.getAllReconciliations(req.user, query);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Reconciliations fetched successfully", meta: result.meta, data: result.data });
})

const getReconciliationById = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendanceReconciliationService.getReconciliationById(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Reconciliation fetched successfully", data: result });
})

const decideReconciliation = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendanceReconciliationService.decideReconciliation(req.params.id as string, req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: `Reconciliation ${req.body.status.toLowerCase()} successfully`, data: result });
})

const cancelReconciliation = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendanceReconciliationService.cancelReconciliation(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Reconciliation cancelled successfully", data: result });
})

export const AttendanceReconciliationController = {
    createReconciliation,
    getMyEligibility,
    getMyReconciliations,
    getAllReconciliations,
    getReconciliationById,
    decideReconciliation,
    cancelReconciliation,
}
