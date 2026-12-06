import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { LeavePolicyController } from "./leavePolicy.controller";
import { encashmentPolicyZodSchema, processPolicyZodSchema } from "./leavePolicy.validation";

// policies change everyone's leave rules: only admins may save them
const admins = [Role.SUPER_ADMIN, Role.ADMIN];

const processRouter = Router();
processRouter.get("/", checkPermission("leave.settings.read"), LeavePolicyController.getProcessPolicy);
processRouter.put("/", checkAuth(...admins), validateRequest(processPolicyZodSchema), LeavePolicyController.saveProcessPolicy);

const encashmentRouter = Router();
encashmentRouter.get("/", checkPermission("leave.settings.read"), LeavePolicyController.getEncashmentPolicy);
encashmentRouter.put("/", checkAuth(...admins), validateRequest(encashmentPolicyZodSchema), LeavePolicyController.saveEncashmentPolicy);

export const LeaveProcessPolicyRoutes = processRouter;
export const LeaveEncashmentPolicyRoutes = encashmentRouter;
