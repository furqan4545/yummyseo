import { z } from "zod";

// DataForSEO's API login is an email; its API password is a generated token.
// Both go into a Basic auth header, so neither may hold a line break or ":"
// in the login.
export const saveDataforseoKeySchema = z.object({
  login: z
    .string()
    .trim()
    .min(1, "Enter your DataForSEO API login.")
    .max(254)
    .refine((value) => !value.includes(":"), "A login can't contain a colon.")
    .refine((value) => !/\s/.test(value), "A login can't contain spaces."),
  password: z
    .string()
    .trim()
    .min(1, "Enter your DataForSEO API password.")
    .max(256)
    .refine(
      (value) => !/[\r\n]/.test(value),
      "A password can't contain line breaks.",
    ),
});
