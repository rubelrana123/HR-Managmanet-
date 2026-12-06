import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { LeaveGroupService } from "./leaveGroup.service";
import { leaveGroupQuerySchema, membersQuerySchema } from "./leaveGroup.validation";

const createLeaveGroup = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveGroupService.createLeaveGroup(req.body, req.user);
    sendResponse(res, { httpStatusCode: status.CREATED, success: true, message: "Leave group created successfully", data: result });
})

const getLeaveGroups = catchAsync(async (req: Request, res: Response) => {
    const { companyId } = leaveGroupQuerySchema.parse(req.query);
    const result = await LeaveGroupService.getLeaveGroups(req.user, companyId);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave groups fetched successfully", data: result });
})

const updateLeaveGroup = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveGroupService.updateLeaveGroup(req.params.id as string, req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave group updated successfully", data: result });
})

const deleteLeaveGroup = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveGroupService.deleteLeaveGroup(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave group deleted successfully", data: result });
})

const assignLeaveGroup = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveGroupService.assignLeaveGroup(req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave group assigned successfully", data: result });
})

const getMembers = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveGroupService.getMembers(req.user, membersQuerySchema.parse(req.query));
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Employees fetched successfully", data: result });
})

export const LeaveGroupController = {
    createLeaveGroup,
    getLeaveGroups,
    updateLeaveGroup,
    deleteLeaveGroup,
    assignLeaveGroup,
    getMembers,
}
