import { z } from "zod";

/* "Ask us to call you": sent by anyone, with or without an account. */

export const callbackTopics = [
  "Starting therapy",
  "A visit",
  "A referral",
  "Something else",
] as const;
export const callbackTimes = ["Any time", "Morning", "Afternoon"] as const;

const line = (max: number) =>
  z
    .string()
    .max(max)
    .transform((v) => v.replace(/\s+/g, " ").trim());

export const callbackSchema = z.object({
  name: line(80).pipe(z.string().min(2, "Enter your name")),
  phone: line(20).pipe(
    z.string().refine((v) => /^(\+?61|0)[2-578]\d{8}$/.test(v.replace(/[\s()-]/g, "")), {
      message: "Enter an Australian phone number, like 0400 000 000",
    }),
  ),
  topic: z.enum(callbackTopics),
  time: z.enum(callbackTimes),
  /** Left empty by people. Automatic form fillers fill it in. */
  website: z.string().max(200).default(""),
});

/** The secret part of a video visit link we sent, from the whole link or the code on its own. */
export function joinCode(text: string) {
  const code = /(?:\/join\/)?([A-Za-z0-9_-]{10,})\/?(?:[?#].*)?$/.exec(text.trim())?.[1];
  return code ?? null;
}
