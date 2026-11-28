import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { DesignationService } from "./designation.service";

const createDesignation = catchAsync(
    async (req: Request, res: Response) => {
        const result = await DesignationService.createDesignation(req.body, req.user);

        sendResponse(res, {
            httpStatusCode: status.CREATED,
            success: true,
            message: "Designation created successfully",
            data: result,
        })
    }
)

const getAllDesignations = catchAsync(
    async (req: Request, res: Response) => {
        const result = await DesignationService.getAllDesignations(req.user, req.query.companyId as string | undefined);

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Designations fetched successfully",
            data: result,
        })
    }
)

const getDesignationById = catchAsync(
    async (req: Request, res: Response) => {
        const result = await DesignationService.getDesignationById(req.params.id as string, req.user);

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Designation fetched successfully",
            data: result,
        })
    }
)

const updateDesignation = catchAsync(
    async (req: Request, res: Response) => {
        const result = await DesignationService.updateDesignation(req.params.id as string, req.body, req.user);

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Designation updated successfully",
            data: result,
        })
    }
)

const deleteDesignation = catchAsync(
    async (req: Request, res: Response) => {
        const result = await DesignationService.deleteDesignation(req.params.id as string, req.user);

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Designation deleted successfully",
            data: result,
        })
    }
)

export const DesignationController = {
    createDesignation,
    getAllDesignations,
    getDesignationById,
    updateDesignation,
    deleteDesignation,
}
