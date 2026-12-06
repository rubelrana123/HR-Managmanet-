import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { BranchController } from "./branch.controller";
import { createBranchZodSchema, updateBranchZodSchema } from "./branch.validation";

const router = Router();

const managers = [Role.SUPER_ADMIN, Role.ADMIN];

router.post("/",
    checkPermission("organization.write"),
    validateRequest(createBranchZodSchema),
    BranchController.createBranch);
router.get("/",
    checkAuth(...managers, Role.EMPLOYEE),
    BranchController.getAllBranches);
router.get("/:id",
    checkAuth(...managers, Role.EMPLOYEE),
    BranchController.getBranchById);
router.patch("/:id",
    checkPermission("organization.write"),
    validateRequest(updateBranchZodSchema),
    BranchController.updateBranch);
router.delete("/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN),
    BranchController.deleteBranch);

export const BranchRoutes = router;
