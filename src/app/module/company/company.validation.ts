import z from "zod";
import { timeZoneSchema } from "../../shared/zodHelpers";

const companyFields = {
    name: z.string("Company name is required").min(2, "Company name must be at least 2 characters").max(100, "Company name must be at most 100 characters"),
    subDomain: z.string("Sub domain is required").min(2, "Sub domain must be at least 2 characters").max(50, "Sub domain must be at most 50 characters").regex(/^[a-z0-9-]+$/, "Sub domain may contain lowercase letters, numbers and hyphens only"),
    logoUrl: z.url("Logo must be a valid URL").optional(),
    faviconUrl: z.url("Favicon must be a valid URL").optional(),
    address: z.string("Address must be string").max(255).optional(),
    contactEmail: z.email("Invalid contact email").optional(),
    contactNumber: z.string("Contact number must be string").max(20).optional(),
    footerContactInfo: z.string("Footer contact info must be string").max(255).optional(),
    dateFormat: z.string("Date format must be string").max(20).optional(),
    // default office time zone; branches follow it unless they set their own
    timeZone: timeZoneSchema.optional(),
    employeeCodeAutoGenerate: z.boolean("employeeCodeAutoGenerate must be a boolean").optional(),
    serviceExpiryDate: z.coerce.date("Service expiry date must be a valid date").optional(),
    paymentReminderStartDate: z.coerce.date("Payment reminder start date must be a valid date").optional(),
}

export const createCompanyZodSchema = z.object(companyFields)

// optional contact / branding fields may be cleared with null
export const updateCompanyZodSchema = z.object(companyFields).partial().extend({
    logoUrl: companyFields.logoUrl.unwrap().nullable().optional(),
    faviconUrl: companyFields.faviconUrl.unwrap().nullable().optional(),
    address: companyFields.address.unwrap().nullable().optional(),
    contactEmail: companyFields.contactEmail.unwrap().nullable().optional(),
    contactNumber: companyFields.contactNumber.unwrap().nullable().optional(),
    footerContactInfo: companyFields.footerContactInfo.unwrap().nullable().optional(),
})
