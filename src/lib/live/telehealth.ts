import type { VisitStatus } from "./types";

/** Telehealth definitions (functional requirements, section 12). */

export const recordingStatuses = [
  "Off",
  "Consent Pending",
  "Ready",
  "Recording",
  "Paused",
  "Processing",
  "Available",
  "Access Restricted",
  "Deleted per policy",
] as const;
export type RecordingStatus = (typeof recordingStatuses)[number];

/**
 * PROPOSED: how long a recording is kept before deletion review. The requirements ask for a
 * clinically and legally approved policy, not a universal duration: Medisense confirms this.
 */
export const RECORDING_RETENTION_DAYS = 90;

/** How long before the start a video visit's room is ready to be opened. Guidance, not a lock. */
export const JOIN_OPENS_MINUTES = 10;

/** When joining opens, as epoch milliseconds. */
export const joinOpensAt = (start: string | Date) =>
  new Date(start).getTime() - JOIN_OPENS_MINUTES * 60_000;

export type CallState = "Not started" | "Waiting" | "In call" | "Ended";

export type Consent = { given: boolean; by: string; at: string } | null;

export type TelehealthDto = {
  visitId: string;
  clientId: string;
  patient: string;
  therapist: string;
  start: string;
  end: string;
  visitStatus: VisitStatus;
  state: CallState;
  linkSent: boolean;
  suitability: { ok: boolean; notes: string; byName: string } | null;
  guest: { name: string; relationship: string; verified: boolean } | null;
  consents: { video: Consent; recording: Consent; transcription: Consent; sharing: Consent };
  device: { camera: boolean; microphone: boolean; network: "good" | "poor" } | null;
  waitingSince: string | null;
  admittedAt: string | null;
  participants: { name: string; role: string; joinedAt: string }[];
  screenShare: boolean;
  /** A short clip is being recorded now: everyone in the call is told. */
  clipRecording: boolean;
  recordingAllowed: boolean;
  recording: { status: RecordingStatus; durationSec: number; retentionUntil: string | null };
  transcript: { at: string; speaker: string; text: string }[];
  events: { at: string; text: string }[];
};

export type RecordingDto = {
  id: string;
  visitId: string;
  patient: string;
  therapist: string;
  at: string;
  status: RecordingStatus;
  durationSec: number;
  retentionUntil: string | null;
  deleted: { reason: string; byName: string; at: string } | null;
  accessLog: { byName: string; purpose: string; action: string; at: string }[];
  canManage: boolean;
  discipline: string;
  modality: string;
  /** What was said, when transcription was consented (shown with the recording). */
  transcript: { speaker: string; text: string }[];
  hasVideo: boolean;
  hasAudio: boolean;
  /** What the participant agreed to for this visit, so the recording can be traced to it. */
  consent: { recording: boolean; transcription: boolean };
  /** "Review", "Session", "Initial assessment": what the visit was. */
  purpose: string;
  /** The visit's session note: signed, still a draft, or not started. */
  note: "signed" | "draft" | "none";
  /** When the recording consent was given, and by whom (a guardian for a child). */
  consentAt: string | null;
  consentBy: string | null;
  /** Under 18: recordings are kept until the patient turns 25. */
  child: boolean;
  /** This person has already asked a Clinical Lead to open a restricted recording. */
  requested: boolean;
};

export type RecordingPlayback = {
  label: string;
  durationSec: number;
  download: false;
  video: string | null;
  audio: string | null;
};
