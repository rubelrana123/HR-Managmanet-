import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { HolidayController } from "./holiday.controller";
import { createHolidayZodSchema, updateHolidayZodSchema } from "./holiday.validation";

const router = Router();

const managers = [Role.SUPER_ADMIN, Role.ADMIN];

router.post("/", checkPermission("attendance.settings.write"), validateRequest(createHolidayZodSchema), HolidayController.createHoliday);
// employees can see the holiday calendar
router.get("/", checkAuth(...managers, Role.EMPLOYEE), HolidayController.getAllHolidays);
router.get("/:id", checkAuth(...managers, Role.EMPLOYEE), HolidayController.getHolidayById);
router.patch("/:id", checkPermission("attendance.settings.write"), validateRequest(updateHolidayZodSchema), HolidayController.updateHoliday);
router.delete("/:id", checkPermission("attendance.settings.write"), HolidayController.deleteHoliday);

export const HolidayRoutes = router;
