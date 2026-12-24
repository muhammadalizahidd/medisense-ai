import { z } from "zod";
import { ageOn } from "./intake";
import { isMobile } from "./intake-form";
import { PASSWORD_MIN } from "./password";

/** Creating an account on the site. It makes a user, not a patient: care starts with a request. */
export const registerSchema = z.object({
  firstName: z.string().trim().max(60),
  lastName: z.string().trim().max(60),
  email: z.string().trim().toLowerCase().max(120),
  mobile: z.string().trim().max(30),
  dateOfBirth: z.string().max(10),
  password: z.string().max(200),
  consent: z.boolean(),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const blankRegister = (): RegisterInput => ({
  firstName: "",
  lastName: "",
  email: "",
  mobile: "",
  dateOfBirth: "",
  password: "",
  consent: false,
});

export type RegisterErrors = Partial<Record<keyof RegisterInput, string>>;

export function registerErrors(v: RegisterInput, today: string): RegisterErrors {
  const e: RegisterErrors = {};
  if (!v.firstName.trim()) e.firstName = "Enter your first name";
  if (!v.lastName.trim()) e.lastName = "Enter your last name";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = "Check your email address";
  if (!isMobile(v.mobile)) e.mobile = "Enter a mobile like 0412 345 678";
  const age = /^\d{4}-\d{2}-\d{2}$/.test(v.dateOfBirth) ? ageOn(v.dateOfBirth, today) : null;
  if (age === null || v.dateOfBirth < "1900-01-01" || v.dateOfBirth > today)
    e.dateOfBirth = "Enter your date of birth";
  else if (age < 18)
    e.dateOfBirth = "Ask a parent or guardian to create the account and add you as family";
  if (v.password.length < PASSWORD_MIN) e.password = `Use at least ${PASSWORD_MIN} characters`;
  if (!v.consent) e.consent = "Agree to the privacy notice to create an account";
  return e;
}
