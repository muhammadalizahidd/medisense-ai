import {
  functionalAreas,
  itemDone,
  itemHelpLevels,
  itemSources,
  type ItemResult,
} from "./assess-items";
import { z } from "zod";

/**
 * The unified occupational therapy flow: check-in, scenario, assess, findings, report, treatment
 * plan, sessions, progress and remarks, in one workspace. The question bank, the rules that raise
 * flags and suggest recommendations, the report sections and the signing checks live here so the
 * server, the screen and the PDF always agree. Rules only suggest: nothing is agreed, scored or
 * signed without the therapist, and no flag is a diagnosis.
 */

export { OT_TEMPLATE } from "./templates";
import { OT_TEMPLATE, templates } from "./templates";

/* ------------------------------------------------------------------ question bank */

export const scenarioIds = ["falls", "stroke", "dementia", "surgery", "ndis", "child"] as const;
export type Scenario = (typeof scenarioIds)[number];

export type Question = {
  id: string;
  t: string;
  type: "one" | "many" | "num" | "text";
  o?: readonly string[];
  /** Options come from the COPM activity list for the scenarios picked. */
  copm?: true;
  hint?: string;
  /** Follow-up questions shown when an option is chosen. */
  f?: Record<string, Question[]>;
  flag?: Record<string, string>;
  rec?: Record<string, string>;
  /** A number at or above n raises the flag and suggests the recommendation. */
  hi?: { n: number; flag: string; rec: string };
  /** Shown only when one of these scenarios is picked. */
  scen?: Scenario[];
  /** Shown only when one of these COPM activities is picked. */
  act?: string[];
};

type X = Omit<Question, "id" | "t" | "type" | "o">;
const one = (id: string, t: string, o: readonly string[], x: X = {}): Question => ({
  id,
  t,
  type: "one",
  o,
  ...x,
});
const many = (id: string, t: string, o: readonly string[], x: X = {}): Question => ({
  id,
  t,
  type: "many",
  o,
  ...x,
});
const num = (id: string, t: string, x: X = {}): Question => ({ id, t, type: "num", ...x });
const YN = ["Yes", "No"] as const;

/** A stable key for an activity name inside an answer id. */
export const keyOf = (s: string) => s.replace(/\W/g, "");

export const copmAreas: Record<string, string[]> = {
  "Self-care": [
    "Showering",
    "Dressing",
    "Toileting",
    "Eating",
    "Grooming",
    "Moving around the home",
    "Managing medicines",
  ],
  Productivity: [
    "Preparing meals",
    "Housework",
    "Shopping",
    "Managing money",
    "Work or study",
    "Caring for others",
  ],
  Leisure: [
    "Hobbies",
    "Seeing friends and family",
    "Going out in the community",
    "Driving or transport",
    "Exercise or sport",
  ],
};
export const areaOf: Record<string, string> = Object.fromEntries(
  Object.entries(copmAreas).flatMap(([area, list]) => list.map((x) => [x, area])),
);
const allActivities = Object.values(copmAreas).flat();

/** Activities each scenario usually works on; NDIS covers every domain, so it lists them all. */
const related: Record<Scenario, string[]> = {
  falls: [
    "Showering",
    "Toileting",
    "Moving around the home",
    "Managing medicines",
    "Preparing meals",
    "Shopping",
    "Going out in the community",
  ],
  stroke: [
    "Showering",
    "Dressing",
    "Eating",
    "Grooming",
    "Preparing meals",
    "Driving or transport",
    "Work or study",
    "Hobbies",
  ],
  dementia: [
    "Managing medicines",
    "Preparing meals",
    "Managing money",
    "Shopping",
    "Going out in the community",
    "Seeing friends and family",
    "Hobbies",
  ],
  surgery: [
    "Showering",
    "Dressing",
    "Toileting",
    "Moving around the home",
    "Housework",
    "Shopping",
    "Driving or transport",
  ],
  ndis: allActivities,
  child: [
    "Dressing",
    "Eating",
    "Toileting",
    "Work or study",
    "Hobbies",
    "Seeing friends and family",
  ],
};

const rate = (x: string) => [
  num(`cI${keyOf(x)}`, "How important is it? 0 is not at all, 10 is extremely"),
  num(`cP${keyOf(x)}`, "How well do you do it now?"),
  num(`cS${keyOf(x)}`, "How satisfied are you with how it is done?"),
];

const copmQ: Question = {
  id: "copm",
  t: "Which activities matter most or are hardest?",
  type: "many",
  copm: true,
  hint: "Only activities linked to the scenarios you picked are listed. Choose up to five and rate each the way the patient would.",
  f: Object.fromEntries(allActivities.map((x) => [x, rate(x)])),
};

const fall = (n: number) => [
  one(`fb${n}`, "Any injury?", ["None", "Bruising", "Fracture", "Hospital stay"], {
    flag: { Fracture: "Fall with fracture", "Hospital stay": "Fall needing hospital" },
  }),
  one(`fc${n}`, "Could they get up alone?", YN, {
    f: {
      No: [
        one(
          `fd${n}`,
          "How long on the floor?",
          ["Under 5 minutes", "5 to 60 minutes", "Over an hour"],
          {
            flag: { "Over an hour": "Long lie after a fall" },
          },
        ),
      ],
    },
    rec: { No: "Personal alarm and a getting-up plan" },
  }),
];
const aid = (k: string) => [
  one(`ai${k}`, "Is the aid the right height and in good repair?", YN, {
    rec: { No: "Walking aid check and adjustment" },
  }),
];
const dominant = (k: string) => [
  one(`dm${k}`, "Is the dominant hand affected?", YN, {
    rec: { Yes: "One-handed techniques and adaptive equipment" },
  }),
];
const arm = (k: string) => [
  one(`ar${k}`, "Can they pick up a coin?", YN, { rec: { No: "Hand function program" } }),
  one(`as${k}`, "Pain or swelling in the shoulder or hand?", YN, {
    flag: { Yes: "Shoulder or hand pain" },
    rec: { Yes: "Positioning and shoulder care advice" },
  }),
];
const cognition = (k: string) => [
  many(
    `cg${k}`,
    "What happens?",
    [
      "Loses the steps of a task",
      "Unsafe in the kitchen",
      "Poor judgement",
      "Forgets instructions",
    ],
    {
      rec: {
        "Unsafe in the kitchen": "Kitchen task assessment",
        "Loses the steps of a task": "Cognitive screen and functional cognition assessment",
      },
    },
  ),
];
const pain = num("c4b", "Pain at its worst, 0 to 10", {
  hi: { n: 7, flag: "Severe pain limits activity", rec: "Review pain management with the GP" },
});

export const coreQuestions: Question[] = [
  many(
    "c1",
    "What matters most to you right now?",
    [
      "Stay in my own home",
      "Look after myself",
      "Get out and about",
      "Return to work or study",
      "Care for my family",
      "Enjoy my hobbies",
    ],
    { hint: "Occupational profile. Use the patient's words where you can." },
  ),
  copmQ,
  one("c4", "Does pain limit daily activity?", ["No", "Sometimes", "Often"], {
    scen: ["falls", "stroke", "surgery"],
    f: { Sometimes: [pain], Often: [pain] },
  }),
  one("c5", "Any safety concern today?", ["No concern", "Yes"], {
    f: {
      Yes: [
        many(
          "c5a",
          "What kind?",
          [
            "Unsafe at home",
            "Possible neglect or abuse",
            "Risk of self-harm",
            "Unsafe to be alone",
            "Other",
          ],
          {
            flag: {
              "Possible neglect or abuse": "Escalate: possible neglect or abuse",
              "Risk of self-harm": "Escalate: risk of self-harm",
              "Unsafe to be alone": "Escalate: unsafe to be alone",
              "Unsafe at home": "Home safety concern",
              Other: "Safety concern noted",
            },
          },
        ),
      ],
    },
  }),
];

