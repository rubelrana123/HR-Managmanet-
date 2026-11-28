import z from "zod";

const departmentFields = {
    code: z.string("Department code is required").min(1, "Department code is required").max(20, "Department code must be at most 20 characters"),
    name: z.string("Department name is required").min(2, "Department name must be at least 2 characters").max(100, "Department name must be at most 100 characters"),
    description: z.string("Description must be string").max(500, "Description must be at most 500 characters").optional(),
    isActive: z.boolean("isActive must be a boolean").optional(),
}

export const createDepartmentZodSchema = z.object({
    companyId: z.uuid("Company ID must be a valid UUID").optional(),
    ...departmentFields,
})

export const updateDepartmentZodSchema = z.object(departmentFields).partial()
