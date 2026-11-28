import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { LeaveService } from "./leave.service";
import { balanceQuerySchema, leavePreviewQuerySchema, leaveQuerySchema, myBalanceQuerySchema, myLeaveQuerySchema } from "./leave.validation";

// ───────────── employee ─────────────

const previewLeave = catchAsync(async (req: Request, res: Response) => {
    const query = leavePreviewQuerySchema.parse(req.query);
    const result = await LeaveService.previewLeave(req.user, query);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave preview calculated successfully", data: result });
})

const applyLeave = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveService.applyLeave(req.user, req.body);
    sendResponse(res, { httpStatusCode: status.CREATED, success: true, message: "Leave application submitted successfully", data: result });
})

const getMyLeaves = catchAsync(async (req: Request, res: Response) => {
    const query = myLeaveQuerySchema.parse(req.query);
    const result = await LeaveService.getMyLeaves(req.user, query);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave applications fetched successfully", data: result });
})

const getMyBalances = catchAsync(async (req: Request, res: Response) => {
    const { year } = myBalanceQuerySchema.parse(req.query);
    const result = await LeaveService.getMyBalances(req.user, year);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave balances fetched successfully", data: result });
})

const updateMyLeave = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveService.updateMyLeave(req.params.id as string, req.user, req.body);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave application updated successfully", data: result });
})

const cancelLeave = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveService.cancelLeave(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave application cancelled successfully", data: result });
})

// ───────────── approvers ─────────────

const getAllLeaves = catchAsync(async (req: Request, res: Response) => {
    const query = leaveQuerySchema.parse(req.query);
    const result = await LeaveService.getAllLeaves(req.user, query);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave applications fetched successfully", meta: result.meta, data: result.data });
})

const getLeaveById = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveService.getLeaveById(req.params.id as string, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave application fetched successfully", data: result });
})

const decideLeave = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveService.decideLeave(req.params.id as string, req.body, req.user);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: `Leave ${req.body.status.toLowerCase()} successfully`, data: result });
})

// ───────────── balances (managers) ─────────────

const getEmployeeBalances = catchAsync(async (req: Request, res: Response) => {
    const query = balanceQuerySchema.parse(req.query);
    const result = await LeaveService.getEmployeeBalances(req.user, query);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave balances fetched successfully", data: result });
})

const upsertLeaveBalance = catchAsync(async (req: Request, res: Response) => {
    const result = await LeaveService.upsertLeaveBalance(req.user, req.body);
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Leave balance saved successfully", data: result });
})

export const LeaveController = {
    previewLeave,
    applyLeave,
    getMyLeaves,
    getMyBalances,
    cancelLeave,
    updateMyLeave,
    getAllLeaves,
    getLeaveById,
    decideLeave,
    getEmployeeBalances,
    upsertLeaveBalance,
}