const bathroom = ["Slippery floor", "No grab rails", "High bath or shower hob", "Toilet too low"];
const inside = [
  "Loose rugs",
  "Poor lighting",
  "Cluttered floors",
  "Trailing cords",
  "Low bed or chair",
  "Unsafe footwear",
];
const entry = ["Steps at the entry", "Uneven paths", "Poor outside lighting"];
const kitchen = ["Things stored too high", "Heavy pots or kettle", "Can't stand long at the bench"];
const hazards = (l: string[]) => Object.fromEntries(l.map((x) => [x, "Home hazards found"]));
const transfers = ["Bed", "Chair", "Toilet", "Shower or bath", "Car"];
const ndisDomains = [
  "Communication",
  "Learning",
  "Mobility",
  "Self-care",
  "Self-management",
  "Social interaction",
];

export const sections: Record<
  Scenario,
  { name: string; desc: string; note?: string; qs: Question[] }
> = {
  falls: {
    name: "Falls and home safety",
    desc: "Older adult, falls, balance, home hazards",
    note: "Home checks appear for the activities picked in the core questions.",
    qs: [
      one("f1", "Any falls in the last 12 months?", ["None", "One", "Two or more"], {
        flag: { One: "Fall in last 12 months", "Two or more": "Repeat falls" },
        f: { One: fall(1), "Two or more": fall(2) },
      }),
      one("f3", "Dizzy or lightheaded when you stand up?", YN, {
        flag: { Yes: "Dizziness on standing" },
        rec: { Yes: "Ask the GP to check lying and standing blood pressure" },
      }),
      one("f4", "Walking aid?", ["None", "Stick", "Frame", "Wheelchair"], {
        f: { Stick: aid("s"), Frame: aid("f"), Wheelchair: aid("w") },
      }),
      many("hb", "Bathroom and toilet: what did you see?", bathroom, {
        act: ["Showering", "Toileting"],
        hint: "Watch the patient do the task if you can.",
        flag: hazards(bathroom),
        rec: {
          "Slippery floor": "Non-slip surfaces and a shower chair",
          "No grab rails": "Quote for grab rails",
          "High bath or shower hob": "Bathroom modification assessment",
          "Toilet too low": "Raised toilet seat or toilet frame",
        },
        f: {
          "High bath or shower hob": [
            one("hb2", "Can they step over it safely?", YN, {
              rec: { No: "Shower chair or bath board now, while modification is assessed" },
            }),
          ],
        },
      }),
      one("hn", "Up at night to use the toilet?", ["No", "1 or 2 times", "3 or more times"], {
        act: ["Toileting"],
        f: {
          "3 or more times": [
            one("hn2", "Is the path to the toilet lit?", YN, {
              rec: { No: "Motion-sensor night lights" },
            }),
          ],
        },
      }),
      many("hi", "Moving around inside: what did you see?", inside, {
        act: ["Moving around the home"],
        flag: hazards(inside),
        rec: {
          "Loose rugs": "Remove or fix loose rugs",
          "Poor lighting": "Add night lighting",
          "Cluttered floors": "Clear walkways",
          "Low bed or chair": "Raise the bed or chair height",
          "Unsafe footwear": "Footwear advice",
        },
      }),
      many("he", "Getting in and out of the home: what did you see?", entry, {
        act: ["Going out in the community", "Shopping"],
        flag: hazards(entry),
        rec: {
          "Uneven paths": "Outdoor mobility practice",
          "Poor outside lighting": "Sensor light at the entry",
        },
        f: {
          "Steps at the entry": [
            one("he2", "Is there a rail?", ["Both sides", "One side", "None"], {
              rec: { None: "Install an entry rail", "One side": "Install a second rail" },
            }),
          ],
        },
      }),
      many("hk", "Kitchen: what did you see?", kitchen, {
        act: ["Preparing meals"],
        flag: hazards(kitchen),
        rec: {
          "Things stored too high": "Move everyday items to waist height",
          "Heavy pots or kettle": "Kettle tipper and lighter cookware",
          "Can't stand long at the bench": "Perching stool",
        },
      }),
    ],
  },
  stroke: {
    name: "Stroke or neurological",
    desc: "Stroke, brain injury, Parkinson's, MS",
    qs: [
      one("s1", "How long ago did it happen?", [
        "Under 4 weeks",
        "1 to 6 months",
        "Over 6 months",
        "Progressive condition",
      ]),
      one("s2", "Which side is affected?", ["Left", "Right", "Both", "Neither"], {
        f: { Left: dominant("l"), Right: dominant("r"), Both: dominant("b") },
      }),
      one(
        "s3",
        "How is the affected arm and hand used?",
        ["Normally", "As a helper", "Cannot use"],
        {
          f: { "As a helper": arm("h"), "Cannot use": arm("c") },
        },
      ),
      one("s4", "Any missing vision or ignoring one side?", ["No", "Yes"], {
        flag: { Yes: "Possible visual or spatial neglect" },
        rec: { Yes: "Visual and perceptual assessment" },
        f: {
          Yes: [
            many("s4a", "What do you see?", [
              "Misses food on one side",
              "Bumps into doorways",
              "Ignores one arm",
              "Gets lost in familiar rooms",
            ]),
          ],
        },
      }),
      one("s5", "Swallowing or speech concerns?", ["No", "Yes"], {
        f: {
          Yes: [
            many(
              "s5a",
              "Which?",
              ["Coughing when eating", "Slurred speech", "Word-finding difficulty", "Voice change"],
              {
                flag: {
                  "Coughing when eating": "Swallowing concern",
                  "Slurred speech": "Speech concern",
                  "Word-finding difficulty": "Speech concern",
                  "Voice change": "Speech concern",
                },
                rec: {
                  "Coughing when eating": "Urgent speech pathology swallowing review",
                  "Slurred speech": "Refer to speech pathology",
                  "Word-finding difficulty": "Refer to speech pathology",
                },
              },
            ),
          ],
        },
      }),
      one("s6", "Trouble planning or sequencing a task?", ["No", "Sometimes", "Often"], {
        flag: { Often: "Executive function concern" },
        f: { Sometimes: cognition("s"), Often: cognition("o") },
      }),
      one("s7", "Low mood, worry or fatigue since the event?", ["No", "Mood", "Fatigue", "Both"], {
        rec: {
          Mood: "Ask the GP about mood support",
          Both: "Ask the GP about mood support and fatigue plan",
          Fatigue: "Energy conservation strategies",
        },
      }),
      one("s8", "Did they drive before?", ["No", "Yes"], {
        f: {
          Yes: [
            one("s8a", "Cleared to drive by a doctor?", ["Yes", "No", "Not asked"], {
              flag: { No: "Not cleared to drive", "Not asked": "Driving not discussed" },
              rec: {
                No: "Advise no driving until cleared; consider driving assessment",
                "Not asked": "Raise driving with the treating doctor",
              },
            }),
          ],
        },
      }),
      one("s9", "Barthel Index or Modified Rankin done?", [
        "Not done",
        "Barthel",
        "Modified Rankin",
        "Both",
      ]),
    ],
  },
  dementia: {
    name: "Dementia and memory",
    desc: "Memory change, diagnosed or being investigated",
    qs: [
      one("d1", "Who is answering?", ["Patient", "Family or carer", "Both"], {
        hint: "Keep the patient's report apart from the carer's report.",
        f: {
          "Family or carer": [
            one("d1a", "How long have they known the patient?", [
              "Under 1 year",
              "1 to 5 years",
              "Over 5 years",
            ]),
          ],
          Both: [one("d1b", "Do they agree on the problems?", ["Yes", "Mostly", "No"])],
        },
      }),
      one("d2", "Diagnosis?", ["Diagnosed", "Being investigated", "None"], {
        f: {
          Diagnosed: [
            one(
              "d2a",
              "Type",
              ["Alzheimer's", "Vascular", "Lewy body", "Frontotemporal", "Not sure"],
              {
                flag: { "Lewy body": "Lewy body: fluctuating attention and falls risk" },
              },
            ),
          ],
          "Being investigated": [
            one("d2b", "Specialist review booked?", YN, {
              rec: { No: "Ask the GP for a memory clinic referral" },
            }),
          ],
        },
        rec: { None: "Cognitive screen and GP review" },
      }),
      many("d3", "What has been noticed?", [
        "Forgets recent events",
        "Repeats questions",
        "Misplaces things",
        "Gets lost",
        "Mixes up days",
        "Hard to follow conversation",
      ]),
      one(
        "d4",
        "Who manages medicines?",
        ["Self", "Self with prompts", "Packed by others", "Given by others"],
        {
          flag: {
            "Packed by others": "Medicine support in place",
            "Given by others": "Medicine support in place",
          },
          rec: {
            "Self with prompts": "Webster pack and reminders",
            Self: "Check medicines safety with a pill organiser",
          },
        },
      ),
      many(
        "d5",
        "Any safety concerns?",
        [
          "Leaves the stove on",
          "Wanders or gets lost",
          "Unsafe with money",
          "Unsafe with strangers",
          "Falls",
          "None",
        ],
        {
          flag: {
            "Leaves the stove on": "Kitchen safety concern",
            "Wanders or gets lost": "Wandering risk",
            "Unsafe with money": "Financial vulnerability",
            "Unsafe with strangers": "Vulnerable to scams",
          },
          rec: {
            "Leaves the stove on": "Stove auto shut-off device",
            "Unsafe with money": "Talk about financial supports and guardianship",
          },
          f: {
            "Wanders or gets lost": [
              one("d5a", "Has it happened at night?", YN, {
                rec: { Yes: "Door sensor or GPS device" },
              }),
              one("d5b", "Has the patient needed to be found by police or neighbours?", YN, {
                flag: { Yes: "Missing person episode" },
              }),
            ],
          },
        },
      ),
      many(
        "d6",
        "Changes in behaviour or mood?",
        [
          "Agitation",
          "Late-day confusion",
          "Apathy",
          "Hallucinations",
          "Low mood",
          "Disturbed sleep",
        ],
        {
          rec: {
            Agitation: "Routine and calm-environment plan",
            "Late-day confusion": "Routine and calm-environment plan",
            Hallucinations: "Ask the GP for a medical review",
            "Low mood": "Ask the GP about mood support",
          },
        },
      ),
      one("d7", "How is the main carer coping?", ["Well", "Stretched", "Exhausted", "No carer"], {
        flag: { Exhausted: "Carer strain", "No carer": "No informal carer" },
        rec: {
          Exhausted: "Respite and carer support referral",
          Stretched: "Carer education and support group",
        },
        f: {
          Exhausted: [
            one("d7a", "Is the carer's own health affected?", YN, {
              rec: { Yes: "Encourage the carer to see their GP" },
            }),
          ],
        },
      }),
      one("d8", "Cognitive screen done?", ["Not done", "Done"], {
        f: {
          Done: [
            one("d8a", "Tool", ["RUDAS", "MoCA", "ACE-III", "MMSE"]),
            one(
              "d8b",
              "Result",
              ["Within normal range", "Mild change", "Moderate change", "Marked change"],
              {
                rec: {
                  "Mild change": "Refer for memory assessment",
                  "Moderate change": "Refer for memory assessment",
                  "Marked change": "Refer for memory assessment",
                },
              },
            ),
          ],
        },
      }),
    ],
  },
  surgery: {
    name: "After surgery or injury",
    desc: "Hip or knee surgery, fracture, orthopaedic recovery",
    qs: [
      one("p1", "What surgery or injury?", [
        "Hip replacement",
        "Hip fracture repair",
        "Knee replacement",
        "Spine",
        "Shoulder or arm",
        "Other",
      ]),
      one("p2", "Weeks since surgery?", ["Under 2", "2 to 6", "6 to 12", "Over 12"]),
      one("p3", "Has the surgeon given movement precautions?", ["No", "Yes"], {
        f: {
          Yes: [
            many(
              "p3a",
              "Which?",
              [
                "No bending past 90 degrees",
                "No crossing legs",
                "No twisting",
                "Weight-bearing limit",
                "Other",
              ],
              {
                rec: {
                  "No bending past 90 degrees":
                    "Teach precautions with dressing, toileting and showering",
                  "No crossing legs": "Teach precautions with dressing, toileting and showering",
                  "No twisting": "Teach precautions with dressing, toileting and showering",
                },
              },
            ),
          ],
        },
      }),
      one("p4", "Weight bearing?", ["Full", "Partial", "Non weight bearing"], {
        flag: { "Non weight bearing": "Non weight bearing: higher fall and transfer risk" },
        rec: {
          Partial: "Equipment and transfer technique for partial weight bearing",
          "Non weight bearing": "Equipment and transfer technique for non weight bearing",
        },
      }),
      many("p5", "Which transfers are hard?", transfers, {
        f: Object.fromEntries(
          transfers.map((x) => [
            x,
            [
              one(
                `p5${keyOf(x)}`,
                "How much help is needed?",
                ["Independent", "Supervision", "One person", "Two people"],
                {
                  flag: { "Two people": "Two-person transfer needed" },
                  rec: {
                    "One person": "Transfer training",
                    "Two people": "Transfer training and hoist assessment",
                  },
                },
              ),
            ],
          ]),
        ),
      }),
      many(
        "p6",
        "Equipment already at home?",
        [
          "Raised toilet seat",
          "Shower chair",
          "Walking frame",
          "Reacher",
          "Sock aid",
          "Bed rails",
          "None of these",
        ],
        { rec: { "None of these": "Hire or buy basic equipment before the next visit" } },
      ),
      one("p7", "Is someone staying with the patient for the first weeks?", YN, {
        flag: { No: "No short-term support at home" },
        rec: { No: "Short-term support or home care package request" },
      }),
      num("p8", "Pain at its worst, 0 to 10", {
        hi: {
          n: 7,
          flag: "Severe pain limits recovery",
          rec: "Review pain management with the GP",
        },
      }),
      one("p9", "Steps to enter or inside the home?", ["None", "A few", "Many"], {
        rec: {
          "A few": "Stair training before discharge from therapy",
          Many: "Stair training and rail review",
        },
      }),
    ],
  },
  ndis: {
    name: "NDIS functional capacity",
    desc: "Six NDIS domains, evidence and supports",
    qs: [
      ...ndisDomains.map((d, i) =>
        one(
          `n${i}`,
          `${d}: how much support is needed?`,
          ["Independent", "Some support", "Daily support", "Full support"],
          {
            hint: i === 0 ? "For each domain, say what the evidence is." : undefined,
            flag: {
              "Daily support": `Significant support in ${d.toLowerCase()}`,
              "Full support": `Significant support in ${d.toLowerCase()}`,
            },
            f: Object.fromEntries(
              ["Some support", "Daily support", "Full support"].map((o) => [
                o,
                [
                  many(`n${i}e${keyOf(o)}`, "What is the evidence?", [
                    "Observed today",
                    "Participant report",
                    "Carer report",
                    "Records",
                    "Standardised tool",
                  ]),
                  one(`n${i}b${keyOf(o)}`, "Main barrier", [
                    "Physical",
                    "Cognitive",
                    "Sensory",
                    "Mental health",
                    "Environment",
                  ]),
                ],
              ]),
            ),
          },
        ),
      ),
      one("n6", "Is the condition likely to be permanent?", ["Yes", "Probably", "No", "Unsure"]),
      one("n7", "Are informal supports able to keep going?", ["Yes", "Stretched", "No"], {
        flag: { No: "Informal supports at risk" },
        rec: {
          Stretched: "Discuss respite and capacity-building supports",
          No: "Discuss increased funded supports",
        },
      }),
      one("n8", "Assistive technology needed?", ["No", "Yes"], {
        f: {
          Yes: [
            many(
              "n8a",
              "What kind?",
              ["Mobility", "Bathroom", "Communication", "Home modification", "Vehicle"],
              {
                rec: {
                  Mobility: "Prepare an assistive technology quote",
                  Bathroom: "Prepare an assistive technology quote",
                  Communication: "Prepare an assistive technology quote",
                  "Home modification": "Home modification report and quotes",
                  Vehicle: "Vehicle modification assessment",
                },
              },
            ),
          ],
        },
      }),
      many("n9", "Tools used", [
        "COPM",
        "WHODAS 2.0",
        "Goal Attainment Scaling",
        "Sensory Profile",
        "Observation only",
      ]),
    ],
  },
  child: {
    name: "Child development and sensory",
    desc: "Play, handwriting, self-care, sensory, school",
    qs: [
      one("k1", "Age band", ["Under 3", "3 to 5", "6 to 12", "13 to 17"]),
      many(
        "k2",
        "Who raised the concern?",
        ["Parent", "Teacher", "GP or paediatrician", "The child"],
        {
          hint: "Parent and teacher reports stay separate from your observation.",
        },
      ),
      many(
        "k3",
        "Areas of concern",
        [
          "Handwriting",
          "Dressing",
          "Mealtimes",
          "Toileting",
          "Attention",
          "Play",
          "Behaviour",
          "Sensory reactions",
        ],
        {
          f: {
            Handwriting: [
              one("k3a", "Pencil grip", ["Typical", "Fist grip", "Awkward grip"]),
              one("k3b", "Tires quickly when writing?", YN, {
                rec: { Yes: "Hand strength and posture activities" },
              }),
            ],
            Mealtimes: [
              one(
                "k3c",
                "How many foods does the child accept?",
                ["Under 10", "10 to 20", "Over 20"],
                {
                  flag: { "Under 10": "Restricted eating" },
                  rec: { "Under 10": "Refer to a dietitian or feeding clinic" },
                },
              ),
              one("k3d", "Gagging, coughing or choking at meals?", YN, {
                flag: { Yes: "Possible swallowing concern" },
                rec: { Yes: "Speech pathology feeding review" },
              }),
            ],
            Dressing: [
              one("k3e", "Can the child manage buttons and zips?", ["Yes", "Some", "No"], {
                rec: {
                  Some: "Fine motor and dressing practice",
                  No: "Fine motor and dressing practice",
                },
              }),
            ],
            Toileting: [
              one("k3f", "Toilet trained?", ["Day and night", "Day only", "Not yet"], {
                rec: { "Day only": "Toileting routine plan", "Not yet": "Toileting routine plan" },
              }),
            ],
            Attention: [one("k3g", "Where is it hardest?", ["Home", "School", "Both"])],
            "Sensory reactions": [
              many(
                "k3h",
                "What is seen?",
                [
                  "Upset by loud sounds",
                  "Dislikes clothing tags",
                  "Seeks movement",
                  "Avoids messy play",
                  "Hard to settle or wake",
                ],
                {
                  rec: Object.fromEntries(
                    [
                      "Upset by loud sounds",
                      "Dislikes clothing tags",
                      "Seeks movement",
                      "Avoids messy play",
                    ].map((x) => [x, "Sensory Profile 2 questionnaire and sensory plan"]),
                  ),
                },
              ),
            ],
          },
        },
      ),
      one("k4", "Any developmental milestones late?", ["No", "Yes"], {
        f: {
          Yes: [
            many(
              "k4a",
              "Which?",
              ["Walking", "Talking", "Fine motor", "Toilet training", "Social play"],
              {
                rec: { Talking: "Refer to speech pathology", Walking: "Refer to physiotherapy" },
              },
            ),
          ],
        },
      }),
      one("k5", "Does the child attend school or care?", ["No", "Yes"], {
        f: {
          Yes: [
            one("k5a", "Teacher input available?", YN),
            one("k5b", "Classroom observation permitted?", YN, {
              rec: { Yes: "Book a classroom observation" },
            }),
          ],
        },
      }),
      one("k6", "Sleep", ["Settles well", "Slow to settle", "Wakes often"], {
        rec: {
          "Slow to settle": "Bedtime routine and sensory strategies",
          "Wakes often": "Bedtime routine and sensory strategies",
        },
      }),
      many(
        "k7",
        "What does the child want to do better?",
        [
          "Play with friends",
          "Write and draw",
          "Dress by myself",
          "Eat different foods",
          "Join in at school",
          "Feel calmer",
        ],
        { hint: "The child's own words. Use the COSA for older children." },
      ),
      many("k8", "Tools used", ["Sensory Profile 2", "COSA", "BOT-2", "Observation only"]),
    ],
  },
};

