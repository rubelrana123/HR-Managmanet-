import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { VisitController } from "./visit.controller";
import { endVisitZodSchema, startVisitZodSchema } from "./visit.validation";

const router = Router();

const managers = [Role.SUPER_ADMIN, Role.ADMIN, Role.HR_MANAGER];
// EMPLOYEE here = supervisor view: results are limited to direct subordinates
const managersAndSupervisors = [...managers, Role.EMPLOYEE];
const withEmployeeProfile = [Role.ADMIN, Role.HR_MANAGER, Role.EMPLOYEE];

// mobile app (employee): only while checked in
router.post("/start", checkAuth(...withEmployeeProfile), validateRequest(startVisitZodSchema), VisitController.startVisit);
router.post("/end", checkAuth(...withEmployeeProfile), validateRequest(endVisitZodSchema), VisitController.endVisit);
router.get("/my", checkAuth(...withEmployeeProfile), VisitController.getMyVisits);

// monitoring (?date=YYYY-MM-DD&employeeId=)
router.get("/", checkAuth(...managersAndSupervisors), VisitController.getVisits);

export const VisitRoutes = router;
