import { z } from "zod";
import { normalizeSriLankanPhone } from "@barberbook/shared";

export const bookingDetailsSchema = z.object({
  customerName: z.string().trim().min(2, "Enter your name.").max(80),
  customerPhone: z
    .string()
    .trim()
    .refine(
      (value) => normalizeSriLankanPhone(value) !== null,
      "Enter a valid Sri Lankan phone number.",
    ),
  customerEmail: z
    .union([
      z
        .string()
        .trim()
        .max(254, "That email is too long.")
        .email("Enter a valid email address."),
      z.literal(""),
    ])
    .optional()
    .transform((value) => (value ? value : undefined)),
  customerNote: z
    .string()
    .trim()
    .max(500, "Keep the note under 500 characters.")
    .optional(),
  consent: z.literal(true, {
    errorMap: () => ({ message: "Please agree to the booking terms." }),
  }),
});

export type BookingDetailsForm = z.infer<typeof bookingDetailsSchema>;
