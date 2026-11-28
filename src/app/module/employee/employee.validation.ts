import z from "zod";
import { BloodGroup, Gender, JobStatus, MaritalStatus } from "../../../generated/prisma/enums";

export const updateEmployeeZodSchema = z.object({
    employee: z.object({
        firstName: z.string("First name must be string").min(1).max(50, "First name must be at most 50 characters").optional(),
        middleName: z.string("Middle name must be string").max(50).optional(),
        lastName: z.string("Last name must be string").max(50).optional(),
        mobileNumber: z.string("Mobile number must be string").min(11, "Mobile number must be at least 11 characters").max(14, "Mobile number must be at most 14 characters").optional(),
        profilePhoto: z.url("Profile photo must be a valid URL").optional(),
        gender: z.enum(Gender, "Gender must be MALE, FEMALE or OTHER").optional(),
        dateOfBirth: z.coerce.date("Date of birth must be a valid date").optional(),
        joinDate: z.coerce.date("Join date must be a valid date").optional(),
        nidOrSsn: z.string("NID must be string").optional(),
        nationality: z.string("Nationality must be string").optional(),
        maritalStatus: z.enum(MaritalStatus, "Invalid marital status").optional(),
        bloodGroup: z.enum(BloodGroup, "Invalid blood group").optional(),
        religion: z.string("Religion must be string").optional(),
        jobStatus: z.enum(JobStatus, "Invalid job status").optional(),
        isForeigner: z.boolean("isForeigner must be a boolean").optional(),
        hideInDirectory: z.boolean("hideInDirectory must be a boolean").optional(),
        separationDate: z.coerce.date("Separation date must be a valid date").optional(),
        // null = unassign
        branchId: z.uuid("Branch ID must be a valid UUID").nullable().optional(),
        departmentId: z.uuid("Department ID must be a valid UUID").nullable().optional(),
        designationId: z.uuid("Designation ID must be a valid UUID").nullable().optional(),
        supervisorId: z.uuid("Supervisor ID must be a valid UUID").nullable().optional(),
    }).optional(),
})
