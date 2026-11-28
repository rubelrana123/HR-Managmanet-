import z from "zod";
import { BloodGroup, Gender, JobStatus, MaritalStatus } from "../../../generated/prisma/enums";
import { zEmail, zPassword } from "../../shared/zodHelpers";

const passwordSchema = zPassword();

export const resetPasswordZodSchema = z.object({
    newPassword: zPassword("New password"),
})

export const createAdminZodSchema = z.object({
    password: passwordSchema,
    role: z.enum(["ADMIN", "SUPER_ADMIN"], "Role must be either ADMIN or SUPER_ADMIN"),
    companyId: z.uuid("Company ID must be a valid UUID").optional(),
    admin: z.object({
        name: z.string("Name is required and must be string").min(3, "Name must be at least 3 characters").max(50, "Name must be at most 50 characters"),
        email: zEmail(),
        contactNumber: z.string("Contact number must be string").min(11, "Contact number must be at least 11 characters").max(14, "Contact number must be at most 14 characters").optional(),
        profilePhoto: z.url("Profile photo must be a valid URL").optional(),
    }),
}).refine((data) => data.role !== "ADMIN" || !!data.companyId, {
    message: "companyId is required when creating a company ADMIN",
    path: ["companyId"],
})

export const createEmployeeZodSchema = z.object({
    password: passwordSchema,
    role: z.enum(["EMPLOYEE", "HR_MANAGER"], "Role must be either EMPLOYEE or HR_MANAGER").optional(),
    companyId: z.uuid("Company ID must be a valid UUID").optional(),
    employee: z.object({
        employeeCode: z.string("Employee code is required").min(1, "Employee code is required").max(30, "Employee code must be at most 30 characters"),
        firstName: z.string("First name is required").min(1, "First name is required").max(50, "First name must be at most 50 characters"),
        middleName: z.string("Middle name must be string").max(50).optional(),
        lastName: z.string("Last name must be string").max(50).optional(),
        email: zEmail(),
        mobileNumber: z.string("Mobile number must be string").min(11, "Mobile number must be at least 11 characters").max(14, "Mobile number must be at most 14 characters").optional(),
        profilePhoto: z.url("Profile photo must be a valid URL").optional(),
        gender: z.enum(Gender, "Gender must be MALE, FEMALE or OTHER"),
        dateOfBirth: z.coerce.date("Date of birth must be a valid date").optional(),
        joinDate: z.coerce.date("Join date must be a valid date"),
        nidOrSsn: z.string("NID must be string").optional(),
        nationality: z.string("Nationality must be string").optional(),
        maritalStatus: z.enum(MaritalStatus, "Invalid marital status").optional(),
        bloodGroup: z.enum(BloodGroup, "Invalid blood group").optional(),
        religion: z.string("Religion must be string").optional(),
        jobStatus: z.enum(JobStatus, "Invalid job status").optional(),
        isForeigner: z.boolean("isForeigner must be a boolean").optional(),
        hideInDirectory: z.boolean("hideInDirectory must be a boolean").optional(),
        branchId: z.uuid("Branch ID must be a valid UUID").optional(),
        departmentId: z.uuid("Department ID must be a valid UUID").optional(),
        designationId: z.uuid("Designation ID must be a valid UUID").optional(),
        supervisorId: z.uuid("Supervisor ID must be a valid UUID").optional(),
    }),
})
