/**
 * A Word (.docx) secondary scheme through the real `parseSowDocx` (mammoth):
 * the Form 1 template — a title row, a header row with the combined
 * "Learning Activities (5-E: …)" column, and lesson cells like "1 (L001) Week 1".
 * The .docx is built in memory so the test needs no binary fixture.
 */
import JSZip from "jszip";
import { describe, expect, it } from "vitest";

import { fiveEFromRawCells, textHasFiveE } from "./fiveE";
import { parseSowDocx } from "./parse";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** One cell; each line becomes its own paragraph, as in a real Word cell. */
const cell = (text: string) =>
  `<w:tc><w:p>${""}</w:p>${text
    .split("\n")
    .map((l) => `<w:p><w:r><w:t xml:space="preserve">${esc(l)}</w:t></w:r></w:p>`)
    .join("")}</w:tc>`;
const row = (cells: string[]) => `<w:tr>${cells.map(cell).join("")}</w:tr>`;

async function buildDocx(tables: string[][][]): Promise<Buffer> {
  const body = tables
    .map((rows) => `<w:tbl>${rows.map(row).join("")}</w:tbl><w:p/>`)
    .join("");
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
  );
  return Buffer.from(await zip.generateAsync({ type: "uint8array" }));
}

const HEADERS = [
  "Lesson",
  "Specific Competence",
  "Main Activity",
  "Lesson Objective (By the end of the lesson, the learner should be able to:)",
  "Knows and Shows (what learners will know / what they will show)",
  "Assessment / Evidence (How will you know they understood?)",
  "Learning Activities (5-E: Engage → Explore → Explain → Elaborate → Evaluate)",
  "Misconceptions",
  "Differentiation / Support",
  "Resources",
  "Reflection",
];
const ACTIVITIES =
  "Guiding question:\nWhy is entrepreneurship important?\nEngage (5 min):\nHook: A sunflower oil mill opens. Sentence frame (choral): \"Entrepreneurship helps ___ by ___.\"\nExplore (10 min):\nTask: Group discussion.\nExplain (10 min):\nKLP 1 — Individual.\nElaborate (10 min):\nRound 1 — Pairs: chart.\nEvaluate (5 min):\nExit ticket Q1–Q5.";
const lesson = (n: string, week: number, title: string) => [
  `${n} (L00${n}) Week ${week}`,
  "1.1 (b) Demonstrate mastery of business knowledge",
  title,
  "DOK 1: List the importance of entrepreneurship.",
  "Knows:\n• SWK that entrepreneurship creates employment.\nShows:\n• Shows a three-level chart.",
  "Ultimate Assessment Question:\nExplain three ways.\nExit Ticket:\nQ1: List three importance.",
  ACTIVITIES,
  "• \"Only helps the rich owner.\" — It creates jobs.",
  "For support on content: Ripple template.",
  "TIE Student's Book Chapter 2",
  "Did learners move from individual to national?",
];
const TITLE = (w: number, name: string) => [
  `SILVERLEAF ACADEMY — FORM 1 BUSINESS STUDIES TERM II 2027 | WEEK ${w}: ${name} (Lessons 1–2) | 12–16 Jul 2027`,
];

describe("Word (.docx) secondary scheme", () => {
  it("parses a Form 1 5E scheme: scheme meta, every column, and the 5E script", async () => {
    const buf = await buildDocx([
      [TITLE(1, "IMPORTANCE OF ENTREPRENEURSHIP"), HEADERS, lesson("1", 1, "Importance of entrepreneurship")],
      [TITLE(2, "FIELD TRIP"), HEADERS, lesson("2", 2, "Field trip preparation")],
    ]);
    const parsed = await parseSowDocx(buf);

    expect(parsed.scheme.grade).toBe("Form 1");
    expect(parsed.scheme.subject).toBe("Business Studies");
    expect(parsed.rows).toHaveLength(2);

    const r = parsed.rows[0]!;
    expect(r.week).toBe(1);
    expect(r.mainActivity).toBe("Importance of entrepreneurship");
    expect(r.specificCompetence).toContain("1.1 (b)");
    expect(r.lessonObjective).toContain("DOK 1");
    expect(r.knowledgeAndSkills).toContain("SWK that entrepreneurship");
    expect(r.assessmentEvidence).toContain("Ultimate Assessment Question");
    expect(r.misconceptions).toContain("rich owner");
    expect(r.differentiationSupport).toContain("Ripple template");
    // The whole 5E script lands in Learning Activities, with its minutes.
    expect(r.learningActivities).toContain("Engage (5 min)");
    expect(r.learningActivities).toContain("Evaluate (5 min)");
    expect(textHasFiveE(r.learningActivities)).toBe(true);
    // …and is not mistaken for separate per-phase columns.
    expect(fiveEFromRawCells(r.rawCells)).toEqual({});
  });
});
