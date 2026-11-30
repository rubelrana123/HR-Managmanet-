import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { VisitApplicationController } from "./visitApplication.controller";
import { applyVisitZodSchema, decideVisitZodSchema } from "./visitApplication.validation";

const router = Router();

const managers = [Role.SUPER_ADMIN, Role.ADMIN, Role.HR_MANAGER];
const withEmployeeProfile = [Role.ADMIN, Role.HR_MANAGER, Role.EMPLOYEE];
// EMPLOYEE = supervisor of the requester (direct subordinates only)
const approvers = [...managers, Role.EMPLOYEE];

// requester (mobile app); apply + preview also take employeeId for HR / admin / super admin (apply on behalf)
const applicants = [Role.SUPER_ADMIN, ...withEmployeeProfile];
router.post("/", checkAuth(...applicants), validateRequest(applyVisitZodSchema), VisitApplicationController.applyVisit);
router.get("/my", checkAuth(...withEmployeeProfile), VisitApplicationController.getMyVisits);
router.patch("/:id/cancel", checkAuth(...withEmployeeProfile), VisitApplicationController.cancelVisit);

// approver queue (?status=PENDING by default)
router.get("/", checkAuth(...approvers), VisitApplicationController.getAllVisits);
router.patch("/:id", checkAuth(...approvers), validateRequest(decideVisitZodSchema), VisitApplicationController.decideVisit);

export const VisitApplicationRoutes = router;
