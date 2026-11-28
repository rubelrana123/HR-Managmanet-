import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { DesignationController } from "./designation.controller";
import { createDesignationZodSchema, updateDesignationZodSchema } from "./designation.validation";

const router = Router();

const managers = [Role.SUPER_ADMIN, Role.ADMIN, Role.HR_MANAGER];

router.post("/",
    checkAuth(...managers),
    validateRequest(createDesignationZodSchema),
    DesignationController.createDesignation);
router.get("/",
    checkAuth(...managers, Role.EMPLOYEE),
    DesignationController.getAllDesignations);
router.get("/:id",
    checkAuth(...managers, Role.EMPLOYEE),
    DesignationController.getDesignationById);
router.patch("/:id",
    checkAuth(...managers),
    validateRequest(updateDesignationZodSchema),
    DesignationController.updateDesignation);
router.delete("/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN),
    DesignationController.deleteDesignation);

export const DesignationRoutes = router;
