import { offeredDisciplines, practitioner, type Discipline } from "@/lib/live/catalogue";

/**
 * The sample assessment report: a blank template laid out like a printed school-style report,
 * written for one therapy type at a time. Every value in it is a placeholder for the clinician to
 * replace. The page and the PDF both read it from here, so they always match.
 */

/** What each therapy does in this setting, and the kind of need that makes it worth recommending. */
const THERAPY: Record<Discipline, { does: string; need: string }> = {
  "Occupational Therapy": {
    does: "adapts the environment, changes how everyday tasks are done, and builds fine motor skills",
    need: "a difference in motor or sensory processing skills",
  },
  "Speech Pathology": {
    does: "builds speech, language, communication and swallowing skills, and changes how information is shared with the participant",
    need: "a difference in speech, language, communication or swallowing",
  },
  Physiotherapy: {
    does: "builds strength, balance, movement and mobility, and sets up equipment and spaces for safe movement",
    need: "a difference in gross motor skills, mobility or physical function",
  },
  "Exercise Physiology": {
    does: "uses exercise to build strength, fitness and endurance, and to help manage health conditions",
    need: "a difference in physical capacity, fitness or health that limits activity",
  },
  Psychology: {
    does: "supports emotional wellbeing, behaviour, thinking skills and ways of coping",
    need: "a difference in emotional, behavioural or cognitive functioning",
  },
  "Trauma Therapy": {
    does: "helps the participant feel safe, manage the effects of trauma, and build regulation and coping skills",
    need: "the effects of trauma on emotions, behaviour or relationships",
  },
  Dietetics: {
    does: "supports nutrition, eating and mealtime routines, and growth or weight goals",
    need: "a nutrition, eating or growth concern",
  },
  Podiatry: {
    does: "looks after foot and lower limb health, footwear and walking",
    need: "a foot, lower limb or walking concern",
  },
  Nursing: {
    does: "supports health care needs such as medication, wound care and the management of health conditions",
    need: "a health care need that calls for clinical nursing care",
  },
  "Social Work": {
    does: "supports family circumstances, access to services, advocacy and wellbeing",
    need: "a social, family or practical concern that affects wellbeing",
  },
};

/** The therapy types a sample report can be written for, in the order Medisense lists them. */
export const SAMPLE_THERAPIES: readonly Discipline[] = offeredDisciplines;

const isSampleTherapy = (value: string): value is Discipline =>
  (SAMPLE_THERAPIES as readonly string[]).includes(value);

/** The therapy asked for, or Occupational Therapy (the template's own) when it isn't one we offer. */
export const sampleTherapyOf = (value: string | null | undefined): Discipline =>
  value && isSampleTherapy(value) ? value : "Occupational Therapy";

export type SampleReportContent = {
  therapy: Discipline;
  address: readonly string[];
  website: { label: string; href: string };
  heading: readonly [string, string];
  details: readonly (readonly [string, string])[];
  intro: readonly string[];
  note: { title: string; body: string };
  sections: readonly { title: string; body: string; prompts: readonly string[] }[];
};

/** The whole sample report for one therapy type. */
export function sampleReport(therapy: Discipline): SampleReportContent {
  const lower = therapy.toLowerCase();
  const { does, need } = THERAPY[therapy];
  return {
    therapy,
    address: ["123 Sample Street", "Brisbane QLD 4000", "Ph. 07 0000 0000", "Fx. 07 0000 0001"],
    website: { label: "Practice website", href: "https://medisense.com.au" },
    heading: ["Confidential information", `${therapy} assessment report`],
    details: [
      ["Name", "Grade"],
      ["Birth Date", "School"],
      ["Chronological Age", "Ethnicity"],
      ["Report Date", "Testing Date(s)"],
    ],
    intro: [
      "The following assessment report contains sensitive and confidential information. It must not be shared with anyone outside the care team without consent, as required by the Privacy Act 1988 (Cth) and the Information Privacy Act 2009 (Qld).",
      `This report was written to help the care team decide whether the participant needs ${lower} services to take part in and benefit from their learning and daily routines. That decision is made by the whole team, including the assessing therapist, using all relevant information about the participant. No single score or result should be used on its own to decide eligibility for support.`,
    ],
    note: {
      title: "A Note on the Use of the Template:",
      body: "This template is not meant to be used as a finished report. Remove every item shown in RED before the report is shared: these items only suggest information you may want to include. Write the content under each heading as plain paragraphs, not bullet points, so every member of the team can follow it. Not every section is needed, so leave out the ones that do not apply to the assessment completed and the participant it was completed for.",
    },
    sections: [
      {
        title: "Reason for Referral",
        body: `This assessment looks at the participant's strengths, challenges and needs, to guide support and planning and to help the care team decide whether the participant is eligible for ${lower} services. ${therapy} in this setting ${does}. For services to be recommended, ${need} needs to be present and to affect the participant's ability to take part at school, at home or in the community. These needs should also be ones that the participant's usual supports cannot meet without help from a trained ${practitioner[therapy].toLowerCase()}.`,
        prompts: [
          "Source of referral (teacher, parent, support coordinator, plan manager, etc.)",
          "Main reason the participant was referred",
          `Current eligibility for ${lower} and level of service (if not the first assessment)`,
          "Other concerns raised",
        ],
      },
    ],
  };
}
