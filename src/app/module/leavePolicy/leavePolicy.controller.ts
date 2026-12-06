import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { LeavePolicyService } from "./leavePolicy.service";
import { policyQuerySchema } from "./leavePolicy.validation";

const getProcessPolicy = catchAsync(async (req: Request, res: Response) => {
    const { companyId } = policyQuerySchema.parse(req.query);
    const result = await LeavePolicyService.getProcessPolicy(req.user, companyId);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave process policy fetched successfully", data: result });
})

const saveProcessPolicy = catchAsync(async (req: Request, res: Response) => {
    const result = await LeavePolicyService.saveProcessPolicy(req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave process policy saved successfully", data: result });
})

const getEncashmentPolicy = catchAsync(async (req: Request, res: Response) => {
    const { companyId } = policyQuerySchema.parse(req.query);
    const result = await LeavePolicyService.getEncashmentPolicy(req.user, companyId);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave encashment policy fetched successfully", data: result });
})

const saveEncashmentPolicy = catchAsync(async (req: Request, res: Response) => {
    const result = await LeavePolicyService.saveEncashmentPolicy(req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave encashment policy saved successfully", data: result });
})

export const LeavePolicyController = {
    getProcessPolicy,
    saveProcessPolicy,
    getEncashmentPolicy,
    saveEncashmentPolicy,
}