/* ------------------------------------------------------------------ question banks */

/**
 * One discipline's questions in the unified workspace. Occupational therapy has its own scenarios
 * and the COPM; every other discipline asks about the areas of its assessment template, each item
 * rated on the same assistance scale, so every patient runs through the same workspace.
 */
export type BankSection = {
  id: string;
  name: string;
  desc: string;
  note?: string;
  qs: Question[];
  /** Activities that take a measured result each. */
  items?: { id: string; name: string }[];
};
export type Bank = {
  id: string;
  discipline: string;
  coreId: string;
  core: Question[];
  sections: BankSection[];
  /** Occupational therapy's COPM priorities and ratings. */
  copm: boolean;
};

/** How an item went, the scale the assessment templates have always used. */
export const levelOptions = [
  "Independent",
  "Modified independent",
  "Supervision",
  "Verbal prompting",
  "Partial physical assistance",
  "Full assistance / dependent",
  "Not assessed",
] as const;

/** A template's areas as sections: each item a rating, then notes for the area. */
export const itemId = (template: string, domain: string, item: string) =>
  `${template}:${domain}:${keyOf(item)}`;
export const notesId = (template: string, domain: string) => `${template}:${domain}:notes`;
export const concernsId = (template: string) => `${template}:concerns`;
export const goalsId = (template: string) => `${template}:goals`;

