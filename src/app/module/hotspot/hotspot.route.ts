import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth, checkPermission } from "../../middleware/checkAuth";
import { validateRequest } from "../../middleware/validateRequest";
import { HotspotController } from "./hotspot.controller";
import { createHotspotZodSchema, updateHotspotZodSchema } from "./hotspot.validation";

const router = Router();

const managers = [Role.SUPER_ADMIN, Role.ADMIN];

router.post("/", checkPermission("attendance.settings.write"), validateRequest(createHotspotZodSchema), HotspotController.createHotspot);
// employees see hotspots so the app can show "inside / outside zone"
router.get("/", checkAuth(...managers, Role.EMPLOYEE), HotspotController.getAllHotspots);
router.get("/:id", checkAuth(...managers, Role.EMPLOYEE), HotspotController.getHotspotById);
router.patch("/:id", checkPermission("attendance.settings.write"), validateRequest(updateHotspotZodSchema), HotspotController.updateHotspot);
router.delete("/:id", checkPermission("attendance.settings.write"), HotspotController.deleteHotspot);

export const HotspotRoutes = router;
