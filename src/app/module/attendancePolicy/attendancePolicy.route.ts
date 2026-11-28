import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { AttendancePolicyController } from "./attendancePolicy.controller";
import { createAttendancePolicyZodSchema, createPolicyMappingZodSchema, updateAttendancePolicyZodSchema } from "./attendancePolicy.validation";

const managers = [Role.SUPER_ADMIN, Role.ADMIN, Role.HR_MANAGER];

// /attendance-policies
const policyRouter = Router();

policyRouter.post("/", checkAuth(...managers), validateRequest(createAttendancePolicyZodSchema), AttendancePolicyController.createPolicy);
policyRouter.get("/", checkAuth(...managers), AttendancePolicyController.getAllPolicies);
policyRouter.get("/:id", checkAuth(...managers), AttendancePolicyController.getPolicyById);
policyRouter.patch("/:id", checkAuth(...managers), validateRequest(updateAttendancePolicyZodSchema), AttendancePolicyController.updatePolicy);
policyRouter.delete("/:id", checkAuth(Role.SUPER_ADMIN, Role.ADMIN), AttendancePolicyController.deletePolicy);

// /attendance-policy-mappings
const mappingRouter = Router();

mappingRouter.post("/", checkAuth(...managers), validateRequest(createPolicyMappingZodSchema), AttendancePolicyController.createMapping);
mappingRouter.get("/", checkAuth(...managers), AttendancePolicyController.getAllMappings);
mappingRouter.delete("/:id", checkAuth(...managers), AttendancePolicyController.deleteMapping);

export const AttendancePolicyRoutes = policyRouter;
export const AttendancePolicyMappingRoutes = mappingRouter;
