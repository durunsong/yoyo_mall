import { z } from 'zod';

const required = z.string().trim().min(1).max(255);
export const shippingSchema = z.object({
  firstName: required,
  lastName: required,
  email: required.email(),
  phone: required
    .regex(/^\+?[\d ()-]+$/)
    .refine(value => /^\d{7,15}$/.test(value.replace(/\D/g, ''))),
  addressLine1: required,
  addressLine2: z
    .string()
    .trim()
    .max(255)
    .nullish()
    .transform(value => value ?? ''),
  city: required,
  state: required,
  postalCode: z.string().trim().max(32),
  country: required.toUpperCase(),
});
export type ShippingAddress = z.infer<typeof shippingSchema>;
export type Destination = {
  countryCode: string;
  countryName: string;
  requiresPostalCode: boolean;
  region?: import('./regional').Region;
};
export const deliverable = {
  salesEnabled: true,
  requiresNationalId: false,
  shippingZones: { some: { enabled: true } },
};
