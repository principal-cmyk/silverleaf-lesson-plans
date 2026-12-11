/**
 * Structured lesson-plan schema (AI Studio v2).
 *
 * A faithful TypeScript/Zod port of the Antoine pipeline's `LESSON_PLAN_SCHEMA`
 * (silverleaf-lesson-plans-antoine/Lesson_Plan_Silverleaf/pipeline/schema.py —
 * an external provenance repo, not part of this codebase).
 * This is the canonical contract: the model produces it (via `streamObject`),
 * `validate.ts` enforces the semantic guards on it, the branded renderer
 * consumes it, and it is persisted to `lesson_plans.content_json`.
 *
 * Section order encodes the backwards-design chain:
 *   success_criteria (teacher "Students can" voice) → knows → shows →
 *   misconceptions → materials_and_prep → teaching_sequence → differentiation →
 *   conclusion_and_exit_ticket → assessment_method → watch_for_notes →
 *   teacher_reflection.
 *
 * The surface→deep climb is structural: hook & i_do are fixed to "Surface",
 * we_do & you_do to "Deep" (single-value enums the model cannot mislabel).
 *
 * WARNING: the plan page renders the branded document only when a stored
 * `content_json` row safeParses against THIS schema — tightening it (new
 * required fields, stricter constraints) silently demotes every previously
 * saved plan to the plain markdown fallback (`markdownToReact`).
 *
 * Pure module (no `server-only`) so it can be imported by routes, server
 * actions, the renderer, and referenced from the client for typing.
 */
import { z } from "zod";

import { isFormGrade, parseGradeNum } from "@/lib/naming/grade";

/** A teaching stage with a fixed depth so the climb cannot be mislabelled. */
function stage<D extends "Surface" | "Deep">(depth: D) {
  return z.object({
    depth: z.literal(depth),
    /** What the teacher does/says at this stage. */
    text: z.string().min(1),
    /** Optional sentence frame learners use, e.g. "There are ___ because ___". */
    sentence_frame: z.string(),
    /** The distributed check-for-understanding question for THIS stage. */
    checkpoint: z.string().min(1),
  });
}

/**
 * A real, verified web resource for the lesson. NEVER produced by the lesson
 * model (it cannot browse and would invent URLs): `savePlanStructured` fills
 * it from `findResourceLinks`, which only keeps links that loaded. Optional so
 * every previously saved plan still parses.
 */
export const resourceLinkSchema = z.object({
  title: z.string(),
  url: z.string().url().startsWith("https://"),
  kind: z.enum(["video", "image", "page"]),
  /** Host the link points at, e.g. "youtube.com". */
  source: z.string(),
});
export type ResourceLink = z.infer<typeof resourceLinkSchema>;

/** Everything in a plan except how the lesson is taught (shared by both formats). */
const planEnvelope = {
  /** Thin identifier — just enough to know which lesson this is. */
  identifier: z.object({
    title: z.string(),
    grade: z.string(),
    subject: z.string(),
    term: z.string(),
    week: z.string(),
    lesson_number: z.string(),
    main_competence: z.string(),
    specific_competence: z.string(),
  }),
  /**
   * Destination first — TEACHER "Students can…" voice (never child "I can").
   * Distinct from knows/shows (no lane collapse).
   */
  success_criteria: z.array(z.string()).min(1),
  /** Ideas in the head: facts, concepts. */
  knows: z.array(z.string()).min(1),
  /** What the learner can do, observably: actions. */
  shows: z.array(z.string()).min(1),
  /** Condensed, derived from knows/shows: a short lead + a description. */
  misconceptions: z
    .array(
      z.object({
        misconception: z.string(),
        description: z.string(),
      }),
    )
    .min(1),
  materials_and_prep: z.array(z.string()).min(1),
};

const planTail = {
  /** Suggestions, not requirements; no "core"; digital is one conditional idea. */
  differentiation: z.object({
    remedial: z.string(),
    support: z.string(),
    challenge: z.string(),
    /** Exactly one suggested digital idea, labelled "(if available)". */
    digital_resources: z.array(z.string()).min(1),
  }),
  conclusion_and_exit_ticket: z.object({
    understanding: z.string(),
    /** Any short closing activity (question, riddle, game, show-me). */
    exit_ticket: z.string(),
  }),
  /** The METHOD only (observe / oral / distributed checkpoints). */
  assessment_method: z.string(),
  watch_for_notes: z.array(z.string()),
  /** Three reflection questions on the teacher's OWN teaching (enforced in validate). */
  teacher_reflection: z.array(z.string()),
  meta: z.object({
    source_lesson_idx: z.number().int(),
    grade: z.string(),
    subject: z.string(),
    gaps_flagged: z.array(z.string()),
  }),
  /** Verified web links added after generation (see `resourceLinkSchema`). */
  resource_links: z.array(resourceLinkSchema).optional(),
};

/** Primary (KG–Grade 6) plan: Hook → I Do → We Do → You Do. */
const primaryPlanSchema = z.object({
  ...planEnvelope,
  /** Backwards-designed climb: surface (hook, i_do) → deep (we_do, you_do). */
  teaching_sequence: z.object({
    introduction_hook: stage("Surface"),
    i_do: stage("Surface"),
    we_do: stage("Deep"),
    you_do: stage("Deep"),
  }),
  ...planTail,
});

/**
 * One phase of the 5E model (secondary Form 1–4). Unlike a primary stage it
 * records BOTH sides of the classroom — what the teacher does (`text`) and what
 * the learners do (`student_activity`) — and its length in minutes.
 */
