"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: "who-can-publish",
    question: "Who can use Tinat?",
    answer:
      "Researchers, students, institutions, participants, and field teams can use Tinat tools suited to their role. Available features may depend on account permissions and the current study or project.",
  },
  {
    id: "publishing-cost",
    question: "How much does it cost to publish an online study?",
    answer:
      "The platform describes online study publishing as free, with no credit deposits or platform fees. Study participation rewards and field compensation are separate flows and should be reviewed in the study setup.",
  },
  {
    id: "field-collection",
    question: "How does in-person field collection work?",
    answer:
      "If you need responses from rural areas, clinics, or people without smartphones, you can assign field enumerators. Enumerators interview participants in person using local languages (Amharic, Afaan Oromo, Tigrinya, Somali) and enter the responses. Enumerators are paid directly in Birr (ETB).",
  },
  {
    id: "download-data",
    question: "What research outputs can I use?",
    answer:
      "Tinat includes analysis and visualization workflows and can export datasets in supported formats such as CSV, Excel, SPSS, R, and Stata, subject to study settings and applicable de-identification rules.",
  },
  {
    id: "privacy-protection",
    question: "How is participant privacy protected?",
    answer:
      "Responses are coded and linked only to a random respondent code. Researchers receive de-identified datasets and do not receive participant names or phone numbers.",
  },
  {
    id: "ecosystem-tools",
    question: "Is Tinat only for public studies?",
    answer:
      "No. Tinat also includes collaborative projects, literature discovery and saved references, research tools, Tinat Academy, private link-based Tinat Forms, and Tinat Ask.",
  },
];

export function LandingFaq() {
  const [openId, setOpenId] = useState<string | null>("who-can-publish");

  const toggleItem = (id: string) => {
    setOpenId(openId === id ? null : id);
  };

  return (
    <section id="faq" className="relative z-10 py-16 lg:py-20 bg-muted/20 text-foreground border-b border-border scroll-mt-16 transition-colors duration-200">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: FAQ_ITEMS.map((faq) => ({
              "@type": "Question",
              name: faq.question,
              acceptedAnswer: {
                "@type": "Answer",
                text: faq.answer,
              },
            })),
          }).replace(/</g, "\\u003c"),
        }}
      />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="text-center space-y-2 max-w-xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Frequently Asked Questions
          </h2>
          <p className="text-muted-foreground text-sm">
            Quick answers about using the Tinat research ecosystem.
          </p>
        </div>

        <div className="divide-y divide-border border-t border-b border-border">
          {FAQ_ITEMS.map((faq) => {
            const isOpen = openId === faq.id;
            return (
              <div key={faq.id} className="py-4">
                <button
                  type="button"
                  onClick={() => toggleItem(faq.id)}
                  aria-expanded={isOpen}
                  aria-controls={`faq-answer-${faq.id}`}
                  className="w-full text-left flex items-start sm:items-center justify-between gap-4 py-1 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg transition-colors"
                >
                  <span
                    className={`text-sm sm:text-base font-medium transition-colors ${
                      isOpen
                        ? "text-emerald-700 dark:text-emerald-400 font-semibold"
                        : "text-foreground group-hover:text-emerald-700 dark:group-hover:text-emerald-400"
                    }`}
                  >
                    {faq.question}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-muted-foreground shrink-0 mt-1 sm:mt-0 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-emerald-700 dark:text-emerald-400" : "group-hover:text-foreground"
                    }`}
                  />
                </button>

                <div
                  id={`faq-answer-${faq.id}`}
                  hidden={!isOpen}
                  className="pt-2 pb-1 text-sm text-muted-foreground leading-relaxed pr-6"
                >
                  {faq.answer}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
