import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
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

// EMPLOYEE here = supervisor view: results are limited to direct subordinates
// anyone with an employee profile (HR / admins who are also employees can punch)
const withEmployeeProfile = [Role.ADMIN, Role.EMPLOYEE];

// mobile app (employee)
router.post("/punch", checkAuth(...withEmployeeProfile), validateRequest(punchZodSchema), AttendanceController.punch);
router.get("/my/today", checkAuth(...withEmployeeProfile), AttendanceController.getMyToday);            // home screen: IN or OUT button
router.get("/my", checkAuth(...withEmployeeProfile), AttendanceController.getMyAttendance);              // history (?month=YYYY-MM)
router.get("/my/:date", checkAuth(...withEmployeeProfile), AttendanceController.getMyAttendanceByDate); // one day + punches + requests

// dashboard
router.get("/today", checkPermission("attendance.read"), AttendanceController.getTodayAttendance);
router.get("/summary", checkPermission("attendance.read"), AttendanceController.getAttendanceSummary);
router.get("/missed", checkPermission("attendance.read"), AttendanceController.getMissedAttendance);

// approval queue for out-of-zone punches
router.get("/approvals", checkPermission("attendance.read"), AttendanceController.getApprovals);
router.patch("/approvals/:id", checkPermission("attendance.approve"), validateRequest(decideApprovalZodSchema), AttendanceController.decideApproval);

// processing & settings
router.post("/process", checkPermission("attendance.write"), validateRequest(processAttendanceZodSchema), AttendanceController.processAttendance);
router.get("/configuration", checkPermission("attendance.settings.read"), AttendanceController.getConfiguration);
router.patch("/configuration", checkPermission("attendance.configuration.write"), validateRequest(updateAttendanceConfigurationZodSchema), AttendanceController.updateConfiguration);
router.get("/deletions", checkPermission("attendance.deletions.read"), AttendanceController.getDeletions);

// daily records
router.get("/daily", checkPermission("attendance.read"), AttendanceController.getDailyAttendance);
router.post("/daily", checkPermission("attendance.write"), validateRequest(createDailyAttendanceZodSchema), AttendanceController.createDailyAttendance);
router.get("/daily/:id", checkPermission("attendance.read"), AttendanceController.getDailyAttendanceById);
router.patch("/daily/:id", checkPermission("attendance.write"), validateRequest(updateDailyAttendanceZodSchema), AttendanceController.updateDailyAttendance);
router.delete("/daily/:id", checkPermission("attendance.write"), validateRequest(deleteDailyAttendanceZodSchema), AttendanceController.deleteDailyAttendance);

export const AttendanceRoutes = router;
