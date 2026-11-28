import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { TrackingController } from "./tracking.controller";
import { pingZodSchema, setTrackingZodSchema } from "./tracking.validation";

const router = Router();

const managers = [Role.SUPER_ADMIN, Role.ADMIN, Role.HR_MANAGER];
// EMPLOYEE here = supervisor view: results are limited to direct subordinates
const managersAndSupervisors = [...managers, Role.EMPLOYEE];
const withEmployeeProfile = [Role.ADMIN, Role.HR_MANAGER, Role.EMPLOYEE];

// mobile app (employee): points are stored only while checked in
router.get("/my", checkAuth(...withEmployeeProfile), TrackingController.getMyStatus);
router.get("/my/timeline", checkAuth(...withEmployeeProfile), TrackingController.getMyTimeline);
router.post("/ping", checkAuth(...withEmployeeProfile), validateRequest(pingZodSchema), TrackingController.ping);

// monitoring
router.get("/live", checkAuth(...managersAndSupervisors), TrackingController.getLive);
router.get("/history/:employeeId", checkAuth(...managersAndSupervisors), TrackingController.getHistory);
router.get("/timeline/:employeeId", checkAuth(...managersAndSupervisors), TrackingController.getTimeline);
router.patch("/employees/:employeeId", checkAuth(...managers), validateRequest(setTrackingZodSchema), TrackingController.setTracking);

export const TrackingRoutes = router;
