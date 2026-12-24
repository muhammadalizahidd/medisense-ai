import { ObjectId } from "mongodb";
import { registerErrors, registerSchema } from "@/lib/live/register";
import { todayInput } from "@/lib/live/time";
import { allowAttempt, hashPassword, startSession } from "@/server/auth";
import { collections } from "@/server/db";
import { handle, readJson, UserFacingError } from "@/server/http";
import { audit } from "@/server/live";
import type { UserDoc } from "@/server/models";
import { sessionUser } from "@/server/session-user";
import { clientAddress } from "@/server/uploads";

/** Says nothing about whose account it is, or whether they are a patient. */
const NOT_CREATED =
  "We couldn't create an account with that email. If you already have one, sign in, or ask our team for a new password.";

/** Creates a user with no patient record. They see nothing until they add it themselves. */
export async function POST(request: Request) {
  return handle(async () => {
    if (!allowAttempt(`register:${clientAddress(request)}`)) {
      throw new UserFacingError("Too many attempts. Wait a minute and try again.");
    }
    const input = await readJson(request, registerSchema);
    const problem = Object.values(registerErrors(input, todayInput()))[0];
    if (problem) throw new UserFacingError(problem);
    // Hashed before the email is looked at, so a taken one takes as long to answer as a free one.
    const passwordHash = await hashPassword(input.password);
    const now = new Date();
    const user: UserDoc = {
      _id: new ObjectId(),
      email: input.email,
      name: `${input.firstName} ${input.lastName}`,
      role: "client",
      login: "own",
      passwordHash,
      invite: null,
      therapistId: null,
      clientId: null,
      phone: input.mobile,
      dateOfBirth: input.dateOfBirth,
      signedUp: { at: now, consentAt: now },
      createdAt: now,
    };
    const { users } = await collections();
    try {
      await users.insertOne(user);
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw new UserFacingError(NOT_CREATED);
      throw error;
    }
    await startSession(user._id);
    await audit(user, "Created an account on the website", null);
    return { user: await sessionUser(user) };
  });
}