const otBank: Bank = {
  id: OT_TEMPLATE,
  discipline: "Occupational Therapy",
  coreId: "core",
  core: coreQuestions,
  sections: [
    ...functionalAreas.map((a) => ({
      id: a.id,
      name: a.name,
      desc: a.desc,
      qs: [],
      items: a.items.map((name) => ({ id: itemId(OT_TEMPLATE, a.id, name), name })),
    })),
    ...scenarioIds.map((id) => ({ id, ...sections[id] })),
  ],
  copm: true,
};

const banks = new Map<string, Bank>([[OT_TEMPLATE, otBank]]);
for (const t of templates) {
  if (t.id === OT_TEMPLATE) continue;
  banks.set(t.id, {
    id: t.id,
    discipline: t.discipline,
    coreId: `${t.id}:core`,
    core: [
      { id: concernsId(t.id), t: "What matters most to the patient right now?", type: "text" },
      { id: goalsId(t.id), t: "Their goals for therapy, in their own words", type: "text" },
    ],
    sections: t.domains.map((d) => ({
      id: `${t.id}:${d.key}`,
      name: d.title,
      desc: d.hint || d.items.slice(0, 4).join(", "),
      items: d.items.map((item) => ({ id: itemId(t.id, d.key, item), name: item })),
      qs: [
        ...d.items.map((item) =>
          one(itemId(t.id, d.key, item), item, levelOptions, d.hint ? { hint: d.hint } : {}),
        ),
        { id: notesId(t.id, d.key), t: `Notes on ${d.title.toLowerCase()}`, type: "text" },
      ],
    })),
    copm: false,
  });
}

/** The bank an assessment's template uses; occupational therapy's when it has none of its own. */
export const bankFor = (template: string | undefined) => banks.get(template ?? "") ?? otBank;
export const bankOf = (f: Pick<OtFlow, "bank">) => bankFor(f.bank);

const sectionIndex = new Map<string, BankSection>();
/** Every activity that takes a result, by id, with the area it sits in. */
export const itemById: Record<string, { name: string; area: string; section: string }> = {};
const coreIndex = new Map<string, Bank>();
for (const b of banks.values()) {
  coreIndex.set(b.coreId, b);
  for (const x of b.sections) {
    sectionIndex.set(x.id, x);
    for (const i of x.items ?? []) itemById[i.id] = { name: i.name, area: x.name, section: x.id };
  }
}
export const sectionItems = (id: string) => sectionIndex.get(id)?.items ?? [];

/** Every question by id, follow-ups included, across every bank. */
export const questionById: Record<string, Question> = {};
(function register(qs: Question[]) {
  for (const q of qs) {
    questionById[q.id] = q;
    if (q.f) Object.values(q.f).forEach(register);
  }
})([...banks.values()].flatMap((b) => [...b.core, ...b.sections.flatMap((x) => x.qs)]));

/* ------------------------------------------------------------------ lists */

