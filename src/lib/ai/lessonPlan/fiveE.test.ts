/**
 * The secondary (Form 1–4) 5E format, end to end through the pure layers:
 * schema, validation, markdown, the government form, the slide fallback, the
 * prompt, and reading 5E columns out of a scheme row.
 */
import { describe, expect, it } from "vitest";

import { FIVE_E_PLAN } from "../../../../test/fixtures/fiveEPlan";
import { VALID_PLAN } from "../../../../test/fixtures/structuredPlan";
import { toComplianceForm } from "@/lib/compliance/mapPlan";
import { fallbackDeck } from "@/lib/slides/fallbackDeck";
import { fiveEFromRawCells, fiveEPhaseForHeader, textHasFiveE } from "@/lib/sow/fiveE";
import { parseSowCsv } from "@/lib/sow/parse";

import { buildSchemeLesson } from "./assembleGeneration";
import { buildPrompt } from "./buildPrompt";
import { renderLessonMarkdown } from "./renderMarkdown";
import {
  generationSchemaFor,
  isFiveEGrade,
  isFiveEPlan,
  planStages,
  structuredLessonPlanSchema,
} from "./structuredSchema";
import { validateLessonPlan } from "./validate";

describe("5E schema", () => {
  it("parses a 5E plan and still parses a primary plan", () => {
    expect(structuredLessonPlanSchema.safeParse(FIVE_E_PLAN).success).toBe(true);
    expect(structuredLessonPlanSchema.safeParse(VALID_PLAN).success).toBe(true);
  });

  it("rejects a 5E plan missing a phase or its learner activity", () => {
    const noPhase = structuredClone(FIVE_E_PLAN) as unknown as { teaching_sequence: Record<string, unknown> };
    delete noPhase.teaching_sequence.elaborate;
    expect(structuredLessonPlanSchema.safeParse(noPhase).success).toBe(false);

    const noLearners = structuredClone(FIVE_E_PLAN);
    noLearners.teaching_sequence.explore.student_activity = "";
    expect(structuredLessonPlanSchema.safeParse(noLearners).success).toBe(false);
  });

  it("picks the generation schema by grade: Forms are 5E, the rest primary", () => {
    for (const g of ["F1", "F4", "Form 2", "G8", "kidato cha 3"]) expect(isFiveEGrade(g)).toBe(true);
    for (const g of ["G1", "G7", "KG1", "Grade 6", ""]) expect(isFiveEGrade(g)).toBe(false);
    expect(generationSchemaFor("F2").safeParse(FIVE_E_PLAN).success).toBe(true);
    expect(generationSchemaFor("G2").safeParse(FIVE_E_PLAN).success).toBe(false);
    expect(generationSchemaFor("G2").safeParse(VALID_PLAN).success).toBe(true);
  });

  it("lists the five phases in order for a 5E plan", () => {
    expect(isFiveEPlan(FIVE_E_PLAN)).toBe(true);
    expect(isFiveEPlan(VALID_PLAN)).toBe(false);
    expect(planStages(FIVE_E_PLAN).map((s) => s.key)).toEqual([
      "engage",
      "explore",
      "explain",
      "elaborate",
      "evaluate",
    ]);
  });
});

describe("5E validation", () => {
  it("passes a good plan and flags an empty checkpoint", () => {
    expect(validateLessonPlan(FIVE_E_PLAN)).toEqual([]);
    const bad = structuredClone(FIVE_E_PLAN);
    bad.teaching_sequence.explain.checkpoint = " ";
    expect(validateLessonPlan(bad).some((i) => i.includes("explain"))).toBe(true);
  });
});

describe("5E rendering", () => {
  it("markdown shows each phase with minutes, teacher and learner lines", () => {
    const md = renderLessonMarkdown(FIVE_E_PLAN);
    for (const label of ["Engage (5 min)", "Explore (10 min)", "Explain", "Elaborate", "Evaluate (5 min)"]) {
      expect(md).toContain(`### ${label}`);
    }
    expect(md).toContain("**Learners:**");
    expect(md).not.toContain("I Do");
  });

  it("government form files the phases under its four official steps", () => {
    const form = toComplianceForm(FIVE_E_PLAN, 40);
    expect(form.className).toBe("Form 1");
    expect(form.steps.map((s) => s.step)).toEqual([
      "UTANGULIZI / INTRODUCTION",
      "KUENDELEZA UJENZI WA UMAHIRI / COMPETENCE DEVELOPMENT",
      "KUBUNI / DESIGN",
      "TATHMINI / ASSESSMENT",
    ]);
    expect(form.steps.map((s) => s.time)).toEqual(["5 minutes", "20 minutes", "10 minutes", "5 minutes"]);
    expect(form.steps[1]!.teaching.join(" ")).toMatch(/Explore — [\s\S]*Explain — /);
    // The learners' column carries the plan's real learner activity.
    expect(form.steps[1]!.learning.join(" ")).toContain("Count breaths per minute");
  });

  it("slide fallback builds a deck headed with the 5E phase names", () => {
    const deck = fallbackDeck(FIVE_E_PLAN, 40);
    expect([deck.hook.heading, deck.i_do.heading, deck.we_do.heading, deck.you_do.heading, deck.exit_ticket.heading]).toEqual(
      ["Engage", "Explore", "Explain", "Elaborate", "Evaluate"],
    );
  });
});

