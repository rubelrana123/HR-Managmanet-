import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { UserService } from "./user.service";

const createAdmin = catchAsync(
    async (req: Request, res: Response) => {
        const payload = req.body;

        const result = await UserService.createAdmin(payload);

        sendResponse(res, {
            httpStatusCode: status.CREATED,
            success: true,
            message: "Admin created successfully",
            data: result,
        })
    }
)

const createEmployee = catchAsync(
    async (req: Request, res: Response) => {
        const payload = req.body;

        const result = await UserService.createEmployee(payload, req.user);

        sendResponse(res, {
            httpStatusCode: status.CREATED,
            success: true,
            message: "Employee created successfully",
            data: result,
        })
    }
)

const resetUserPassword = catchAsync(
    async (req: Request, res: Response) => {
        const result = await UserService.resetUserPassword(req.params.userId as string, req.body, req.user);

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Password reset successfully. The user has been logged out of all devices.",
            data: result,
        })
    }
)

export const UserController = {
    createAdmin,
    createEmployee,
    resetUserPassword,
};
