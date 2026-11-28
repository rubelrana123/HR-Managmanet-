import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { BranchService } from "./branch.service";

const createBranch = catchAsync(
    async (req: Request, res: Response) => {
        const result = await BranchService.createBranch(req.body, req.user);

        sendResponse(res, {
            httpStatusCode: status.CREATED,
            success: true,
            message: "Branch created successfully",
            data: result,
        })
    }
)

const getAllBranches = catchAsync(
    async (req: Request, res: Response) => {
        const result = await BranchService.getAllBranches(req.user, req.query.companyId as string | undefined);

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Branches fetched successfully",
            data: result,
        })
    }
)

const getBranchById = catchAsync(
    async (req: Request, res: Response) => {
        const result = await BranchService.getBranchById(req.params.id as string, req.user);

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Branch fetched successfully",
            data: result,
        })
    }
)

const updateBranch = catchAsync(
    async (req: Request, res: Response) => {
        const result = await BranchService.updateBranch(req.params.id as string, req.body, req.user);

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Branch updated successfully",
            data: result,
        })
    }
)

const deleteBranch = catchAsync(
    async (req: Request, res: Response) => {
        const result = await BranchService.deleteBranch(req.params.id as string, req.user);

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Branch deleted successfully",
            data: result,
        })
    }
)

export const BranchController = {
    createBranch,
    getAllBranches,
    getBranchById,
    updateBranch,
    deleteBranch,
}
