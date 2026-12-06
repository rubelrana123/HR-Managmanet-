import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { TrackingController } from "./tracking.controller";
import { pingZodSchema, setTrackingZodSchema } from "./tracking.validation";

const router = Router();

// EMPLOYEE here = supervisor view: results are limited to direct subordinates
const withEmployeeProfile = [Role.ADMIN, Role.EMPLOYEE];

// mobile app (employee): points are stored only while checked in
router.get("/my", checkAuth(...withEmployeeProfile), TrackingController.getMyStatus);
router.get("/my/timeline", checkAuth(...withEmployeeProfile), TrackingController.getMyTimeline);
router.post("/ping", checkAuth(...withEmployeeProfile), validateRequest(pingZodSchema), TrackingController.ping);

// monitoring
router.get("/live", checkPermission("tracking.read"), TrackingController.getLive);
router.get("/history/:employeeId", checkPermission("tracking.read"), TrackingController.getHistory);
router.get("/timeline/:employeeId", checkPermission("tracking.read"), TrackingController.getTimeline);
router.patch("/employees/:employeeId", checkPermission("tracking.write"), validateRequest(setTrackingZodSchema), TrackingController.setTracking);

export const TrackingRoutes = router;
