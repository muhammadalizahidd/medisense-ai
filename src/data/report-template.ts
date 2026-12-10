import { offeredDisciplines, type Discipline } from "@/lib/live/catalogue";
import { sampleReport } from "./sample-report";

/**
 * The standing text of the assessment report, section by section, in the layout of the sample
 * report. Each section opens with a short italic paragraph that stays in the finished report, and
 * lists prompts (shown in red) for what to write while the section is still empty.
 */
export type SectionTemplate = { intro: string; prompts: readonly string[] };

const asDiscipline = (value: string): Discipline =>
  (offeredDisciplines as readonly string[]).includes(value)
    ? (value as Discipline)
    : "Occupational Therapy";

/** The template for one report section, written for the assessment's therapy type. */
export function sectionTemplate(key: string, discipline: string): SectionTemplate | null {
  const therapy = asDiscipline(discipline);
  const lower = therapy.toLowerCase();
  switch (key) {
    case "reason": {
      const s = sampleReport(therapy).sections[0];
      return s ? { intro: s.body, prompts: s.prompts } : null;
    }
    case "history":
      return {
        intro:
          "This section sets out the participant's background as it relates to the assessment: their health and developmental history, the services they use now, and any precautions the team needs to know about.",
        prompts: [
          "Diagnoses and relevant medical history",
          "Developmental, school or work history",
          "Current and past services",
          "Precautions and safety notes",
        ],
      };
    case "consent":
      return {
        intro:
          "Consent for the assessment was sought from the participant or their decision maker before it began. This section records who gave consent, who took part and where the assessment was held.",
        prompts: [
          "Who gave consent, and when",
          "Who attended the assessment",
          "Setting (home, school, clinic or telehealth)",
        ],
      };
    case "priorities":
      return {
        intro:
          "The participant and the people who support them were asked what matters most in daily life. These priorities shape the goals and recommendations in this report.",
        prompts: [
          "Activities the participant wants or needs to do",
          "How well they do them now, and how satisfied they are",
          "Priorities named by family or carers",
        ],
      };
    case "observed":
      return {
        intro:
          "The therapist watched the participant carry out everyday tasks in a natural setting. The observations describe how each task was done and how much help was needed.",
        prompts: ["Tasks observed, and where", "Level of help needed", "Strategies that helped"],
      };
    case "findings":
      return {
        intro:
          "The results are reported area by area in plain language, so every member of the team can follow them.",
        prompts: [
          "Results for each area assessed",
          "Notable strengths or difficulties",
          "How the results compare with what is expected for the participant's age",
        ],
      };
    case "tools":
      return {
        intro:
          "Standardised assessments compare the participant's results with those of others of the same age. Scores are one source of information and are read alongside observation and reports from the team.",
        prompts: [
          "Each assessment used, and the date",
          "Scores and what they mean",
          "Anything that may have affected the results",
        ],
      };
    case "flags":
      return {
        intro:
          "Some results call for a closer look or for a referral to another service. They are listed here for the team to review.",
        prompts: ["Results that need review", "Suggested referrals", "Who has been told"],
      };
    case "strengths":
      return {
        intro:
          "Every participant brings strengths that support progress. Building on them is part of every recommendation in this report.",
        prompts: [
          "Skills and interests",
          "Supports that work well",
          "What motivates the participant",
        ],
      };
    case "interpretation":
      return {
        intro: `This section brings the information together: what the results mean for the participant's daily life, and whether ${lower} services are needed.`,
        prompts: [
          "Summary of the main findings",
          "How they affect daily life, learning or work",
          `Whether ${lower} services are recommended, and why`,
        ],
      };
    case "recommendations":
      return {
        intro:
          "These recommendations are for the participant, their family and the care team to consider. They are suggestions only, and are agreed with the participant and their supports before anything changes.",
        prompts: [
          "Recommended service and how often",
          "Strategies for home, school or work",
          "Equipment or changes to the environment",
        ],
      };
    case "plan":
      return {
        intro:
          "The next steps describe what happens after this report, who is responsible for each step, and when progress will be reviewed.",
        prompts: ["Next steps and who will take them", "Goals to work on first", "Review date"],
      };
    case "limits":
      return {
        intro:
          "The results reflect how the participant performed on the day and in the setting used. Anything that may have affected them is noted here.",
        prompts: [
          "Health, mood or fatigue on the day",
          "Setting or time limits",
          "Interpreter or other supports",
        ],
      };
    case "remarks":
      return {
        intro:
          "Thank you to the participant and their supports for their time. Please contact the assessing therapist with any questions about this report.",
        prompts: ["Anything else the team should know"],
      };
    default:
      return null;
  }
}
