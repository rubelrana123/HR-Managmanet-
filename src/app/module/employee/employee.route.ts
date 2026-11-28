import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { EmployeeController } from "./employee.controller";
import { updateEmployeeZodSchema } from "./employee.validation";

const router = Router();

const managers = [Role.SUPER_ADMIN, Role.ADMIN, Role.HR_MANAGER];

// create → POST /users/create-employee
// own profile → GET /auth/me
router.get("/",
    checkAuth(...managers),
    EmployeeController.getAllEmployees);
router.get("/:id",
    checkAuth(...managers),
    EmployeeController.getEmployeeById);
router.patch("/:id",
    checkAuth(...managers),
    validateRequest(updateEmployeeZodSchema),
    EmployeeController.updateEmployee);
router.delete("/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN),
    EmployeeController.deleteEmployee);

export const EmployeeRoutes = router;
