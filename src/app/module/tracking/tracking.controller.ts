import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { TrackingService } from "./tracking.service";

const getMyStatus = catchAsync(async (req: Request, res: Response) => {
    const result = await TrackingService.getMyStatus(req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Tracking status fetched successfully", data: result });
})

const ping = catchAsync(async (req: Request, res: Response) => {
    const result = await TrackingService.ping(req.user, req.body);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Location received", data: result });
})

const getLive = catchAsync(async (req: Request, res: Response) => {
    const result = await TrackingService.getLive(req.user, req.query as Record<string, string>);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Live locations fetched successfully", data: result });
})

const getHistory = catchAsync(async (req: Request, res: Response) => {
    const result = await TrackingService.getHistory(req.user, req.params.employeeId as string, req.query as Record<string, string>);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Tracking history fetched successfully", data: result });
})

const getTimeline = catchAsync(async (req: Request, res: Response) => {
    const result = await TrackingService.getTimeline(req.user, req.params.employeeId as string, req.query as Record<string, string>);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Timeline fetched successfully", data: result });
})

const getMyTimeline = catchAsync(async (req: Request, res: Response) => {
    const result = await TrackingService.getMyTimeline(req.user, req.query as Record<string, string>);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Timeline fetched successfully", data: result });
})

const setTracking = catchAsync(async (req: Request, res: Response) => {
    const result = await TrackingService.setTracking(req.user, req.params.employeeId as string, req.body.isTrackingEnabled);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Tracking setting updated", data: result });
})

export const TrackingController = {
    getMyStatus,
    ping,
    getLive,
    getHistory,
    getTimeline,
    getMyTimeline,
    setTracking,
}