function fiveEStage() {
  return z.object({
    /** Minutes this phase takes within the lesson period. */
    minutes: z.number().int().min(1),
    /** What the TEACHER does/says in this phase (one "- " line per step). */
    text: z.string().min(1),
    /** What the LEARNERS do in this phase (one "- " line per step). */
    student_activity: z.string().min(1),
    /** Optional sentence frame learners use. */
    sentence_frame: z.string(),
    /** The check-for-understanding question for THIS phase. */
    checkpoint: z.string().min(1),
  });
}

/** Secondary (Form 1–4) plan: the 5E model, Engage → Explore → Explain → Elaborate → Evaluate. */
const fiveEPlanSchema = z.object({
  ...planEnvelope,
  teaching_sequence: z.object({
    engage: fiveEStage(),
    explore: fiveEStage(),
    explain: fiveEStage(),
    elaborate: fiveEStage(),
    evaluate: fiveEStage(),
  }),
  ...planTail,
});

/**
 * A stored plan: primary or 5E. They are told apart by the keys of
 * `teaching_sequence`, so every plan saved before the 5E format existed still
 * parses (as primary) without a migration.
 */
export const structuredLessonPlanSchema = z.union([primaryPlanSchema, fiveEPlanSchema]);

/** What the lesson model is asked for: everything except the links it cannot verify. */
export const generatedPrimaryPlanSchema = primaryPlanSchema.omit({ resource_links: true });
export const generatedFiveEPlanSchema = fiveEPlanSchema.omit({ resource_links: true });
/** Back-compat name: the primary generation schema. */
export const generatedLessonPlanSchema = generatedPrimaryPlanSchema;

/**
 * The generation schema for a grade token: secondary Forms (F1–F4) are
 * generated in the 5E format, everything else in the primary format.
 */
export function generationSchemaFor(grade: string) {
  return isFiveEGrade(grade) ? generatedFiveEPlanSchema : generatedPrimaryPlanSchema;
}

/** Is this grade token / label a secondary Form ("F1", "Form 2")? These use the 5E format. */
export function isFiveEGrade(grade: string | number | null | undefined): boolean {
  return isFormGrade(parseGradeNum(grade));
}

/** A plan in either format — what `structuredLessonPlanSchema` parses. */
export type LessonPlan = z.infer<typeof structuredLessonPlanSchema>;
export type PrimaryLessonPlan = z.infer<typeof primaryPlanSchema>;
export type FiveELessonPlan = z.infer<typeof fiveEPlanSchema>;
/**
 * The primary-format plan (Hook / I Do / We Do / You Do). Kept under its
 * original name so primary-only code is unchanged; code that handles both
 * formats takes {@link LessonPlan}.
 */
export type StructuredLessonPlan = PrimaryLessonPlan;

/** Narrow a plan to the 5E format. */
export function isFiveEPlan(plan: LessonPlan): plan is FiveELessonPlan {
  return "engage" in plan.teaching_sequence;
}

/**
 * A single primary teaching stage (introduction_hook | i_do | we_do | you_do) —
 * the union of the Surface and Deep variants, so `depth` is `"Surface" | "Deep"`.
 */
export type TeachingStage =
  PrimaryLessonPlan["teaching_sequence"][keyof PrimaryLessonPlan["teaching_sequence"]];

/** One phase of a 5E plan. */
export type FiveEStage = FiveELessonPlan["teaching_sequence"]["engage"];

/** Ordered teaching-stage keys + display labels (used by validate + renderer). */
export const TEACHING_STAGES = [
  { key: "introduction_hook", label: "Introduction / Hook" },
  { key: "i_do", label: "I Do" },
  { key: "we_do", label: "We Do" },
  { key: "you_do", label: "You Do" },
] as const;

/** The 5E phases in order, with display labels. */
export const FIVE_E_STAGES = [
  { key: "engage", label: "Engage" },
  { key: "explore", label: "Explore" },
  { key: "explain", label: "Explain" },
  { key: "elaborate", label: "Elaborate" },
  { key: "evaluate", label: "Evaluate" },
] as const;

/**
 * A plan's teaching stages in one shape, whatever its format — so renderers,
 * validators and the slide fallback iterate once instead of branching.
 * `studentActivity` and `minutes` exist only for 5E; `depth` only for primary.
 */
export interface StageView {
  key: string;
  label: string;
  depth: "Surface" | "Deep" | null;
  text: string;
  studentActivity: string | null;
  minutes: number | null;
  sentenceFrame: string;
  checkpoint: string;
}

export function planStages(plan: LessonPlan): StageView[] {
  if (isFiveEPlan(plan)) {
    const ts = plan.teaching_sequence;
    return FIVE_E_STAGES.map(({ key, label }) => ({
      key,
      label,
      depth: null,
      text: ts[key].text,
      studentActivity: ts[key].student_activity,
      minutes: ts[key].minutes,
      sentenceFrame: ts[key].sentence_frame,
      checkpoint: ts[key].checkpoint,
    }));
  }
  const ts = plan.teaching_sequence;
  return TEACHING_STAGES.map(({ key, label }) => ({
    key,
    label,
    depth: ts[key].depth,
    text: ts[key].text,
    studentActivity: null,
    minutes: null,
    sentenceFrame: ts[key].sentence_frame,
    checkpoint: ts[key].checkpoint,
  }));
}
