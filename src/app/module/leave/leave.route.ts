import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { LeaveController } from "./leave.controller";
import { applyLeaveZodSchema, decideLeaveZodSchema, updateMyLeaveZodSchema, upsertLeaveBalanceZodSchema } from "./leave.validation";

const router = Router();

const withEmployeeProfile = [Role.ADMIN, Role.EMPLOYEE];
// EMPLOYEE = supervisor of the requester (direct subordinates only)

// requester (mobile app); apply + preview also take employeeId for HR / admin / super admin (apply on behalf)
const applicants = [Role.SUPER_ADMIN, ...withEmployeeProfile];
router.post("/", checkAuth(...applicants), validateRequest(applyLeaveZodSchema), LeaveController.applyLeave);
router.get("/my", checkAuth(...withEmployeeProfile), LeaveController.getMyLeaves);
router.get("/my/balances", checkAuth(...withEmployeeProfile), LeaveController.getMyBalances);
router.get("/my/preview", checkAuth(...applicants), LeaveController.previewLeave);
router.patch("/:id/cancel", checkAuth(...withEmployeeProfile), LeaveController.cancelLeave);
// edit my own pending application
router.patch("/my/:id", checkAuth(...withEmployeeProfile), validateRequest(updateMyLeaveZodSchema), LeaveController.updateMyLeave);

// balances admin (before /:id)
router.get("/balances", checkPermission("leave.balances.read"), LeaveController.getEmployeeBalances);
router.put("/balances", checkPermission("leave.balances.write"), validateRequest(upsertLeaveBalanceZodSchema), LeaveController.upsertLeaveBalance);

// approver queue (?status=PENDING by default)
router.get("/", checkPermission("leave.read"), LeaveController.getAllLeaves);
router.get("/:id", checkPermission("leave.read"), LeaveController.getLeaveById);
router.patch("/:id", checkPermission("leave.approve"), validateRequest(decideLeaveZodSchema), LeaveController.decideLeave);

export const LeaveRoutes = router;
