import { redirect } from "next/navigation";

/** The therapist's home moved to /therapist/home; old links and bookmarks land there. */
export default function TherapistTodayPage() {
  redirect("/therapist/home");
}
