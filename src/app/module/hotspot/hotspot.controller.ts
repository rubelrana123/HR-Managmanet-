import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { HotspotService } from "./hotspot.service";

const createHotspot = catchAsync(async (req: Request, res: Response) => {
    const result = await HotspotService.createHotspot(req.body, req.user);
    sendResponse(res, { httpStatusCode: status.CREATED, success: true, message: "Hotspot created successfully", data: result });
})

const getAllHotspots = catchAsync(async (req: Request, res: Response) => {
    const result = await HotspotService.getAllHotspots(req.user, req.query as Record<string, string>);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Hotspots fetched successfully", data: result });
})

const getHotspotById = catchAsync(async (req: Request, res: Response) => {
    const result = await HotspotService.getHotspotById(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Hotspot fetched successfully", data: result });
})

const updateHotspot = catchAsync(async (req: Request, res: Response) => {
    const result = await HotspotService.updateHotspot(req.params.id as string, req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Hotspot updated successfully", data: result });
})

const deleteHotspot = catchAsync(async (req: Request, res: Response) => {
    const result = await HotspotService.deleteHotspot(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Hotspot deleted successfully", data: result });
})

export const HotspotController = {
    createHotspot,
    getAllHotspots,
    getHotspotById,
    updateHotspot,
    deleteHotspot,
}
