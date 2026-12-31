export interface GameQuestion {
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export interface GamePack {
  slug: string;
  title: string;
  category: "Research" | "Biostatistics" | "Ethics" | "Clinical" | "Public Health";
  description: string;
  academyHref: string;
  questions: GameQuestion[];
}

export const BUILT_IN_GAME_PACKS: readonly GamePack[] = [
  {
    slug: "research-designs",
    title: "Research Designs Sprint",
    category: "Research",
    description: "Spot cross-sectional, cohort, case-control, and randomized trial designs under pressure.",
    academyHref: "/academy",
    questions: [
      {
        prompt: "You survey 400 adults in Hawassa at one point in time to measure hypertension prevalence. Which study design is this?",
        options: ["Cross-sectional study", "Randomized controlled trial", "Prospective cohort", "Case-control study"],
        correctIndex: 0,
        explanation: "A cross-sectional study measures exposure and outcome simultaneously at a single point in time.",
      },
      {
        prompt: "To study a rare liver disease, researchers enroll 60 patients with the disease and 120 matched healthy controls, then ask about past exposures. This is a:",
        options: ["Case-control study", "Cross-sectional survey", "Ecological study", "Crossover trial"],
        correctIndex: 0,
        explanation: "Case-control studies start with outcome status and look backward to compare past exposures.",
      },
      {
        prompt: "Which design provides the strongest direct evidence of causality for a new treatment?",
        options: ["Case series", "Randomized controlled trial", "Cross-sectional survey", "Case report"],
        correctIndex: 1,
        explanation: "Random allocation minimizes confounding and selection bias between intervention and control groups.",
      },
      {
        prompt: "Researchers follow 1,200 nonsmoking and smoking nurses forward for 10 years to record who develops COPD. What measure of association is directly calculated?",
        options: ["Odds ratio only", "Relative risk (Risk ratio)", "Prevalence only", "Cronbach's alpha"],
        correctIndex: 1,
        explanation: "Cohort studies track incidence over time, allowing direct calculation of relative risk.",
      },
      {
        prompt: "Why do clinical trials use double-blinding?",
        options: ["To reduce sample size needed", "To prevent both participants and investigators from introducing bias", "To skip ethics approval", "To guarantee p < 0.05"],
        correctIndex: 1,
        explanation: "Blinding both participants and assessors reduces placebo, performance, and detection bias.",
      },
      {
        prompt: "A study finds coffee drinkers have higher lung cancer rates, solely because coffee drinkers also smoke more. Smoking is acting as a:",
        options: ["Confounder", "Gold standard", "Placebo", "Sampling frame"],
        correctIndex: 0,
        explanation: "A confounder is associated with both the exposure and the outcome, distorting the apparent link.",
      },
      {
        prompt: "Assuming every individual in a country with high sugar sales eats lots of sugar is called:",
        options: ["Recall bias", "Ecological fallacy", "Selection bias", "Hawthorne effect"],
        correctIndex: 1,
        explanation: "The ecological fallacy draws conclusions about individuals solely from group-level data.",
      },
      {
        prompt: "Which evidence source synthesizes findings across multiple comparable primary studies using statistical pooling?",
        options: ["Meta-analysis", "Case report", "Pilot interview", "Expert opinion letter"],
        correctIndex: 0,
        explanation: "A meta-analysis quantitatively combines results from multiple eligible studies inside a systematic review.",
      },
    ],
  },
  {
    slug: "biostatistics-tests",
    title: "Pick the Right Test",
    category: "Biostatistics",
    description: "Rapid-fire scenarios covering χ², t-tests, ANOVA, correlation, p-values, and Odds Ratios.",
    academyHref: "/academy",
    questions: [
      {
        prompt: "Comparing mean systolic blood pressure between two independent groups (normal distribution). Which test fits best?",
        options: ["Chi-square test", "Independent-samples t-test", "McNemar test", "Fisher exact test"],
        correctIndex: 1,
        explanation: "An independent t-test (such as Welch's t-test) compares the means of two independent continuous groups.",
      },
      {
        prompt: "Checking whether smoking status (Yes/No) is associated with asthma (Yes/No) with large cell counts. Which test fits?",
        options: ["Pearson chi-square (χ²) test", "One-way ANOVA", "Pearson correlation", "Paired t-test"],
        correctIndex: 0,
        explanation: "The chi-square test evaluates independence between two categorical variables when expected counts are adequate.",
      },
      {
        prompt: "Comparing mean hemoglobin across 4 regions in one test before post-hoc checks requires:",
        options: ["Paired t-test", "One-way ANOVA", "Chi-square test", "Simple odds ratio"],
        correctIndex: 1,
        explanation: "ANOVA compares continuous means across three or more independent groups while controlling Type I error.",
      },
      {
        prompt: "An adjusted Odds Ratio is 1.45 with a 95% confidence interval of (0.94, 2.24). What does this indicate?",
        options: ["Statistically significant increase", "Statistically significant decrease", "Not statistically significant at α = 0.05", "Study had zero bias"],
        correctIndex: 2,
        explanation: "Because the 95% CI includes the null value of 1.0, the result is not statistically significant at α = 0.05.",
      },
      {
        prompt: "Which correlation coefficient should you choose when two continuous variables are heavily skewed with outliers?",
        options: ["Spearman's rank correlation (ρ)", "Chi-square", "Odds ratio", "Kaplan-Meier"],
        correctIndex: 0,
        explanation: "Spearman's ρ uses ranks, making it robust to skewness, outliers, and monotonic non-linear trends.",
      },
      {
        prompt: "What is a Type I error (α) in hypothesis testing?",
        options: ["Failing to detect a true difference", "Rejecting a true null hypothesis (false positive)", "Using a graph instead of a table", "Having missing demographic data"],
        correctIndex: 1,
        explanation: "Type I error occurs when you conclude an effect exists even though the null hypothesis is true.",
      },
      {
        prompt: "A p-value of 0.02 correctly means:",
        options: ["There is a 2% chance the null hypothesis is true", "If the null hypothesis were true, data this extreme would occur 2% of the time", "The treatment works 98% of patients", "The study is free of confounding"],
        correctIndex: 1,
        explanation: "A p-value measures how surprising the observed data are assuming the null hypothesis holds.",
      },
      {
        prompt: "Which nonparametric test compares two independent groups when the continuous outcome is strongly skewed?",
        options: ["Mann-Whitney U test", "One-way ANOVA", "Chi-square test", "Paired t-test"],
        correctIndex: 0,
        explanation: "The Mann-Whitney U test compares rank distributions between two independent groups without assuming normality.",
      },
    ],
  },
  {
    slug: "survey-bias-ethics",
    title: "Spot the Flaw & Ethics",
    category: "Ethics",
    description: "Catch leading questions, double-barreled wording, biases, and research ethics slips.",
    academyHref: "/academy",
    questions: [
      {
        prompt: "\"How satisfied were you with the clinic's speed and staff friendliness?\" What is the main flaw?",
        options: ["Double-barreled question", "Too short", "Uses numbers", "No spelling error"],
        correctIndex: 0,
        explanation: "Asking two separate constructs (speed and friendliness) in one item forces a single unclear answer.",
      },
      {
        prompt: "\"Don't you agree that mobile health reminders clearly improve care?\" This is an example of:",
        options: ["Leading question", "Validated Likert scale", "Random sampling", "Skip logic"],
        correctIndex: 0,
        explanation: "Phrasing that pushes the respondent toward one side introduces measurement bias.",
      },
      {
        prompt: "Asking mothers to recall exact clinic wait times from 5 years ago most risks:",
        options: ["Recall bias", "Attrition bias", "Lead-time bias", "Hawthorne effect"],
        correctIndex: 0,
        explanation: "Long look-back periods make accurate memory unreliable and often differ between cases and controls.",
      },
      {
        prompt: "When respondents underreport alcohol use during a face-to-face interview, this reflects:",
        options: ["Social desirability bias", "Interviewer blinding", "Publication bias", "Confounding by indication"],
        correctIndex: 0,
        explanation: "People tend to adjust sensitive answers toward what they perceive as socially acceptable.",
      },
      {
        prompt: "Which element is strictly required for valid informed consent?",
        options: ["Large financial gift", "Voluntary participation with freedom to withdraw without penalty", "Publicly publishing participant names", "Skipping study risks"],
        correctIndex: 1,
        explanation: "Participants must voluntarily agree after understanding purpose, risks, benefits, and right to withdraw.",
      },
      {
        prompt: "Which response set best measures an unbiased 5-point agreement scale?",
        options: ["Agree, Slightly Agree, Mostly Agree, Strongly Agree, Completely Agree", "Strongly Disagree, Disagree, Neutral, Agree, Strongly Agree", "Yes, Probably, Maybe, Very Yes, No", "Good, Great, Excellent, Fair, Best"],
        correctIndex: 1,
        explanation: "A balanced scale gives equal positive and negative anchors around a clear neutral midpoint.",
      },
      {
        prompt: "Recruiting participants exclusively from a private clinic to represent an entire city causes:",
        options: ["Selection bias", "Type I error", "Recall bias", "Publication bias"],
        correctIndex: 0,
        explanation: "A non-representative recruitment source skews the sample away from the target population.",
      },
      {
        prompt: "Before exporting survey data to SPSS, R, or Stata for a public report, researchers should remove:",
        options: ["Age categories", "Names, phone numbers, and exact national IDs", "Outcome variables", "Sample size counts"],
        correctIndex: 1,
        explanation: "Direct personal identifiers must be removed to protect participant confidentiality.",
      },
    ],
  },
  {
    slug: "clinical-medicine-quickfire",
    title: "Clinical Medicine Quickfire",
    category: "Clinical",
    description: "Fast clinical pearls across internal medicine, emergencies, pediatrics, and OB/GYN.",
    academyHref: "/academy",
    questions: [
      {
        prompt: "What is the first-line emergency medication for severe anaphylaxis?",
        options: ["Oral antihistamine", "Intramuscular epinephrine (adrenaline)", "IV normal saline only", "Inhaled steroid"],
        correctIndex: 1,
        explanation: "Immediate IM epinephrine into the mid-outer thigh is the lifesaving first-line treatment for anaphylaxis.",
      },
      {
        prompt: "Which HbA1c threshold is generally used to diagnose diabetes mellitus?",
        options: ["≥ 5.0%", "≥ 5.7%", "≥ 6.5%", "≥ 8.0%"],
        correctIndex: 2,
        explanation: "An HbA1c of 6.5% or higher (confirmed on repeat testing when asymptomatic) meets diagnostic criteria for diabetes.",
      },
      {
        prompt: "Which classic triad raises strong suspicion for acute bacterial meningitis in adults?",
        options: ["Fever, neck stiffness, and altered mental status", "Cough, hemoptysis, and weight loss", "Jaundice, rash, and bradycardia", "Polyuria, polydipsia, and tremor"],
        correctIndex: 0,
        explanation: "Fever, nuchal rigidity, and altered mental status are the classic meningitis triad (though not all three are always present).",
      },
      {
        prompt: "In anemia evaluation, a low mean corpuscular volume (MCV < 80 fL) classifies the anemia as:",
        options: ["Macrocytic", "Microcytic", "Normocytic", "Megaloblastic"],
        correctIndex: 1,
        explanation: "Microcytic anemia (MCV < 80 fL) commonly points to iron deficiency or thalassemia trait.",
      },
      {
        prompt: "Which three bedside items make up the qSOFA score for screening possible sepsis?",
        options: ["Fever, WBC, and lactate", "Respiratory rate ≥22, altered mentation, and SBP ≤100 mmHg", "Heart rate >100, SpO2 <92%, and urine output", "Blood glucose, sodium, and creatinine"],
        correctIndex: 1,
        explanation: "qSOFA uses tachypnea (≥22/min), altered mental status, and hypotension (SBP ≤100 mmHg) at the bedside.",
      },
      {
        prompt: "Hypertensive emergency differs from severe asymptomatic hypertension primarily by:",
        options: ["Patient age alone", "Presence of acute target-organ damage", "Family history of stroke", "Time of day measured"],
        correctIndex: 1,
        explanation: "Acute end-organ damage (e.g., encephalopathy, pulmonary edema, AKI, aortic dissection) defines a hypertensive emergency.",
      },
      {
        prompt: "Which finding defines preeclampsia after 20 weeks of gestation?",
        options: ["Low blood pressure with headache", "New-onset hypertension (≥140/90) with proteinuria or severe features", "Isolated ankle edema in normal BP", "Mild nausea in the first trimester"],
        correctIndex: 1,
        explanation: "Preeclampsia is diagnosed with BP ≥140/90 after 20 weeks plus proteinuria or end-organ dysfunction.",
      },
      {
        prompt: "Which core test is widely used as the rapid molecular first-line test for pulmonary TB and rifampicin resistance?",
        options: ["Xpert MTB/RIF", "Serum amylase", "Widal test", "Urine dipstick"],
        correctIndex: 0,
        explanation: "Xpert MTB/RIF rapidly detects Mycobacterium tuberculosis DNA and rifampicin resistance from sputum.",
      },
      {
        prompt: "Which ECG finding is most classically associated with acute ST-elevation myocardial infarction (STEMI)?",
        options: ["Persistent ST-segment elevation in contiguous leads", "Uniformly low voltage only", "Isolated sinus arrhythmia", "Shortened PR interval alone"],
        correctIndex: 0,
        explanation: "New ST elevation in two or more contiguous leads supports acute transmural myocardial injury (STEMI).",
      },
      {
        prompt: "Which complication is a hallmark feature classifying severe Plasmodium falciparum malaria?",
        options: ["Mild seasonal rhinitis", "Impaired consciousness (cerebral malaria) or severe anemia", "Normal hemoglobin and alert state", "Isolated itching after a bite"],
        correctIndex: 1,
        explanation: "WHO severe malaria criteria include prostration, impaired consciousness, severe anemia, acidosis, or organ dysfunction.",
      },
    ],
  },
  {
    slug: "public-health-ethiopia",
    title: "Public Health & Epidemiology",
    category: "Public Health",
    description: "Outbreak response, screening accuracy, surveillance, and Ethiopian public health essentials.",
    academyHref: "/academy",
    questions: [
      {
        prompt: "In screening tests, sensitivity measures the proportion of:",
        options: ["True positives among people who actually have the disease", "True negatives among healthy people", "False positives among everyone tested", "Vaccinated people in a town"],
        correctIndex: 0,
        explanation: "Sensitivity = TP / (TP + FN); highly sensitive tests are great for ruling out disease when negative.",
      },
      {
        prompt: "During a suspected cholera outbreak, 200 people drank from a well and 50 became ill. What is the attack rate?",
        options: ["4%", "25%", "50%", "75%"],
        correctIndex: 1,
        explanation: "Attack rate = (new cases / population at risk) = 50 / 200 = 25%.",
      },
      {
        prompt: "Case fatality rate (CFR) specifically measures:",
        options: ["Total deaths in a country per 1,000 people", "Proportion of diagnosed cases of a disease who die from it", "Number of hospital beds per region", "Births per 1,000 women"],
        correctIndex: 1,
        explanation: "CFR is deaths from the disease divided by total cases of the disease, expressed as a percentage to indicate severity.",
      },
      {
        prompt: "Which mosquito genus transmits malaria parasites in Ethiopia?",
        options: ["Aedes", "Anopheles", "Culex", "Mansonia"],
        correctIndex: 1,
        explanation: "Female Anopheles mosquitoes transmit Plasmodium parasites responsible for malaria.",
      },
      {
        prompt: "Which surveillance framework is used across Ethiopia for weekly and immediate reporting of priority epidemic-prone diseases?",
        options: ["IDSR / PHEM", "TNM staging", "APGAR scoring", "GCS grading"],
        correctIndex: 0,
        explanation: "Integrated Disease Surveillance and Response (IDSR) under PHEM coordinates priority disease reporting.",
      },
      {
        prompt: "Which measure best reflects the frequency of NEW cases developing over time?",
        options: ["Incidence", "Point prevalence", "Lifetime prevalence", "Odds"],
        correctIndex: 0,
        explanation: "Incidence captures newly occurring cases over a specified period in a population at risk.",
      },
      {
        prompt: "A test with very high specificity (99%) produces:",
        options: ["Very few false positives among healthy people", "Very few false negatives", "Complete disease cure rate", "No need for clinical judgment"],
        correctIndex: 0,
        explanation: "Specificity = TN / (TN + FP); high specificity makes a positive result strong evidence to rule in disease.",
      },
      {
        prompt: "In outbreak investigation, what is the primary purpose of an epidemic curve (epi curve)?",
        options: ["Plotting cases by date of onset to reveal time trend and transmission pattern", "Calculating drug cost per clinic", "Replacing informed consent", "Measuring lab pH"],
        correctIndex: 0,
        explanation: "An epi curve visualizes onset times, helping distinguish point-source vs propagated outbreaks.",
      },
    ],
  },
];

export function getGamePackBySlug(slug: string): GamePack | null {
  return BUILT_IN_GAME_PACKS.find((pack) => pack.slug === slug) ?? null;
}
