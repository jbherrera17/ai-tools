import { readFileSync, writeFileSync } from "node:fs";
import { buildSession } from "../api/lib/living-book/build.js";
import type { GeneratedSession } from "../api/lib/living-book/types.js";
const plans = JSON.parse(
  readFileSync("content/living-book/think-and-grow-rich-sessions.json", "utf8"),
);
const pages = JSON.parse(
  readFileSync(
    "scripts/fixtures/think-and-grow-rich-principle-quotes.json",
    "utf8",
  ),
);
const sessions = plans.map((p: any) => {
  const data: GeneratedSession = {
    title: p.title,
    headline: p.headline,
    summary: p.summary,
    takeaway: p.teachers[5],
    authorQuote: p.quote,
    teacher: p.summary,
    comprehension: {
      prompt: `How will you use this chapter’s idea in your own life?`,
      options: [
        {
          text: "Read the source, consider its limits, and test a practical next step.",
          correct: true,
          feedback:
            "Yes. Distinguish the author’s claim from the evidence and your own experience.",
        },
        {
          text: "Treat the author’s claims as guarantees of an outcome.",
          correct: false,
          feedback:
            "A book can offer ideas without proving that they guarantee results.",
        },
        {
          text: "Skip reflection and assume the idea applies identically to everyone.",
          correct: false,
          feedback: "Consider your context and what the source actually says.",
        },
      ],
    },
    questions: p.questions.map((label: string, i: number) => ({
      label,
      hint: "Use your own words. A specific example is helpful.",
      teacher: p.teachers[i],
      quote: p.quote,
    })),
  };
  const s = buildSession(
    data,
    p,
    p.number,
    {
      slug: "think-and-grow-rich",
      title: "Think and Grow Rich",
      author: "Napoleon Hill",
      year: "1937",
    },
    pages,
  );
  s.source.document.url =
    "https://dl.icdst.org/pdfs/files3/92e54ffb509e84dfa882ad3835e05a33.pdf";
  s.source.document.edition =
    "1937 text · 2007 free digital eBook reproduction";
  s.source.reference =
    "Napoleon Hill · Think and Grow Rich · 1937 text, 2007 digital reproduction";
  s.source.note =
    "The chapter’s anchor passage is repeated beside reflection questions so you can return to the original words. Quotations are checked against the cited reproduction; printed pages and PDF pages refer to that edition. The questions and Learning Expert notes are editorial additions, not Hill’s original exercises.";
  return s;
});
writeFileSync(
  "public/scripts/living-book/books/think-and-grow-rich-sessions.js",
  "// Generated from reviewed editorial plans. Run npm run build:living-book:sessions.\nexport default " +
    JSON.stringify(sessions, null, 2) +
    ";\n",
);
console.log(`Built ${sessions.length} additional source-cited sessions.`);
