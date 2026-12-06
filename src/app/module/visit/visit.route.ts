import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { VisitController } from "./visit.controller";
import { endVisitZodSchema, startVisitZodSchema } from "./visit.validation";

const router = Router();

// EMPLOYEE here = supervisor view: results are limited to direct subordinates
const withEmployeeProfile = [Role.ADMIN, Role.EMPLOYEE];

// mobile app (employee): only while checked in
router.post("/start", checkAuth(...withEmployeeProfile), validateRequest(startVisitZodSchema), VisitController.startVisit);
router.post("/end", checkAuth(...withEmployeeProfile), validateRequest(endVisitZodSchema), VisitController.endVisit);
router.get("/my", checkAuth(...withEmployeeProfile), VisitController.getMyVisits);

// monitoring (?date=YYYY-MM-DD&employeeId=)
router.get("/", checkPermission("visits.read"), VisitController.getVisits);

export const VisitRoutes = router;
