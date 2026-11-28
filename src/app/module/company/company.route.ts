import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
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
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.HR_MANAGER),
    CompanyController.getCompanyById);
router.patch("/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN),
    validateRequest(updateCompanyZodSchema),
    CompanyController.updateCompany);
router.delete("/:id",
    checkAuth(Role.SUPER_ADMIN),
    CompanyController.deleteCompany);

export const CompanyRoutes = router;
