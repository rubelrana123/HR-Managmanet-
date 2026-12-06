import { Router } from "express";
import { AccessRoutes } from "./access.route";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { UserController } from "./user.controller";
import { createAdminZodSchema, createEmployeeZodSchema, resetPasswordZodSchema } from "./user.validation";

const router = Router();
router.use("/access", AccessRoutes);

// platform owner creates other super admins and company admins
router.post("/create-admin",
    checkAuth(Role.SUPER_ADMIN),
    validateRequest(createAdminZodSchema),
    UserController.createAdmin);

// company admin / HR create employees inside their own company
router.post("/create-employee",
    checkPermission("employees.create"),
    validateRequest(createEmployeeZodSchema),
    UserController.createEmployee);

// admin / HR set a user's password (no email reset); revokes the user's sessions
router.patch("/:userId/reset-password",
    checkPermission("employees.resetPassword"),
    validateRequest(resetPasswordZodSchema),
    UserController.resetUserPassword);

export const UserRoutes = router;
