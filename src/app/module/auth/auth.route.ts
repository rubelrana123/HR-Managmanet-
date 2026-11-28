import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { AuthController } from "./auth.controller";
import { changePasswordZodSchema, loginZodSchema } from "./auth.validation";

const router = Router()

const allRoles = [Role.SUPER_ADMIN, Role.ADMIN, Role.HR_MANAGER, Role.EMPLOYEE];

// No public register route — accounts are created by Admin / HR via /users
router.post("/login", validateRequest(loginZodSchema), AuthController.loginUser)
router.get("/me", checkAuth(...allRoles), AuthController.getMe)
router.post("/refresh-token", AuthController.getNewToken)
router.post("/change-password", checkAuth(...allRoles), validateRequest(changePasswordZodSchema), AuthController.changePassword)
router.post("/logout", checkAuth(...allRoles), AuthController.logoutUser)

export const AuthRoutes = router;
