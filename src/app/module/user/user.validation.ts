import z from "zod";
import { BloodGroup, Gender, JobStatus, MaritalStatus } from "../../../generated/prisma/enums";
import { zDateString, zEmail, zEmployeePhoto, zPassword } from "../../shared/zodHelpers";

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
    role: z.literal("EMPLOYEE").optional(),
    companyId: z.uuid("Company ID must be a valid UUID").optional(),
    employee: z.object({
        employeeCode: z.string("Employee code is required").trim().min(1, "Employee code is required").max(30, "Employee code must be at most 30 characters"),
        firstName: z.string("First name is required").trim().min(1, "First name is required").max(50, "First name must be at most 50 characters"),
        middleName: z.string("Middle name must be string").max(50).optional(),
        lastName: z.string("Last name is required").trim().min(1, "Last name is required").max(50),
        email: zEmail(),
        contactEmail: zEmail().optional(),
        mobileNumber: z.string("Mobile number is required").trim().min(11, "Mobile number must be at least 11 characters").max(14, "Mobile number must be at most 14 characters"),
        profilePhoto: zEmployeePhoto().optional(),
        gender: z.enum(Gender, "Gender must be MALE, FEMALE or OTHER"),
        dateOfBirth: zDateString("Date of birth").transform((date) => new Date(date)),
        joinDate: z.coerce.date("Join date must be a valid date"),
        nidOrSsn: z.string("NID must be string").optional(),
        nationality: z.string("Nationality must be string").optional(),
        maritalStatus: z.enum(MaritalStatus, "Invalid marital status").optional(),
        bloodGroup: z.enum(BloodGroup, "Select a valid blood group"),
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
