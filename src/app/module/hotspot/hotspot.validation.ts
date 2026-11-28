import z from "zod";

const hotspotFields = {
    branchId: z.uuid("Branch ID must be a valid UUID"),
    name: z.string("Hotspot name is required").min(2, "Hotspot name must be at least 2 characters").max(100, "Hotspot name must be at most 100 characters"),
    latitude: z.number("Latitude must be a number").min(-90).max(90),
    longitude: z.number("Longitude must be a number").min(-180).max(180),
    address: z.string("Address must be string").max(255).optional(),
    // spec 5.2: "Validate radius > 0" (RootTop's Khamarbari hotspot was 0 m)
    approvalRadius: z.int("Radius must be an integer (metres)").positive("Radius must be more than 0 m").max(50_000, "Radius must be at most 50 km"),
    remoteAttendanceAllowed: z.boolean().optional(),
    approvalRequiredForOtherBranchEmployees: z.boolean().optional(),
    isActive: z.boolean().optional(),
}

export const createHotspotZodSchema = z.object({
    companyId: z.uuid("Company ID must be a valid UUID").optional(),
    ...hotspotFields,
})

export const updateHotspotZodSchema = z.object(hotspotFields).partial()
