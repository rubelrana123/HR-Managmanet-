import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { EmployeeController } from "./employee.controller";
import { EmployeeRecordsRoutes } from "./employeeRecords.route";
import { updateEmployeeZodSchema } from "./employee.validation";

const router = Router();


// create → POST /users/create-employee
// own profile → GET /auth/me
router.get("/",
    checkPermission("employees.read", ["leave.applyFor", "visits.applyFor", "attendance.write", "leave.balances.read",
        "leave.encashment.read", "attendance.read", "attendance.reports", "leave.reports", "visits.reports"]),
    EmployeeController.getAllEmployees);
router.get("/:id",
    checkPermission("employees.read"),
    EmployeeController.getEmployeeById);
router.patch("/:id",
    checkPermission("employees.write"),
    validateRequest(updateEmployeeZodSchema),
    EmployeeController.updateEmployee);
router.delete("/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN),
    EmployeeController.deleteEmployee);

router.use("/:id", EmployeeRecordsRoutes);

export const EmployeeRoutes = router;
