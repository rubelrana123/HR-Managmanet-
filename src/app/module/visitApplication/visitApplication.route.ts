import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { VisitApplicationController } from "./visitApplication.controller";
import { applyVisitZodSchema, decideVisitZodSchema } from "./visitApplication.validation";

const router = Router();

const withEmployeeProfile = [Role.ADMIN, Role.EMPLOYEE];
// EMPLOYEE = supervisor of the requester (direct subordinates only)

// requester (mobile app); apply + preview also take employeeId for HR / admin / super admin (apply on behalf)
const applicants = [Role.SUPER_ADMIN, ...withEmployeeProfile];
router.post("/", checkAuth(...applicants), validateRequest(applyVisitZodSchema), VisitApplicationController.applyVisit);
router.get("/my", checkAuth(...withEmployeeProfile), VisitApplicationController.getMyVisits);
router.patch("/:id/cancel", checkAuth(...withEmployeeProfile), VisitApplicationController.cancelVisit);

// approver queue (?status=PENDING by default)
router.get("/", checkPermission("visits.read"), VisitApplicationController.getAllVisits);
router.patch("/:id", checkPermission("visits.approve"), validateRequest(decideVisitZodSchema), VisitApplicationController.decideVisit);

export const VisitApplicationRoutes = router;
