import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { LeaveTypeController } from "./leaveType.controller";
import { createLeaveTypeZodSchema, updateLeaveTypeZodSchema } from "./leaveType.validation";

const router = Router();

const managers = [Role.SUPER_ADMIN, Role.ADMIN];

router.post("/", checkPermission("leave.settings.write"), validateRequest(createLeaveTypeZodSchema), LeaveTypeController.createLeaveType);
// employees read the list for the apply screen
router.get("/", checkAuth(...managers, Role.EMPLOYEE), LeaveTypeController.getAllLeaveTypes);
router.get("/:id", checkAuth(...managers, Role.EMPLOYEE), LeaveTypeController.getLeaveTypeById);
router.patch("/:id", checkPermission("leave.settings.write"), validateRequest(updateLeaveTypeZodSchema), LeaveTypeController.updateLeaveType);
router.delete("/:id", checkAuth(Role.SUPER_ADMIN, Role.ADMIN), LeaveTypeController.deleteLeaveType);

export const LeaveTypeRoutes = router;
