import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { HolidayController } from "./holiday.controller";
import { createHolidayZodSchema, updateHolidayZodSchema } from "./holiday.validation";

const router = Router();

const managers = [Role.SUPER_ADMIN, Role.ADMIN, Role.HR_MANAGER];

router.post("/", checkAuth(...managers), validateRequest(createHolidayZodSchema), HolidayController.createHoliday);
// employees can see the holiday calendar
router.get("/", checkAuth(...managers, Role.EMPLOYEE), HolidayController.getAllHolidays);
router.get("/:id", checkAuth(...managers, Role.EMPLOYEE), HolidayController.getHolidayById);
router.patch("/:id", checkAuth(...managers), validateRequest(updateHolidayZodSchema), HolidayController.updateHoliday);
router.delete("/:id", checkAuth(...managers), HolidayController.deleteHoliday);

export const HolidayRoutes = router;
