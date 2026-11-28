import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { AttendanceController } from "./attendance.controller";
import {
    createDailyAttendanceZodSchema,
    decideApprovalZodSchema,
    deleteDailyAttendanceZodSchema,
    processAttendanceZodSchema,
    punchZodSchema,
    updateAttendanceConfigurationZodSchema,
    updateDailyAttendanceZodSchema,
} from "./attendance.validation";

const router = Router();

const managers = [Role.SUPER_ADMIN, Role.ADMIN, Role.HR_MANAGER];
// EMPLOYEE here = supervisor view: results are limited to direct subordinates
const managersAndSupervisors = [...managers, Role.EMPLOYEE];
// anyone with an employee profile (HR / admins who are also employees can punch)
const withEmployeeProfile = [Role.ADMIN, Role.HR_MANAGER, Role.EMPLOYEE];

// mobile app (employee)
router.post("/punch", checkAuth(...withEmployeeProfile), validateRequest(punchZodSchema), AttendanceController.punch);
router.get("/my/today", checkAuth(...withEmployeeProfile), AttendanceController.getMyToday);            // home screen: IN or OUT button
router.get("/my", checkAuth(...withEmployeeProfile), AttendanceController.getMyAttendance);              // history (?month=YYYY-MM)
router.get("/my/:date", checkAuth(...withEmployeeProfile), AttendanceController.getMyAttendanceByDate); // one day + punches + requests

// dashboard
router.get("/today", checkAuth(...managersAndSupervisors), AttendanceController.getTodayAttendance);
router.get("/summary", checkAuth(...managersAndSupervisors), AttendanceController.getAttendanceSummary);
router.get("/missed", checkAuth(...managersAndSupervisors), AttendanceController.getMissedAttendance);

// approval queue for out-of-zone punches
router.get("/approvals", checkAuth(...managersAndSupervisors), AttendanceController.getApprovals);
router.patch("/approvals/:id", checkAuth(...managersAndSupervisors), validateRequest(decideApprovalZodSchema), AttendanceController.decideApproval);

// processing & settings
router.post("/process", checkAuth(...managers), validateRequest(processAttendanceZodSchema), AttendanceController.processAttendance);
router.get("/configuration", checkAuth(...managers), AttendanceController.getConfiguration);
router.patch("/configuration", checkAuth(Role.SUPER_ADMIN, Role.ADMIN), validateRequest(updateAttendanceConfigurationZodSchema), AttendanceController.updateConfiguration);
router.get("/deletions", checkAuth(...managers), AttendanceController.getDeletions);

// daily records
router.get("/daily", checkAuth(...managersAndSupervisors), AttendanceController.getDailyAttendance);
router.post("/daily", checkAuth(...managers), validateRequest(createDailyAttendanceZodSchema), AttendanceController.createDailyAttendance);
router.get("/daily/:id", checkAuth(...managersAndSupervisors), AttendanceController.getDailyAttendanceById);
router.patch("/daily/:id", checkAuth(...managers), validateRequest(updateDailyAttendanceZodSchema), AttendanceController.updateDailyAttendance);
router.delete("/daily/:id", checkAuth(...managers), validateRequest(deleteDailyAttendanceZodSchema), AttendanceController.deleteDailyAttendance);

export const AttendanceRoutes = router;
