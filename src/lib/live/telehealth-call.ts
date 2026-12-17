import type { CallGoal, TeleRow } from "./telehealth-hub";

/** What the call screen reads beside the call itself. */
export type CallDetailDto = {
  row: TeleRow;
  goals: CallGoal[];
  activities: string[];
  activityOptions: string[];
  quickNotes: { id: string; text: string; seconds: number; at: string }[];
  shared: string[];
  chat: { by: string; text: string; at: string }[];
  clipStartedAt: string | null;
  contact: { name: string; relationship: string; phone: string } | null;
  phone: string;
  therapist: string;
};
