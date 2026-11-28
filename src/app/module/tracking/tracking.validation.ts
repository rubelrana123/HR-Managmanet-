import z from "zod";

const pointSchema = z.object({
    latitude: z.number("Latitude must be a number").min(-90).max(90),
    longitude: z.number("Longitude must be a number").min(-180).max(180),
    accuracy: z.number().nonnegative().optional(),
    speed: z.number().optional(),
    heading: z.number().optional(),
    // when the device took the fix; defaults to the time the server receives it
    recordedAt: z.iso.datetime({ offset: true, message: "recordedAt must be an ISO date-time" }).optional(),
})

// the app batches points it could not send while offline
export const pingZodSchema = z.object({
    points: z.array(pointSchema).min(1, "Send at least one point").max(100, "Send at most 100 points at a time"),
})

export const setTrackingZodSchema = z.object({
    isTrackingEnabled: z.boolean("isTrackingEnabled must be true or false"),
})