export const presentOptions = [
  "Patient",
  "Partner or family",
  "Carer",
  "Support worker",
  "Interpreter",
] as const;
export const visitTypes = ["Home visit", "Clinic", "Telehealth"] as const;
export const precautionOptions = [
  "None",
  "Falls risk",
  "Weight-bearing limits",
  "Cardiac",
  "Skin integrity",
  "Fatigue",
  "Swallowing",
] as const;
export const observedActivities = [
  "Showering",
  "Dressing upper body",
  "Dressing lower body",
  "Toilet transfer",
  "Bed transfer",
  "Getting up from a chair",
  "Indoor mobility",
  "Stairs",
  "Simple cold meal",
  "Hot drink",
  "Hot meal",
  "Medication routine",
] as const;
export const helpLevels = [
  "Independent",
  "Set-up",
  "Supervision",
  "Prompting",
  "Min physical",
  "Mod physical",
  "Max physical",
  "Dependent",
] as const;
export const observedWhere = [
  "Home kitchen",
  "Bathroom",
  "Bedroom",
  "Living area",
  "Entry or steps",
  "Clinic",
] as const;
export const observedHow = [
  "Observed",
  "Observed via video",
  "Patient report",
  "Carer report",
  "Existing record",
] as const;
export const supportsUsed = [
  "Written checklist",
  "Visual schedule",
  "Adapted utensils",
  "Perching stool",
  "Kettle tipper",
  "Grab rail",
  "Shower chair",
  "Walking stick",
  "Walking frame",
] as const;
export const strengthOptions = [
  "Motivated",
  "Good family support",
  "Good safety awareness",
  "Follows routines",
  "Communicates needs well",
  "Problem-solves",
  "Physically active",
] as const;
export const limitOptions = [
  "Hot meal prep not assessed",
  "Patient fatigued",
  "Short session",
  "Interpreter needed",
  "Carer report only",
  "Video quality limited",
] as const;
export const phrases = [
  "Completes task with prompting.",
  "Completes task independently.",
  "Good safety awareness.",
  "Reduced safety awareness.",
  "Limited by grip strength.",
  "Limited by fatigue.",
  "Sequencing difficulty noted.",
  "Good potential for improvement.",
] as const;
export const nextSteps = [
  "Start treatment plan",
  "Further assessment",
  "Follow-up",
  "Onward referral",
  "Report required",
  "No follow-up planned",
] as const;
export const interventionGroups: Record<string, string[]> = {
  "Build skill": [
    "Graded task practice",
    "Strength and range program",
    "Fine motor program",
    "Balance and transfer practice",
    "Cognitive strategy training",
  ],
  "Adapt the task": [
    "Task simplification and sequencing",
    "Energy conservation",
    "Joint protection",
    "One-handed techniques",
    "Written or visual checklist",
  ],
  "Change the environment": [
    "Remove hazards",
    "Grab rails",
    "Night lighting",
    "Bathroom modification",
    "Kitchen set-up",
  ],
  Equipment: [
    "Shower chair",
    "Raised toilet seat",
    "Perching stool",
    "Adapted utensils",
    "Personal alarm",
    "Walking aid review",
  ],
  "Education and support": [
    "Falls prevention education",
    "Carer training",
    "Home exercise program",
    "Routine and calendar planning",
  ],
};
export const actionOwners = [
  "Therapist",
  "GP",
  "Support coordinator",
  "Patient or family",
] as const;
export const homeProgramOptions = [
  "Daily sit-to-stand practice",
  "Hand exercises twice a day",
  "Medicine checklist on the fridge",
  "Walk to the letterbox daily",
] as const;
export const deliveredByOptions = [
  "Occupational therapist",
  "Therapy assistant",
  "Carer with OT guidance",
] as const;
export const intervals = { Weekly: 7, Fortnightly: 14, Monthly: 28 } as const;
/** Weekday names by Date.getUTCDay() number, Monday first as the plan lists them. */
export const weekdays = [
  [1, "Mon"],
  [2, "Tue"],
  [3, "Wed"],
  [4, "Thu"],
  [5, "Fri"],
  [6, "Sat"],
  [0, "Sun"],
] as const;
/** "Weekly (Mon, Thu)" when weekly sessions fall on chosen days, else the interval alone. */
export function intervalText(interval: string, days: number[] = []) {
  const names = weekdays.filter(([n]) => days.includes(n)).map(([, name]) => name);
  return interval === "Weekly" && names.length ? `Weekly (${names.join(", ")})` : interval;
}
export type IntervalName = keyof typeof intervals;
export const gasLevels = [-2, -1, 0, 1, 2] as const;
export type GasLevel = (typeof gasLevels)[number];

/** Plain words for each goal attainment level, asked after every session. */
export const goalProgress: Record<GasLevel, string> = {
  [-2]: "Worse",
  [-1]: "Same",
  0: "A little better",
  1: "Better",
  2: "Much better",
};
// "Revise goals" is no longer offered, but reviews that chose it still read.
export const reviewOutcomes = [
  "Continue plan",
  "Revise goals",
  "Discharge",
  "Reassess first",
  "Refer on",
] as const;
export const reviewDecisions = ["Achieved", "Continue", "Modify", "Stop"] as const;
export type ReviewDecision = (typeof reviewDecisions)[number];

/** One goal at the review. `wording` is the new wording for Modify and the reason for Stop. */
export type ReviewGoal = {
  measured: string;
  conditions: string;
  decision: string;
  wording: string;
  target: string;
  by: string;
};
export const blankReviewGoal: ReviewGoal = {
  measured: "",
  conditions: "",
  decision: "",
  wording: "",
  target: "",
  by: "",
};

/** A goal as it stood when the review was signed: the next plan version may change it. */
export type ReviewedGoal = {
  id: string;
  title: string;
  unit: string;
  type: string;
  baseline: string;
  target: string;
  targetDate: string;
  /** The last session's result, ready to read. */
  last: string;
};

/* ------------------------------------------------------------------ the record */

export type Answer = string | string[] | number;

export type OtFlow = {
  /** The question bank: the assessment's template. Occupational therapy's when older records lack it. */
  bank: string;
  present: string[];
  visitType: string;
  doorstep: { read: boolean; checkIn: boolean };
  identity: boolean;
  consentAssess: boolean;
  consentShare: boolean;
  consentPhotos: boolean;
  historyVerified: boolean;
  precautions: string[];
  /** The areas assessed: the bank's scenarios (OT) or template areas (everyone else). */
  scenarios: string[];
  answers: Record<string, Answer>;
  /** The measured result for each activity assessed. */
  items: Record<string, ItemResult>;
  recsAgreed: string[];
  /** What the therapist recommends, from the usual list or in their own words. */
  recommendations: string[];
  interpretation: string;
  strengths: string[];
  limits: string[];
  nextStep: string;
  nextOwner: string;
  nextDue: string;
  leadTold: boolean;
  confirm: boolean;
  report: {
    sections: Record<string, { heading?: string; body?: string; included?: boolean }>;
    extra: { id: string; heading: string; body: string }[];
  };
  remarks: string;
  /** The therapist's clinical notes, written once after the assessment questions. */
  clinicalNotes: string;
  comments: { id: string; text: string; by: string; at: string; inReport: boolean }[];
  review: {
    rescore: Record<string, { p?: number; s?: number }>;
    comments: string;
    outcome: string;
    confirm: boolean;
    signed: { by: string; at: string } | null;
    goals?: Record<string, ReviewGoal>;
    /** The therapist's own text for a section of the progress report. */
    sections?: Record<string, { body: string }>;
    snapshot?: {
      planRef: string;
      version: number;
      nextReview: string;
      goals: ReviewedGoal[];
    };
    /** Null until the report is signed; absent on reviews signed before reports had a signature. */
    reportSigned?: { by: string; at: string } | null;
  };
};

