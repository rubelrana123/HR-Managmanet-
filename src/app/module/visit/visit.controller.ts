import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { VisitService } from "./visit.service";

const startVisit = catchAsync(async (req: Request, res: Response) => {
    const result = await VisitService.startVisit(req.user, req.body);
    sendResponse(res, { httpStatusCode: status.CREATED, success: true, message: "Visit started", data: result });
})

const endVisit = catchAsync(async (req: Request, res: Response) => {
    const result = await VisitService.endVisit(req.user, req.body);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Visit ended", data: result });
})

const getMyVisits = catchAsync(async (req: Request, res: Response) => {
    const result = await VisitService.getMyVisits(req.user, req.query as Record<string, string>);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Visits fetched successfully", data: result });
})

const getVisits = catchAsync(async (req: Request, res: Response) => {
    const result = await VisitService.getVisits(req.user, req.query as Record<string, string>);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Visits fetched successfully", data: result });
})

export const VisitController = {
    startVisit,
    endVisit,
    getMyVisits,
    getVisits,
}
