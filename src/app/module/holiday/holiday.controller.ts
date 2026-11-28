import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { IHolidayQuery } from "./holiday.interface";
import { HolidayService } from "./holiday.service";

const createHoliday = catchAsync(async (req: Request, res: Response) => {
    const result = await HolidayService.createHoliday(req.body, req.user);
    sendResponse(res, { httpStatusCode: status.CREATED, success: true, message: "Holiday created successfully", data: result });
})

// GET /holidays?year=2026  or  ?fromDate=2026-01-01&toDate=2026-03-31
const getAllHolidays = catchAsync(async (req: Request, res: Response) => {
    const result = await HolidayService.getAllHolidays(req.user, req.query as IHolidayQuery);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Holidays fetched successfully", data: result });
})

const getHolidayById = catchAsync(async (req: Request, res: Response) => {
    const result = await HolidayService.getHolidayById(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Holiday fetched successfully", data: result });
})

const updateHoliday = catchAsync(async (req: Request, res: Response) => {
    const result = await HolidayService.updateHoliday(req.params.id as string, req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Holiday updated successfully", data: result });
})

const deleteHoliday = catchAsync(async (req: Request, res: Response) => {
    const result = await HolidayService.deleteHoliday(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Holiday deleted successfully", data: result });
})

export const HolidayController = {
    createHoliday,
    getAllHolidays,
    getHolidayById,
    updateHoliday,
    deleteHoliday,
}
