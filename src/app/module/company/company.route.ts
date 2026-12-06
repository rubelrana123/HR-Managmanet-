import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { CompanyController } from "./company.controller";
import { createCompanyZodSchema, updateCompanyZodSchema } from "./company.validation";

const router = Router();

router.post("/",
    checkAuth(Role.SUPER_ADMIN),
    validateRequest(createCompanyZodSchema),
    CompanyController.createCompany);
router.get("/",
    checkAuth(Role.SUPER_ADMIN),
    CompanyController.getAllCompanies);
router.get("/:id",
    checkPermission("company.read"),
    CompanyController.getCompanyById);
// logo bytes for report letterheads (anyone in the company, so supervisors' exports work too)
router.get("/:id/logo",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.EMPLOYEE),
    CompanyController.getCompanyLogo);
router.patch("/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN),
    validateRequest(updateCompanyZodSchema),
    CompanyController.updateCompany);
router.delete("/:id",
    checkAuth(Role.SUPER_ADMIN),
    CompanyController.deleteCompany);

export const CompanyRoutes = router;