/** Nothing chosen: the therapist selects everything themselves. */
export function blankFlow(bank: string = OT_TEMPLATE): OtFlow {
  return {
    bank,
    present: [],
    visitType: "",
    doorstep: { read: false, checkIn: false },
    identity: false,
    consentAssess: false,
    consentShare: false,
    consentPhotos: false,
    historyVerified: false,
    precautions: [],
    scenarios: [],
    answers: {},
    items: {},
    recsAgreed: [],
    recommendations: [],
    interpretation: "",
    strengths: [],
    limits: [],
    nextStep: "",
    nextOwner: "",
    nextDue: "",
    leadTold: false,
    confirm: false,
    report: { sections: {}, extra: [] },
    remarks: "",
    clinicalNotes: "",
    comments: [],
    review: { rescore: {}, comments: "", outcome: "", confirm: false, signed: null },
  };
}

/* ------------------------------------------------------------------ engine */

const conditionsOf = (chosen: string[]) =>
  chosen.filter((s): s is Scenario => (scenarioIds as readonly string[]).includes(s));

export function copmOptions(f: Pick<OtFlow, "scenarios" | "answers" | "bank">) {
  const picked = conditionsOf(f.scenarios);
  const scen: readonly string[] = picked.length ? picked : scenarioIds;
  const set = new Set(scen.flatMap((s) => related[s as Scenario] ?? []));
  const chosen = f.answers.copm;
  if (Array.isArray(chosen)) chosen.forEach((x) => set.add(x));
  return allActivities.filter((x) => set.has(x));
}

export const optionsOf = (q: Question, f: Pick<OtFlow, "scenarios" | "answers" | "bank">) =>
  q.copm ? copmOptions(f) : (q.o ?? []);

export function selectedOf(q: Question, answers: Record<string, Answer>): string[] {
  const a = answers[q.id];
  if (q.type === "one") return typeof a === "string" && a ? [a] : [];
  if (q.type === "many") return Array.isArray(a) ? a : [];
  return [];
}

export function visible(q: Question, f: Pick<OtFlow, "scenarios" | "answers" | "bank">) {
  const picked = conditionsOf(f.scenarios);
  if (q.scen && picked.length && !q.scen.some((s) => picked.includes(s))) return false;
  if (q.act) {
    const chosen = f.answers.copm;
    if (!Array.isArray(chosen) || !q.act.some((x) => chosen.includes(x))) return false;
  }
  return true;
}

/** Each visible question and the follow-ups its answers open, in order. */
export function walk(
  qs: Question[],
  f: Pick<OtFlow, "scenarios" | "answers" | "bank">,
  fn: (q: Question) => void,
) {
  for (const q of qs) {
    if (!visible(q, f)) continue;
    fn(q);
    if (q.f) for (const o of selectedOf(q, f.answers)) if (q.f[o]) walk(q.f[o], f, fn);
  }
}

export type SectionId = string;
export const sectionQuestions = (id: SectionId) =>
  coreIndex.get(id)?.core ?? sectionIndex.get(id)?.qs ?? [];
export const sectionName = (id: SectionId) =>
  coreIndex.has(id) ? "Core questions" : (sectionIndex.get(id)?.name ?? id);
export const sectionNote = (id: SectionId) =>
  coreIndex.has(id)
    ? coreIndex.get(id)?.copm
      ? "Occupational profile and priorities."
      : "Concerns and goals, in the patient's words."
    : sectionIndex.get(id)?.note;
export const activeSections = (f: Pick<OtFlow, "scenarios" | "bank">): SectionId[] => [
  bankOf(f).coreId,
  ...f.scenarios.filter((s) => sectionIndex.has(s)),
];

/**
 * The areas listed as "Your areas" in the second step. Where the chosen ones have activities to
 * score they are listed on their own, and the rest (core and condition questions) sit under
 * "Also record". Older drafts keep the list they were written with.
 */
export function assessAreas(f: Pick<OtFlow, "scenarios" | "bank">): SectionId[] {
  const withItems = f.scenarios.filter((s) => sectionItems(s).length);
  return withItems.length ? withItems : activeSections(f);
}

const answered = (a: Answer | undefined) =>
  a !== undefined && a !== "" && !(Array.isArray(a) && !a.length);

export function sectionProgress(
  id: SectionId,
  f: Pick<OtFlow, "scenarios" | "answers" | "bank"> & Partial<Pick<OtFlow, "items">>,
) {
  const items = sectionItems(id);
  if (items.length) {
    // An answer given before activities had results still counts.
    const done = items.filter((i) => itemDone(f.items?.[i.id]) || answered(f.answers[i.id])).length;
    return { total: items.length, done };
  }
  let total = 0;
  let done = 0;
  // Free-text questions count only in a section that has nothing else (the core questions of
  // disciplines other than occupational therapy), so it doesn't read 0 of 0.
  const qs = sectionQuestions(id);
  const textOnly = qs.every((q) => q.type === "text");
  walk(qs, f, (q) => {
    if (q.type === "text" && !textOnly) return;
    total += 1;
    if (answered(f.answers[q.id])) done += 1;
  });
  return { total, done };
}

export type RuleItem = { text: string; from: string[] };

/** Flags and suggested recommendations from what the therapist recorded. Suggestions only. */
export function ruleResults(
  f: Pick<OtFlow, "scenarios" | "answers" | "bank"> & Partial<Pick<OtFlow, "items">>,
) {
  const flags = new Map<string, Set<string>>();
  const recs = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, k: string, from: string) => {
    if (!m.has(k)) m.set(k, new Set());
    m.get(k)?.add(from);
  };
  for (const id of activeSections(f)) {
    walk(sectionQuestions(id), f, (q) => {
      for (const o of selectedOf(q, f.answers)) {
        if (q.flag?.[o]) add(flags, q.flag[o], q.t);
        if (q.rec?.[o]) add(recs, q.rec[o], q.t);
      }
      const v = f.answers[q.id];
      if (q.type === "num" && q.hi && typeof v === "number" && v >= q.hi.n) {
        add(flags, q.hi.flag, q.t);
        add(recs, q.hi.rec, q.t);
      }
    });
  }
  const list = (m: Map<string, Set<string>>): RuleItem[] =>
    [...m.entries()].map(([text, from]) => ({ text, from: [...from] }));
  for (const id of f.scenarios) {
    for (const item of sectionItems(id)) {
      const r = f.items?.[item.id];
      if (!r || r.how === "Not assessed") continue;
      const from = `${item.name}: ${r.help.toLowerCase()}`;
      const heavy = ["Moderate help", "Maximal help", "Dependent"].includes(r.help);
      if (id === "fa-mobility" && heavy) add(flags, "Falls risk", from);
      if (id === "fa-personal" && ["Maximal help", "Dependent"].includes(r.help))
        add(recs, "Plan carer training for personal care", from);
      if (id === "fa-home" && r.note.trim())
        add(recs, "Review home modifications", `${item.name}: ${r.note.trim()}`);
    }
  }
  return { flags: list(flags), recs: list(recs) };
}

export const isEscalation = (flag: string) => flag.startsWith("Escalate");
export const escalations = (
  f: Pick<OtFlow, "scenarios" | "answers" | "bank"> & Partial<Pick<OtFlow, "items">>,
) => ruleResults(f).flags.filter((x) => isEscalation(x.text));

export type CopmRow = {
  activity: string;
  area: string;
  importance: number | null;
  performance: number | null;
  satisfaction: number | null;
};

/** The chosen COPM activities, rated ones first by importance. */
export function copmRows(f: Pick<OtFlow, "answers">): CopmRow[] {
  const chosen = f.answers.copm;
  if (!Array.isArray(chosen)) return [];
  const n = (k: string) => {
    const v = f.answers[k];
    return typeof v === "number" ? v : null;
  };
  return chosen
    .map((a) => ({
      activity: a,
      area: areaOf[a] ?? "",
      importance: n(`cI${keyOf(a)}`),
      performance: n(`cP${keyOf(a)}`),
      satisfaction: n(`cS${keyOf(a)}`),
    }))
    .sort((x, y) => (y.importance ?? -1) - (x.importance ?? -1));
}
export const ratedCopm = (f: Pick<OtFlow, "answers">) =>
  copmRows(f).filter((r) => r.performance !== null);

export const average = (list: (number | null | undefined)[]) => {
  const xs = list.filter((x): x is number => typeof x === "number");
  return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;
};

