import z from "zod";
import { dateTimeUtils } from "../utils/dateTime";

// "YYYY-MM-DD"
export const zDateString = (label = "Date") =>
    z.string(`${label} is required`).refine(dateTimeUtils.isValidDate, `${label} must be a valid date (YYYY-MM-DD)`);

// must match emailAndPassword.min/maxPasswordLength in lib/auth.ts
export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 20;

export const zPassword = (label = "Password") =>
    z.string(`${label} is required`)
        .min(PASSWORD_MIN_LENGTH, `${label} must be at least ${PASSWORD_MIN_LENGTH} characters`)
        .max(PASSWORD_MAX_LENGTH, `${label} must be at most ${PASSWORD_MAX_LENGTH} characters`);

// trimmed + lowercased so lookups match how better-auth stores emails
export const zEmail = (message = "Invalid email address") =>
    z.string(message).trim().toLowerCase().pipe(z.email(message));

export const zEmployeePhoto = () =>
    z.string().max(72_000, "Profile photo is too large").refine((value) =>
        /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ||
        (/^https?:\/\//i.test(value) && z.url().safeParse(value).success),
    "Profile photo must be an image upload or an HTTP(S) URL");

// "HH:mm" (24h)
export const zTimeString = (label = "Time") =>
    z.string(`${label} is required`).refine(dateTimeUtils.isValidTime, `${label} must be a valid time (HH:mm, 24h)`);

// IANA time zone name, e.g. "Asia/Dhaka"
export const timeZoneSchema = z
    .string("Time zone must be a string")
    .max(50)
    .refine(dateTimeUtils.isValidTimeZone, "Unknown time zone, use a name like Asia/Dhaka");
