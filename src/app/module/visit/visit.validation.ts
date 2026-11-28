import z from "zod";
import { zDateString } from "../../shared/zodHelpers";

const position = {
    latitude: z.number("Latitude must be a number").min(-90).max(90),
    longitude: z.number("Longitude must be a number").min(-180).max(180),
    address: z.string("Address must be string").max(255).optional(),
}

export const startVisitZodSchema = z.object({
    clientName: z.string("Client or place is required").trim().min(2, "Client or place must be at least 2 characters").max(120),
    purpose: z.string("Purpose must be string").trim().max(255).optional(),
    ...position,
})

export const endVisitZodSchema = z.object({
    notes: z.string("Notes must be string").trim().max(500).optional(),
    ...position,
})

export const visitQueryZodSchema = z.object({
    date: zDateString().optional(),
    employeeId: z.uuid().optional(),
})