describe("5E prompt", () => {
  const base = { parts: {}, schemeHeader: "", schemeLesson: "", subject: "Biology", sourceIdx: 0 };

  it("uses the 5E model for a Form and the primary one otherwise", () => {
    const form = buildPrompt({ ...base, grade: "F1", schemeMeta: { lessonDurationMins: 40 } }).prompt;
    expect(form).toContain("THE 5E MODEL");
    expect(form).toContain("Form 1 Biology");
    expect(form).toContain("sum to 40");
    expect(form).toContain("SILVERLEAF SECONDARY CONTEXT");
    expect(form).toContain("5 / 10 / 10 / 10 / 5");
    expect(form).not.toContain("size the teaching sequence (hook, I do, we do, you do)");

    const primary = buildPrompt({ ...base, grade: "G2", schemeMeta: { lessonDurationMins: 40 } }).prompt;
    expect(primary).not.toContain("THE 5E MODEL");
    expect(primary).not.toContain("SILVERLEAF SECONDARY CONTEXT");
    expect(primary).toContain("hook, I do, we do, you do");
  });

  it("adds the 5E source-fidelity note only when the scheme carries 5E detail", () => {
    const withDetail = buildPrompt({ ...base, grade: "F2", schemeLesson: "**Learning activities:** Engage (5 min): Show a seed.\nExplore (10 min): Plant it." }).prompt;
    expect(withDetail).toContain("SOURCE FIDELITY (5E)");
    expect(buildPrompt({ ...base, grade: "F2" }).prompt).not.toContain("SOURCE FIDELITY (5E)");
  });
});

describe("5E scheme columns", () => {
  it("recognises phase headers and rebuilds the scheme's 5E detail from raw cells", () => {
    expect(fiveEPhaseForHeader("Engage")).toBe("engage");
    expect(fiveEPhaseForHeader("5E – Elaborate (10 min)")).toBe("elaborate");
    expect(fiveEPhaseForHeader("Lesson Objective")).toBeNull();
    expect(
      fiveEFromRawCells({ "Lesson Objective": "x", Engage: "Show a seed", Explore: " Plant it ", Evaluate: "" }),
    ).toEqual({ engage: "Show a seed", explore: "Plant it" });
  });

  it("puts the 5E detail, in 5E order, into the scheme-lesson blob", () => {
    const blob = buildSchemeLesson({
      lessonObjective: "Describe germination",
      fiveE: { evaluate: "Exit ticket", engage: "Show a seed" },
    });
    expect(blob).toContain("**5E — Engage:** Show a seed");
    expect(blob.indexOf("5E — Engage")).toBeLessThan(blob.indexOf("5E — Evaluate"));
  });

  it("keeps the combined 5E activities column as Learning Activities", () => {
    const hdr = "Learning Activities (5-E: Engage → Explore → Explain → Elaborate → Evaluate)";
    expect(fiveEPhaseForHeader(hdr)).toBeNull();
    const csv = [`Week,Lesson,Specific Competence,Lesson Objective,Knows and Shows,"${hdr}"`, '1,1,1.1 (b),DOK 1: recall,Knows: x,"Engage (5 min): hook"'].join("\n");
    const row = parseSowCsv(csv).rows[0]!;
    expect(row.learningActivities).toBe("Engage (5 min): hook");
    expect(row.knowledgeAndSkills).toBe("Knows: x");
    expect(textHasFiveE("Engage (5 min): a\nExplore (10 min): b")).toBe(true);
    expect(textHasFiveE("I Do / We Do")).toBe(false);
  });

  it("keeps 5E columns out of the standard SOW fields when parsing", () => {
    const csv = [
      "Week,Lesson,Specific Competence,Lesson Objective,Engage,Explore,Learning Activities",
      '1,1,3.1 Plants,Describe seeds,Show a seed,Dissect a bean,I Do / We Do',
    ].join("\n");
    const row = parseSowCsv(csv).rows[0]!;
    expect(row.learningActivities).toBe("I Do / We Do");
    expect(row.rawCells["Engage"]).toBe("Show a seed");
    expect(fiveEFromRawCells(row.rawCells).explore).toBe("Dissect a bean");
  });
});
