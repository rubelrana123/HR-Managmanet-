import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { DepartmentController } from "./department.controller";
import { createDepartmentZodSchema, updateDepartmentZodSchema } from "./department.validation";

const router = Router();

const managers = [Role.SUPER_ADMIN, Role.ADMIN];

router.post("/",
    checkPermission("organization.write"),
    validateRequest(createDepartmentZodSchema),
    DepartmentController.createDepartment);
router.get("/",
    checkAuth(...managers, Role.EMPLOYEE),
    DepartmentController.getAllDepartments);
router.get("/:id",
    checkAuth(...managers, Role.EMPLOYEE),
    DepartmentController.getDepartmentById);
router.patch("/:id",
    checkPermission("organization.write"),
    validateRequest(updateDepartmentZodSchema),
    DepartmentController.updateDepartment);
router.delete("/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN),
    DepartmentController.deleteDepartment);

export const DepartmentRoutes = router;
