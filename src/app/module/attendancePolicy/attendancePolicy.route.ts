import { Router } from "express";
import { checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { AttendancePolicyController } from "./attendancePolicy.controller";
import { createAttendancePolicyZodSchema, createPolicyMappingZodSchema, updateAttendancePolicyZodSchema } from "./attendancePolicy.validation";


// /attendance-policies
const policyRouter = Router();

policyRouter.post("/", checkPermission("attendance.settings.write"), validateRequest(createAttendancePolicyZodSchema), AttendancePolicyController.createPolicy);
policyRouter.get("/", checkPermission("attendance.settings.read"), AttendancePolicyController.getAllPolicies);
policyRouter.get("/:id", checkPermission("attendance.settings.read"), AttendancePolicyController.getPolicyById);
policyRouter.patch("/:id", checkPermission("attendance.settings.write"), validateRequest(updateAttendancePolicyZodSchema), AttendancePolicyController.updatePolicy);
policyRouter.delete("/:id", checkPermission("attendance.settings.delete"), AttendancePolicyController.deletePolicy);

// /attendance-policy-mappings
const mappingRouter = Router();

mappingRouter.post("/", checkPermission("attendance.settings.write"), validateRequest(createPolicyMappingZodSchema), AttendancePolicyController.createMapping);
mappingRouter.get("/", checkPermission("attendance.settings.read"), AttendancePolicyController.getAllMappings);
mappingRouter.delete("/:id", checkPermission("attendance.settings.write"), AttendancePolicyController.deleteMapping);

export const AttendancePolicyRoutes = policyRouter;
export const AttendancePolicyMappingRoutes = mappingRouter;
