import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { LeaveEncashmentController } from "./leaveEncashment.controller";
import { createEncashmentZodSchema } from "./leaveEncashment.validation";

const router = Router();


router.get("/encashable", checkPermission("leave.encashment.read"), LeaveEncashmentController.getEncashable);
router.get("/", checkPermission("leave.encashment.read"), LeaveEncashmentController.getEncashments);
router.post("/", checkPermission("leave.encashment.write"), validateRequest(createEncashmentZodSchema), LeaveEncashmentController.createEncashment);
router.delete("/:id", checkAuth(Role.SUPER_ADMIN, Role.ADMIN), LeaveEncashmentController.deleteEncashment);

export const LeaveEncashmentRoutes = router;
