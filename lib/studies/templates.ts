import type { HealthCategory } from "@/lib/healthCategories";

export interface StudyTemplateQuestion {
  text: string;
  type:
    | "SHORT_TEXT"
    | "LONG_TEXT"
    | "SINGLE_CHOICE"
    | "MULTIPLE_CHOICE"
    | "NUMBER"
    | "YES_NO"
    | "LINEAR_SCALE";
  required: boolean;
  options: string[];
  scaleMin?: number;
  scaleMax?: number;
  scaleMinLabel?: string;
  scaleMaxLabel?: string;
}

export interface StudyStarterTemplate {
  id: string;
  shortLabel: string;
  title: string;
  category: HealthCategory;
  estimatedMinutes: number;
  description: string;
  objective: string;
  targetPopulation: string;
  recruitmentMethod: string;
  containsSensitiveTopics: boolean;
  questions: StudyTemplateQuestion[];
}

export const STUDY_STARTER_TEMPLATES: readonly StudyStarterTemplate[] = [
  {
    id: "kap-survey",
    shortLabel: "KAP Survey",
    title: "Knowledge, Attitudes, and Practices (KAP) Survey",
    category: "Public Health",
    estimatedMinutes: 6,
    description:
      "Structured baseline KAP questionnaire covering demographics, core knowledge, attitudes, and preventive practices.",
    objective:
      "To assess participants' knowledge, attitudes, and practices regarding the target health condition and identify key awareness gaps.",
    targetPopulation: "Adults aged 18 years and older in the target community",
    recruitmentMethod: "Online voluntary cohort",
    containsSensitiveTopics: false,
    questions: [
      {
        text: "What is your age in completed years?",
        type: "NUMBER",
        required: true,
        options: [],
      },
      {
        text: "What is the highest level of education you have completed?",
        type: "SINGLE_CHOICE",
        required: true,
        options: [
          "No formal schooling",
          "Primary education",
          "Secondary education",
          "College diploma",
          "University degree or higher",
        ],
      },
      {
        text: "Have you ever heard about this health topic before today?",
        type: "YES_NO",
        required: true,
        options: [],
      },
      {
        text: "Where do you usually get your health information? (Select all that apply)",
        type: "MULTIPLE_CHOICE",
        required: true,
        options: [
          "Health workers / clinics",
          "Radio or television",
          "Social media / Telegram",
          "Family or friends",
          "Community or religious leaders",
        ],
      },
      {
        text: "How confident are you that you understand how to prevent this condition?",
        type: "LINEAR_SCALE",
        required: true,
        options: [],
        scaleMin: 1,
        scaleMax: 5,
        scaleMinLabel: "Not confident",
        scaleMaxLabel: "Very confident",
      },
      {
        text: "I believe early screening or prevention makes a meaningful difference.",
        type: "SINGLE_CHOICE",
        required: true,
        options: [
          "Strongly disagree",
          "Disagree",
          "Neutral",
          "Agree",
          "Strongly agree",
        ],
      },
      {
        text: "In the past 6 months, have you practiced the recommended preventive measure?",
        type: "SINGLE_CHOICE",
        required: true,
        options: ["Always", "Often", "Sometimes", "Rarely", "Never"],
      },
      {
        text: "What is the biggest barrier preventing people in your community from taking action?",
        type: "SINGLE_CHOICE",
        required: true,
        options: [
          "Lack of information",
          "Cost of care or transport",
          "Distance to health facility",
          "Time or workload constraints",
          "Social stigma or misconceptions",
        ],
      },
      {
        text: "What would make health education on this topic more useful to you?",
        type: "LONG_TEXT",
        required: false,
        options: [],
      },
    ],
  },
  {
    id: "mental-health-screening",
    shortLabel: "Mental Health Check-in",
    title: "Stress, Sleep, and Wellbeing Screening Survey",
    category: "Mental & Behavioral Health",
    estimatedMinutes: 5,
    description:
      "Non-diagnostic check-in covering stress load, sleep duration, academic/work burnout, and support access.",
    objective:
      "To examine perceived stress, sleep patterns, and wellbeing indicators and explore associated lifestyle or workload factors.",
    targetPopulation: "University students, trainees, or working adults aged 18+",
    recruitmentMethod: "Online voluntary cohort",
    containsSensitiveTopics: true,
    questions: [
      {
        text: "What best describes your current role or status?",
        type: "SINGLE_CHOICE",
        required: true,
        options: [
          "Undergraduate student",
          "Clinical / medical trainee",
          "Postgraduate student",
          "Working professional",
          "Other",
        ],
      },
      {
        text: "On average, how many hours of sleep do you get per night?",
        type: "NUMBER",
        required: true,
        options: [],
      },
      {
        text: "How would you rate your overall sleep quality over the past 2 weeks?",
        type: "LINEAR_SCALE",
        required: true,
        options: [],
        scaleMin: 1,
        scaleMax: 5,
        scaleMinLabel: "Very poor",
        scaleMaxLabel: "Very good",
      },
      {
        text: "Over the last 2 weeks, how often have you felt overwhelmed or unable to cope with daily demands?",
        type: "SINGLE_CHOICE",
        required: true,
        options: [
          "Not at all",
          "Several days",
          "More than half the days",
          "Nearly every day",
        ],
      },
      {
        text: "Over the last 2 weeks, how often have you felt emotionally exhausted by your study or work?",
        type: "SINGLE_CHOICE",
        required: true,
        options: [
          "Not at all",
          "Several days",
          "More than half the days",
          "Nearly every day",
        ],
      },
      {
        text: "Which factors contribute most to your stress right now? (Select all that apply)",
        type: "MULTIPLE_CHOICE",
        required: true,
        options: [
          "Academic or exam pressure",
          "Work hours / shift fatigue",
          "Financial concerns",
          "Family or personal responsibilities",
          "Poor sleep routine",
        ],
      },
      {
        text: "Do you feel you have someone you can talk to when feeling stressed?",
        type: "YES_NO",
        required: true,
        options: [],
      },
      {
        text: "What type of support or resource would help you most?",
        type: "LONG_TEXT",
        required: false,
        options: [],
      },
    ],
  },
  {
    id: "clinic-exit-interview",
    shortLabel: "Clinic Exit Interview",
    title: "Outpatient Clinic Exit Interview & Satisfaction Survey",
    category: "Clinical Research",
    estimatedMinutes: 4,
    description:
      "Concise patient exit survey measuring wait time, provider communication, facility cleanliness, and care experience.",
    objective:
      "To measure patient-reported service quality, waiting time, and satisfaction immediately after an outpatient visit.",
    targetPopulation: "Patients exiting participating outpatient clinics",
    recruitmentMethod: "Clinic-based consecutive sampling",
    containsSensitiveTopics: false,
    questions: [
      {
        text: "Which type of service did you visit today?",
        type: "SINGLE_CHOICE",
        required: true,
        options: [
          "General outpatient (OPD)",
          "Maternal / antenatal care",
          "Child health / immunization",
          "Chronic disease follow-up",
          "Laboratory / pharmacy",
        ],
      },
      {
        text: "Approximately how many minutes did you wait before seeing a clinician?",
        type: "NUMBER",
        required: true,
        options: [],
      },
      {
        text: "Did the health worker explain your diagnosis or plan in a language you clearly understood?",
        type: "YES_NO",
        required: true,
        options: [],
      },
      {
        text: "How satisfied were you with the privacy and respect shown during your visit?",
        type: "LINEAR_SCALE",
        required: true,
        options: [],
        scaleMin: 1,
        scaleMax: 5,
        scaleMinLabel: "Very dissatisfied",
        scaleMaxLabel: "Very satisfied",
      },
      {
        text: "How clean and well-organized was the waiting and examination area?",
        type: "SINGLE_CHOICE",
        required: true,
        options: ["Poor", "Fair", "Good", "Very good", "Excellent"],
      },
      {
        text: "Were all prescribed medicines or tests available at the facility today?",
        type: "SINGLE_CHOICE",
        required: true,
        options: ["All available", "Some available", "None available", "Not applicable"],
      },
      {
        text: "How likely are you to recommend this clinic to family or friends?",
        type: "LINEAR_SCALE",
        required: true,
        options: [],
        scaleMin: 1,
        scaleMax: 10,
        scaleMinLabel: "Not likely",
        scaleMaxLabel: "Very likely",
      },
      {
        text: "What one change would improve your visit most?",
        type: "LONG_TEXT",
        required: false,
        options: [],
      },
    ],
  },
  {
    id: "community-health-needs",
    shortLabel: "Needs Assessment",
    title: "Community Health Needs Assessment Survey",
    category: "Public Health",
    estimatedMinutes: 7,
    description:
      "Field-ready household survey covering household size, healthcare access, WASH conditions, and priority needs.",
    objective:
      "To identify priority community health concerns, service barriers, and household living conditions to guide program planning.",
    targetPopulation: "Household representatives aged 18+ in study kebeles",
    recruitmentMethod: "Household systematic sampling",
    containsSensitiveTopics: false,
    questions: [
      {
        text: "How many people currently live in your household?",
        type: "NUMBER",
        required: true,
        options: [],
      },
      {
        text: "What is your primary source of drinking water?",
        type: "SINGLE_CHOICE",
        required: true,
        options: [
          "Piped water into dwelling or yard",
          "Public tap / standpipe",
          "Protected well or spring",
          "Unprotected well, spring, or river",
          "Bottled / trucked water",
        ],
      },
      {
        text: "How long does it usually take to reach the nearest health facility (minutes)?",
        type: "NUMBER",
        required: true,
        options: [],
      },
      {
        text: "Which barriers make it difficult for your household to seek healthcare? (Select all that apply)",
        type: "MULTIPLE_CHOICE",
        required: true,
        options: [
          "Transport cost or availability",
          "Service or medication cost",
          "Long waiting times",
          "Shortage of staff or supplies",
          "Language or cultural barriers",
        ],
      },
      {
        text: "Is anyone in your household currently enrolled in Community-Based Health Insurance (CBHI)?",
        type: "YES_NO",
        required: true,
        options: [],
      },
      {
        text: "How urgent is improving maternal and child health services in your neighborhood?",
        type: "LINEAR_SCALE",
        required: true,
        options: [],
        scaleMin: 1,
        scaleMax: 5,
        scaleMinLabel: "Low priority",
        scaleMaxLabel: "Top priority",
      },
      {
        text: "Which single health issue should local health teams prioritize first?",
        type: "SHORT_TEXT",
        required: true,
        options: [],
      },
      {
        text: "Any additional comments about health needs in your community?",
        type: "LONG_TEXT",
        required: false,
        options: [],
      },
    ],
  },
];

export function getStudyTemplateById(id: string): StudyStarterTemplate | null {
  return STUDY_STARTER_TEMPLATES.find((t) => t.id === id) ?? null;
}
