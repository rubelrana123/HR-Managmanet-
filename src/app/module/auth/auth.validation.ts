import z from "zod";
import { zEmail, zPassword } from "../../shared/zodHelpers";

export const loginZodSchema = z.object({
    email: zEmail(),
    password: z.string("Password is required").min(1, "Password is required"),
})

export const changePasswordZodSchema = z.object({
    currentPassword: z.string("Current password is required").min(1, "Current password is required"),
    newPassword: zPassword("New password"),
})
