import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { VisitApplicationService } from "./visitApplication.service";

const applyVisit = catchAsync(async (req: Request, res: Response) => {
    const result = await VisitApplicationService.applyVisit(req.user, req.body);
    sendResponse(res, { httpStatusCode: status.CREATED, success: true, message: "Visit application submitted", data: result });
})

const getMyVisits = catchAsync(async (req: Request, res: Response) => {
    const result = await VisitApplicationService.getMyVisits(req.user, req.query as Record<string, string> as never);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Visit applications fetched successfully", data: result });
})

const cancelVisit = catchAsync(async (req: Request, res: Response) => {
    const result = await VisitApplicationService.cancelVisit(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Visit application cancelled", data: result });
})

const getAllVisits = catchAsync(async (req: Request, res: Response) => {
    const result = await VisitApplicationService.getAllVisits(req.user, req.query as Record<string, string> as never);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Visit applications fetched successfully", meta: result.meta, data: result.data });
})

const decideVisit = catchAsync(async (req: Request, res: Response) => {
    const result = await VisitApplicationService.decideVisit(req.params.id as string, req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: `Visit application ${req.body.status.toLowerCase()}`, data: result });
})

export const VisitApplicationController = {
    applyVisit,
    getMyVisits,
    cancelVisit,
    getAllVisits,
    decideVisit,
}
