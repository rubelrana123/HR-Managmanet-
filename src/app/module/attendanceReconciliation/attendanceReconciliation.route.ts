import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { AttendanceReconciliationController } from "./attendanceReconciliation.controller";
import { createReconciliationZodSchema, decideReconciliationZodSchema } from "./attendanceReconciliation.validation";

const router = Router();

const withEmployeeProfile = [Role.ADMIN, Role.EMPLOYEE];
// EMPLOYEE = supervisor of the requester

// requester
router.post("/", checkAuth(...withEmployeeProfile), validateRequest(createReconciliationZodSchema), AttendanceReconciliationController.createReconciliation);
router.get("/my/eligibility", checkAuth(...withEmployeeProfile), AttendanceReconciliationController.getMyEligibility);
router.get("/my", checkAuth(...withEmployeeProfile), AttendanceReconciliationController.getMyReconciliations);
router.patch("/:id/cancel", checkAuth(...withEmployeeProfile), AttendanceReconciliationController.cancelReconciliation);

// approver queue  (?status=PENDING by default)
router.get("/", checkPermission("attendance.read"), AttendanceReconciliationController.getAllReconciliations);
router.get("/:id", checkPermission("attendance.read"), AttendanceReconciliationController.getReconciliationById);
router.patch("/:id", checkPermission("attendance.reconciliation.approve"), validateRequest(decideReconciliationZodSchema), AttendanceReconciliationController.decideReconciliation);

export const AttendanceReconciliationRoutes = router;
