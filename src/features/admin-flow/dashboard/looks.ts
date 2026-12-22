import {
  Apple,
  Baby,
  Brain,
  CircleUserRound,
  ClipboardCheck,
  ClipboardList,
  Dumbbell,
  FileText,
  Footprints,
  Hand,
  HardHat,
  HeartHandshake,
  House,
  LogOut,
  Medal,
  MessageCircle,
  Activity,
  PersonStanding,
  Puzzle,
  School,
  Shield,
  Sun,
  Syringe,
  Trees,
  Users,
  Video,
  type LucideIcon,
} from "lucide-react";
import type { Kind, Setting } from "@/lib/admin-flow/dashboard";
import type { Discipline, Program } from "@/lib/admin-flow/types";

/** One colour and icon per thing, whatever the filters show, so a colour never changes meaning. */
export type Look = { icon: LucideIcon; bar: string; stroke: string; tile: string };

const tone = {
  1: { bar: "bg-cat-1", stroke: "stroke-cat-1", tile: "bg-cat-1/10 text-cat-1" },
  2: { bar: "bg-cat-2", stroke: "stroke-cat-2", tile: "bg-cat-2/10 text-cat-2" },
  3: { bar: "bg-cat-3", stroke: "stroke-cat-3", tile: "bg-cat-3/10 text-cat-3" },
  4: { bar: "bg-cat-4", stroke: "stroke-cat-4", tile: "bg-cat-4/10 text-cat-4" },
  5: { bar: "bg-cat-5", stroke: "stroke-cat-5", tile: "bg-cat-5/10 text-cat-5" },
  6: { bar: "bg-cat-6", stroke: "stroke-cat-6", tile: "bg-cat-6/10 text-cat-6" },
  soft: { bar: "bg-cat-soft", stroke: "stroke-cat-soft", tile: "bg-cat-soft/15 text-cat-soft" },
  rest: { bar: "bg-cat-rest", stroke: "stroke-cat-rest", tile: "bg-cat-rest/15 text-cat-rest" },
};

export const settingLook: Record<Setting, Look> = {
  Home: { icon: House, ...tone[1] },
  School: { icon: School, ...tone[2] },
  Telehealth: { icon: Video, ...tone[3] },
  Community: { icon: Trees, ...tone[4] },
  Daycare: { icon: Baby, ...tone[5] },
  "Day program": { icon: Sun, ...tone[6] },
};

export const kindLook: Record<Kind, Look> = {
  Sessions: { icon: Activity, ...tone[1] },
  "Initial assessments": { icon: ClipboardList, ...tone[2] },
  "Review assessments": { icon: ClipboardCheck, ...tone.soft },
  "Plan reviews": { icon: FileText, ...tone[3] },
  "Case conferences": { icon: Users, ...tone[6] },
  Discharges: { icon: LogOut, ...tone.rest },
};

export const therapyLook: Record<Discipline, Look> = {
  OT: { icon: Hand, ...tone[1] },
  Speech: { icon: MessageCircle, ...tone[2] },
  Physio: { icon: PersonStanding, ...tone[4] },
  Psychology: { icon: Brain, ...tone[3] },
  Podiatry: { icon: Footprints, ...tone[6] },
  "Exercise Phys": { icon: Dumbbell, ...tone.soft },
  Nursing: { icon: Syringe, ...tone[5] },
  Dietetics: { icon: Apple, ...tone.rest },
  "Trauma Therapy": { icon: Shield, ...tone.rest },
};

export const programLook: Record<
  Program,
  { icon: LucideIcon; edge: string; text: string; tile: string }
> = {
  NDIS: {
    icon: Puzzle,
    edge: "border-l-program-ndis",
    text: "text-program-ndis",
    tile: "bg-program-ndis-bg text-program-ndis",
  },
  "Aged Care": {
    icon: HeartHandshake,
    edge: "border-l-program-aged",
    text: "text-program-aged",
    tile: "bg-program-aged-bg text-program-aged",
  },
  "Early Childhood": {
    icon: Baby,
    edge: "border-l-program-early",
    text: "text-program-early",
    tile: "bg-program-early-bg text-program-early",
  },
  DVA: {
    icon: Medal,
    edge: "border-l-available",
    text: "text-available",
    tile: "bg-available-bg text-available",
  },
  "Workers Comp": {
    icon: HardHat,
    edge: "border-l-program-workers",
    text: "text-program-workers",
    tile: "bg-program-workers-bg text-program-workers",
  },
  Private: {
    icon: CircleUserRound,
    edge: "border-l-program-private",
    text: "text-program-private",
    tile: "bg-program-private-bg text-program-private",
  },
};
/** The order the tiles are drawn in. */
export const PROGRAM_ORDER: Program[] = [
  "NDIS",
  "Aged Care",
  "Early Childhood",
  "DVA",
  "Workers Comp",
  "Private",
];
