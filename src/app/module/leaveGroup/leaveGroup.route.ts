import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { LeaveGroupController } from "./leaveGroup.controller";
import { assignLeaveGroupZodSchema, createLeaveGroupZodSchema, updateLeaveGroupZodSchema } from "./leaveGroup.validation";

const router = Router();


// fixed paths before "/:id"
router.get("/members", checkPermission("leave.settings.read"), LeaveGroupController.getMembers);
router.put("/assign", checkPermission("leave.settings.write"), validateRequest(assignLeaveGroupZodSchema), LeaveGroupController.assignLeaveGroup);

router.post("/", checkPermission("leave.settings.write"), validateRequest(createLeaveGroupZodSchema), LeaveGroupController.createLeaveGroup);
router.get("/", checkPermission("leave.settings.read"), LeaveGroupController.getLeaveGroups);
router.patch("/:id", checkPermission("leave.settings.write"), validateRequest(updateLeaveGroupZodSchema), LeaveGroupController.updateLeaveGroup);
router.delete("/:id", checkAuth(Role.SUPER_ADMIN, Role.ADMIN), LeaveGroupController.deleteLeaveGroup);

export const LeaveGroupRoutes = router;