/** The answers of a section as question and answer pairs, COPM ratings left to their table. */
/** The findings table: one row for each activity with a result, in the chosen areas. */
export function itemRows(f: Pick<OtFlow, "scenarios" | "items">) {
  return f.scenarios.flatMap((id) =>
    sectionItems(id).flatMap((item) => {
      const r = f.items[item.id];
      if (!r || !(itemDone(r) || r.value || r.note)) return [];
      return [
        {
          id: item.id,
          activity: `${itemById[item.id]?.area ?? ""} · ${item.name}`,
          help: r.how === "Not assessed" ? "Not assessed" : r.help || "–",
          measure:
            [r.value && `${r.value} ${r.unit}`.trim(), r.conditions, r.note]
              .filter(Boolean)
              .join(", ") || "–",
          how: r.how === "Not assessed" ? r.reason || "–" : r.how || "–",
        },
      ];
    }),
  );
}

/** What has been measured so far, the starred results marked. */
export const measuredItems = (f: Pick<OtFlow, "scenarios" | "items">) =>
  f.scenarios.flatMap((id) =>
    sectionItems(id).flatMap((item) => {
      const r = f.items[item.id];
      return r?.value
        ? [{ name: item.name, value: `${r.value} ${r.unit}`.trim(), baseline: r.baseline }]
        : [];
    }),
  );

export function answerRows(
  id: SectionId,
  f: Pick<OtFlow, "scenarios" | "answers" | "bank"> & Partial<Pick<OtFlow, "items">>,
) {
  const out: [string, string][] = [];
  walk(sectionQuestions(id), f, (q) => {
    if (q.id === "copm" || /^c[IPS]/.test(q.id) || f.items?.[q.id]) return;
    const a = f.answers[q.id];
    if (!answered(a)) return;
    out.push([q.t, Array.isArray(a) ? a.join(", ") : String(a)]);
  });
  return out;
}

/* ------------------------------------------------------------------ report */

export type ReportContext = {
  patientFirst: string;
  reason: string;
  referral: string;
  therapistSafety: string;
  observations: string[];
  tools: string[];
  recording: string;
  /** Consent as recorded at intake, in plain words. */
  consent: string;
  /** How the patient was seen, from the booking: "home visit", "telehealth". */
  visit: string;
};

export type ReportSection = {
  key: string;
  heading: string;
  body: string;
  table?: "copm" | "answers";
  /** Shown even when empty, because signing needs it. */
  must?: boolean;
};

const bullets = (l: string[]) => l.map((x) => `• ${x}`).join("\n");

