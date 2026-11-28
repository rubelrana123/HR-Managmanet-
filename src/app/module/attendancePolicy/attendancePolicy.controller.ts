import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { AttendancePolicyService } from "./attendancePolicy.service";

const createPolicy = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendancePolicyService.createPolicy(req.body, req.user);
    sendResponse(res, { httpStatusCode: status.CREATED, success: true, message: "Attendance policy created successfully", data: result });
})

const getAllPolicies = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendancePolicyService.getAllPolicies(req.user, req.query.companyId as string | undefined);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Attendance policies fetched successfully", data: result });
})

const getPolicyById = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendancePolicyService.getPolicyById(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Attendance policy fetched successfully", data: result });
})

const updatePolicy = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendancePolicyService.updatePolicy(req.params.id as string, req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Attendance policy updated successfully", data: result });
})

const deletePolicy = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendancePolicyService.deletePolicy(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Attendance policy deleted successfully", data: result });
})

const createMapping = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendancePolicyService.createMapping(req.body, req.user);
    sendResponse(res, { httpStatusCode: status.CREATED, success: true, message: "Policy mapped successfully", data: result });
})

const getAllMappings = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendancePolicyService.getAllMappings(req.user, req.query as Record<string, string>);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Policy mappings fetched successfully", data: result });
})

const deleteMapping = catchAsync(async (req: Request, res: Response) => {
    const result = await AttendancePolicyService.deleteMapping(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Policy mapping deleted successfully", data: result });
})

export const AttendancePolicyController = {
    createPolicy,
    getAllPolicies,
    getPolicyById,
    updatePolicy,
    deletePolicy,
    createMapping,
    getAllMappings,
    deleteMapping,
}
