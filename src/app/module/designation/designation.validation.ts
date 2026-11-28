import z from "zod";

const designationFields = {
    code: z.string("Designation code is required").min(1, "Designation code is required").max(20, "Designation code must be at most 20 characters"),
    name: z.string("Designation name is required").min(2, "Designation name must be at least 2 characters").max(100, "Designation name must be at most 100 characters"),
    shortName: z.string("Short name must be string").max(20, "Short name must be at most 20 characters").optional(),
    position: z.int("Position must be an integer").nonnegative("Position cannot be negative").optional(),
    isActive: z.boolean("isActive must be a boolean").optional(),
}

export const createDesignationZodSchema = z.object({
    companyId: z.uuid("Company ID must be a valid UUID").optional(),
    ...designationFields,
})

export const updateDesignationZodSchema = z.object(designationFields).partial()