/** The report as the answers write it, before the therapist's own edits. */
export function generatedSections(f: OtFlow, c: ReportContext): ReportSection[] {
  const { recs, flags } = ruleResults(f);
  const agreed = recs.filter((r) => f.recsAgreed.includes(r.text)).map((r) => r.text);
  const bank = bankOf(f);
  const areas = f.scenarios.map((s) => sectionName(s).toLowerCase());
  const concerns = f.answers[concernsId(bank.id)];
  const priorities = bank.copm
    ? f.answers.c1
    : typeof concerns === "string" && concerns.trim()
      ? [concerns.trim().replace(/[.\s]+$/, "")]
      : [];
  const included = f.comments.filter((x) => x.inReport).map((x) => x.text);
  const limits = f.limits.filter((x) => x !== "None");
  // Drafts with measured results print the shorter numbered report.
  const measured = usesItems(f);
  const next = f.nextStep
    ? `${f.nextStep}.${f.nextStep !== "No follow-up planned" && (f.nextOwner || f.nextDue) ? ` Owner: ${f.nextOwner || "not set"}${f.nextDue ? `, due ${f.nextDue}` : ""}.` : ""}`
    : "";
  const recommended = [...new Set([...agreed, ...f.recommendations])];
  return [
    {
      key: "reason",
      heading: "Reason for referral",
      body: `${c.patientFirst} was referred for ${c.reason.toLowerCase().replace(/[.\s]+$/, "") || bank.discipline.toLowerCase()}.${areas.length ? ` Areas assessed: ${areas.join(", ")}.` : ""}${f.visitType || c.visit ? ` Seen by ${(f.visitType || c.visit).toLowerCase()}.` : ""}`,
    },
    {
      key: "history",
      heading: measured ? "Background and precautions" : "Background and history",
      body: [
        c.referral ? `${c.referral.replace(/\.$/, "")}.` : "",
        `Precautions: ${
          f.precautions
            .filter((x) => x !== "None")
            .join(", ")
            .toLowerCase() || "none recorded"
        }.`,
        c.therapistSafety ? `Therapist safety: ${c.therapistSafety}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    },
    {
      key: "consent",
      heading: "Consent and attendance",
      body: `${c.consent}${f.present.length ? ` Present: ${f.present.join(", ").toLowerCase()}.` : ""}${c.recording ? ` ${c.recording}` : ""}`,
    },
    {
      key: "priorities",
      heading: measured
        ? `${c.patientFirst}’s priorities`
        : bank.copm
          ? "Occupational priorities"
          : "Priorities",
      body:
        Array.isArray(priorities) && priorities.length
          ? `What matters most to ${c.patientFirst}: ${priorities.join(", ").toLowerCase()}.`
          : "",
      table: "copm",
    },
    { key: "observed", heading: "Observed function", body: bullets(c.observations) },
    { key: "findings", heading: "Assessment findings", body: "", table: "answers" },
    { key: "tools", heading: "Standardised assessments", body: bullets(c.tools) },
    {
      key: "flags",
      heading: measured ? "Risks" : "Areas requiring review",
      body: flags.length
        ? `${bullets(flags.map((x) => x.text))}\nRequires review based on what the therapist recorded; not a diagnosis.`
        : "",
    },
    {
      key: "strengths",
      heading: "Strengths",
      body: f.strengths.length ? `${f.strengths.join(", ")}.` : "",
    },
    {
      key: "interpretation",
      heading: "Clinical interpretation",
      body: f.interpretation.trim(),
      must: true,
    },
    {
      key: "recommendations",
      heading: measured ? "Recommendations and plan" : "Recommendations",
      body: bullets(measured && next ? [...recommended, `Next step: ${next}`] : recommended),
    },
    {
      key: "plan",
      heading: "Plan and next steps",
      body: measured ? "" : next,
    },
    {
      key: "limits",
      heading: measured ? "Limitations" : "Limitations of this assessment",
      body: limits.length ? `${limits.join(", ")}.` : "",
    },
    {
      key: "remarks",
      heading: "Final remarks",
      body: [f.remarks.trim(), bullets(included)].filter(Boolean).join("\n"),
    },
  ];
}

export type FinalSection = ReportSection & { included: boolean; edited: boolean; custom: boolean };

/** The report with the therapist's edits: headings, text, sections left out and their own sections. */
export function reportSections(f: OtFlow, c: ReportContext): FinalSection[] {
  const base = generatedSections(f, c).map((s) => {
    const o = f.report.sections[s.key] ?? {};
    return {
      ...s,
      heading: o.heading?.trim() || s.heading,
      body: o.body ?? s.body,
      included: o.included !== false,
      edited: o.body !== undefined || Boolean(o.heading),
      custom: false,
    };
  });
  const extra = f.report.extra.map((x) => ({
    key: x.id,
    heading: x.heading.trim() || "Additional information",
    body: x.body,
    included: true,
    edited: true,
    custom: true,
  }));
  return [...base, ...extra];
}

/** What the signed document shows: included sections with something in them. */
export function printedSections(
  f: OtFlow,
  c: ReportContext,
  has: { copm: boolean; answers: boolean },
) {
  return reportSections(f, c).filter(
    (s) =>
      s.included &&
      (s.body.trim() ||
        s.must ||
        (s.table === "copm" && has.copm) ||
        (s.table === "answers" && has.answers)),
  );
}

/** The report as plain text, for the record and the legacy summary. */
export function reportText(f: OtFlow, c: ReportContext) {
  return printedSections(f, c, { copm: true, answers: true })
    .map((s) => `${s.heading}\n${s.body.trim()}`)
    .join("\n\n");
}

/* ------------------------------------------------------------------ signing checks */

export type Check = { label: string; tab: string; anchor: string };

/**
 * Only the initial consent has to be filled in (decided 16 Dec 2026). The other two checks are not
 * fields: an escalation the Lead hasn't heard about, and a recording still running.
 */
/** Drafts that record results per activity; older ones keep the checks they were written under. */
export const usesItems = (f: Pick<OtFlow, "scenarios" | "items">) =>
  Object.keys(f.items).length > 0 || f.scenarios.some((s) => s.startsWith("fa-"));

export function reportBlockers(f: OtFlow, live: { recording: boolean } = { recording: false }) {
  const out: Check[] = [];
  if (!f.consentAssess)
    out.push({ label: "Record consent", tab: "scenario", anchor: "fi-consent" });
  if (escalations(f).length && !f.leadTold)
    out.push({
      label: "Tell the Clinical Lead about the escalation flag",
      tab: "report",
      anchor: "rp-sign",
    });
  if (live.recording) out.push({ label: "Stop the recording", tab: "report", anchor: "" });
  return out;
}

/** A score typed as a plain number, so it can be a goal's starting point. */
export const isScore = (x: string) => /^-?\d+(\.\d+)?$/.test(x.trim());

export function reportOptional(f: OtFlow, observations: number, scored = false) {
  const out: Check[] = [];
  if (usesItems(f)) {
    for (const id of f.scenarios) {
      const left = sectionItems(id).filter(
        (i) => !itemDone(f.items[i.id]) && !answered(f.answers[i.id]),
      );
      if (left.length)
        out.push({
          label: `${sectionName(id)}: ${left.length} not scored`,
          tab: "assess",
          anchor: `sec-${id}`,
        });
    }
  }
  if (!f.interpretation.trim())
    out.push({ label: "Your interpretation", tab: "findings", anchor: "fi-interp" });
  if (
    f.nextStep === "Start treatment plan" &&
    !scored &&
    !Object.values(f.items).some((r) => r.baseline && r.value.trim())
  )
    out.push({
      label: "Goal baseline: add a standardised score, or mark an activity result as baseline",
      tab: "assess",
      anchor: "",
    });
  if (!f.scenarios.length) out.push({ label: "Scenario", tab: "scenario", anchor: "" });
  if (!ratedCopm(f).length) out.push({ label: "COPM ratings", tab: "assess", anchor: "core" });
  if (!observations)
    out.push({ label: "Observed activities", tab: "findings", anchor: "fi-observed" });
  if (!f.nextStep) out.push({ label: "Agreed next step", tab: "findings", anchor: "fi-next" });
  if (!f.remarks.trim()) out.push({ label: "Final remarks", tab: "remarks", anchor: "rm-final" });
  return out;
}

/** The platform's assessment outcome for the next step the therapist agreed. */
export function outcomeFor(next: string) {
  switch (next) {
    case "Start treatment plan":
    case "Follow-up":
      return "Treatment recommendation" as const;
    case "Further assessment":
      return "Further assessment" as const;
    case "Onward referral":
      return "Referral onward" as const;
    case "No follow-up planned":
      return "No further service" as const;
    default:
      return "Report only" as const;
  }
}

/* ------------------------------------------------------------------ plan helpers */

/** Default wording for each goal attainment level, built from the baseline and target. */
export function gasFromScores(baseline: number | null, target: number | null) {
  if (baseline === null || target === null)
    return { "-2": "", "-1": "", "0": "", "1": "", "2": "" };
  return {
    "-2": `Worse than at assessment (below ${baseline}/10)`,
    "-1": `As at assessment: ${baseline}/10`,
    "0": `Expected: ${target}/10`,
    "1": `Better than expected: ${Math.min(10, target + 1)}/10`,
    "2": `Much better: ${Math.min(10, target + 2)}/10`,
  };
}

export type GasText = Record<"-2" | "-1" | "0" | "1" | "2", string>;

/** Session dates for a run of sessions; the review is a week after the last. */
export function sessionDates(start: string, count: number, everyDays: number, days: number[] = []) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || count < 1) return [];
  const [y, m, d] = start.split("-").map(Number) as [number, number, number];
  // Weekly on chosen days: every chosen weekday from the first session date on.
  if (everyDays === 7 && days.length) {
    const out: string[] = [];
    for (let i = 0; out.length < Math.min(count, 60) && i < 7 * 60; i += 1) {
      const t = new Date(Date.UTC(y, m - 1, d + i));
      if (days.includes(t.getUTCDay())) out.push(t.toISOString().slice(0, 10));
    }
    return out;
  }
  return Array.from({ length: Math.min(count, 60) }, (_, i) => {
    const t = new Date(Date.UTC(y, m - 1, d + i * everyDays));
    return t.toISOString().slice(0, 10);
  });
}

/* ------------------------------------------------------------------ actions */

const t = (n: number) => z.string().trim().max(n);
const day = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]);
const list = (n = 20) => z.array(t(120)).max(n);

/** Fields saved straight onto the flow; each save is audited. */
export const otPatchSchema = z
  .object({
    present: list(),
    visitType: t(40),
    doorstep: z.object({ read: z.boolean(), checkIn: z.boolean() }),
    identity: z.boolean(),
    consentAssess: z.boolean(),
    consentShare: z.boolean(),
    consentPhotos: z.boolean(),
    historyVerified: z.boolean(),
    precautions: list(),
    scenarios: z.array(t(80)).max(24),
    recsAgreed: list(60),
    recommendations: list(30),
    interpretation: t(4000),
    strengths: list(),
    limits: list(),
    nextStep: t(60),
    nextOwner: t(120),
    nextDue: day,
    leadTold: z.boolean(),
    confirm: z.boolean(),
    remarks: t(6000),
    clinicalNotes: t(8000),
  })
  .partial();
export type OtPatch = z.infer<typeof otPatchSchema>;

const itemPatchSchema = z
  .object({
    help: z.union([z.enum(itemHelpLevels), z.literal("")]),
    how: z.union([z.enum(itemSources), z.literal("")]),
    reason: t(200),
    value: t(40),
    unit: t(60),
    conditions: t(200),
    baseline: z.boolean(),
    note: t(600),
  })
  .partial();
export type ItemPatch = z.infer<typeof itemPatchSchema>;

export const otActions = [
  z.object({ type: z.literal("ot-item"), id: t(160), patch: itemPatchSchema }),
  z.object({ type: z.literal("ot"), patch: otPatchSchema }),
  z.object({
    type: z.literal("ot-answer"),
    id: t(60),
    value: z.union([t(2000), z.array(t(120)).max(20), z.number().min(0).max(10), z.null()]),
  }),
  z.object({
    type: z.literal("ot-report-section"),
    key: t(40),
    heading: t(120).optional(),
    body: t(8000).optional(),
    included: z.boolean().optional(),
    reset: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("ot-report-extra"),
    id: t(60).optional(),
    heading: t(120),
    body: t(8000),
    remove: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("ot-comment"),
    op: z.enum(["add", "toggle", "delete"]),
    id: t(60).optional(),
    text: t(2000).optional(),
  }),
  z.object({ type: z.literal("ot-observation-remove"), id: t(60) }),
  z.object({
    type: z.literal("ot-review"),
    rescore: z
      .object({
        goalId: t(60),
        p: z.number().int().min(0).max(10).nullable().optional(),
        s: z.number().int().min(0).max(10).nullable().optional(),
      })
      .optional(),
    comments: t(4000).optional(),
    outcome: z.union([z.enum(reviewOutcomes), z.literal("")]).optional(),
    confirm: z.boolean().optional(),
    goal: z
      .object({
        goalId: t(60),
        measured: t(200).optional(),
        conditions: t(500).optional(),
        decision: z.union([z.enum(reviewDecisions), z.literal("")]).optional(),
        wording: t(600).optional(),
        target: t(200).optional(),
        by: day.optional(),
      })
      .optional(),
  }),
  z.object({ type: z.literal("ot-review-sign"), nextReviewDate: day.default("") }),
  z.object({
    type: z.literal("ot-review-report"),
    section: z.object({ key: t(40), body: t(8000) }).optional(),
    tell: z.array(t(80)).max(10).optional(),
    sign: z.boolean().optional(),
  }),
] as const;
