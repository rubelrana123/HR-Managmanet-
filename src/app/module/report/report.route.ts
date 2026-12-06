import { Router } from "express";
import { checkPermission } from "../../middleware/checkAuth";
import { ReportController } from "./report.controller";

const router = Router();

// EMPLOYEE = supervisor: results are limited to direct subordinates

// attendance (≤ 92 days; punches ≤ 31 days)
router.get("/attendance/daily", checkPermission("attendance.reports"), ReportController.daily);
router.get("/attendance/summary", checkPermission("attendance.reports"), ReportController.summary);
router.get("/attendance/punches", checkPermission("attendance.reports"), ReportController.punches);
router.get("/attendance/policy-assignment", checkPermission("attendance.policyReport"), ReportController.policyAssignment);

// leave (≤ 366 days)
router.get("/leave/balances", checkPermission("leave.reports"), ReportController.leaveBalances);
router.get("/leave/applications", checkPermission("leave.reports"), ReportController.leaveApplications);
router.get("/leave/visits", checkPermission("visits.reports"), ReportController.visits);
router.get("/leave/adjustments", checkPermission("leave.adjustmentReport"), ReportController.leaveAdjustments);

export const ReportRoutes = router;
