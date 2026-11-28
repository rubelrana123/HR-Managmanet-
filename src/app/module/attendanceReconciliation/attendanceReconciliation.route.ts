import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { AttendanceReconciliationController } from "./attendanceReconciliation.controller";
import { createReconciliationZodSchema, decideReconciliationZodSchema } from "./attendanceReconciliation.validation";

const router = Router();

const withEmployeeProfile = [Role.ADMIN, Role.HR_MANAGER, Role.EMPLOYEE];
// EMPLOYEE = supervisor of the requester
const approvers = [Role.SUPER_ADMIN, Role.ADMIN, Role.HR_MANAGER, Role.EMPLOYEE];

// requester
router.post("/", checkAuth(...withEmployeeProfile), validateRequest(createReconciliationZodSchema), AttendanceReconciliationController.createReconciliation);
router.get("/my/eligibility", checkAuth(...withEmployeeProfile), AttendanceReconciliationController.getMyEligibility);
router.get("/my", checkAuth(...withEmployeeProfile), AttendanceReconciliationController.getMyReconciliations);
router.patch("/:id/cancel", checkAuth(...withEmployeeProfile), AttendanceReconciliationController.cancelReconciliation);

// approver queue  (?status=PENDING by default)
router.get("/", checkAuth(...approvers), AttendanceReconciliationController.getAllReconciliations);
router.get("/:id", checkAuth(...approvers), AttendanceReconciliationController.getReconciliationById);
router.patch("/:id", checkAuth(...approvers), validateRequest(decideReconciliationZodSchema), AttendanceReconciliationController.decideReconciliation);

export const AttendanceReconciliationRoutes = router;
