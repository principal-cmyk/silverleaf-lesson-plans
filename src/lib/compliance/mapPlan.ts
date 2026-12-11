/**
 * Project a LessonPlan into the official Tanzanian (NECTA/TIE-CBC)
 * bilingual lesson-plan form.
 *
 * A DETERMINISTIC re-projection of data the generator already produced: no model
 * calls, so the government form can never disagree with the branded document
 * rendered from the same `content_json`.
 *
 * Ported from the school handover's `compliance.py` (`fill_compliance` + its
 * `_*_rows` builders; see Compliance_Handover/README.md). The handover targets
 * the pipeline's v8 JSON, which THIS app's schema has drifted from, so the
 * builders are adapted rather than copied — the mapping below is the authority:
 *
 *   v8                                    → ours
 *   learning_outcomes                     → success_criteria
 *   identifier.duration                   → lesson_plans.duration_minutes (a param)
 *   i_do.key_learning_points[]            → i_do.text          (stages are flat)
 *   we_do.rounds[]                        → we_do.text
 *   you_do.questions[] / side_group_pull  → you_do.text
 *   exit_ticket[{dok,question,answer}]    → exit_ticket (one prose string)
 *
 * The flat strings still carry their steps and questions ("KLP 1: …",
 * "Q1: … (Marking guide: …)"); `planText` recovers them so each step is its
 * own line in the cell and the exit ticket's answers follow as a marking key.
 *   per-stage `time`                      → (nothing — we hold no timing)
 *
 * The synthesised LEARNING ACTIVITIES prose deliberately keeps the handover's
 * wording: those are the forms the school has already accepted.
 *
 * Pure module (no React, no I/O) so the switcher can build the form client-side
 * and `mapPlan.test.ts` can assert on it directly.
 */
import {
  isFiveEPlan,
  type FiveELessonPlan,
  type FiveEStage,
  type LessonPlan,
  type PrimaryLessonPlan,
} from "@/lib/ai/lessonPlan/structuredSchema";
import { exitTicketLines, stepLines } from "@/lib/lesson/planText";
import { gradeLabel, parseGradeNum } from "@/lib/naming/grade";

import type { ComplianceForm, ComplianceStepRow } from "./form";

/** Hard-set on the form, exactly as the handover's SCHOOL_NAME constant. */
const SCHOOL_NAME = "Silverleaf Academy";

/**
 * Period length assumed when a plan carries none. Mirrors the same fallback in
 * `savePlanStructured`, which prefers the scheme's own stated period length.
 */
const DEFAULT_DURATION_MINUTES = 40;

/** Drop empties, then join — the handover's `_join`. */
function join(items: string[], sep = "; "): string {
  return items.filter((item) => item.trim().length > 0).join(sep);
}

/**
 * The class name the form prints: "Grade 2", or "KG1" for kindergarten.
 *
 * `identifier.grade` is inconsistent across the corpus — the seeded plans store
 * "G2" while the fixture stores "1" — and the form must print "Grade 2", never
 * "Grade G2". Kindergarten must print "KG1", never "Grade KG1" or "Grade 1".
 * Text that names no grade is printed as written.
 */
function gradeClassName(grade: string): string {
  const n = parseGradeNum(grade);
  return n != null ? gradeLabel(n) : `Grade ${grade.trim().replace(/^G/i, "")}`;
}

/**
 * How learners spend the step. Our stages record what the TEACHER does (`text`)
 * but not the learners' side, which the form asks for as its own column, so it
 * is synthesised from the stage's sentence frame — the one learner-voiced field
 * a stage carries.
 */
function learnersUse(base: string, sentenceFrame: string): string {
  const frame = sentenceFrame.trim();
  return frame ? `${base}, using the frame: “${frame}”.` : `${base}.`;
}

/**
 * Fill the official form from one plan.
 *
 * `durationMinutes` comes from the `lesson_plans` row rather than the plan JSON
 * (the schema holds no duration); pass `null` for a plan with none.
 */
/** A stage's steps, one per line, the first headed "I Do — …". */
function headed(name: string, text: string): string[] {
  const [first = "", ...rest] = stepLines(text);
  return [`${name} — ${first}`, ...rest];
}

/** The closing TATHMINI row, shared by both formats. */
function assessmentStep(plan: LessonPlan, time: string): ComplianceStepRow {
  return {
    step: "TATHMINI / ASSESSMENT",
    time,
    teaching: [`Administers the exit ticket; records evidence (${plan.assessment_method})`],
    learning: exitTicketLines(plan.conclusion_and_exit_ticket.exit_ticket),
    testing: [plan.conclusion_and_exit_ticket.understanding],
  };
}

/** "10 minutes" for a 5E step, or "" when no time is known. */
function minutesLabel(n: number): string {
  return n > 0 ? `${n} minutes` : "";
}

/**
 * A 5E plan filled into the form's four official steps. The form is the
 * government's and has no 5E rows, so the phases are filed where they belong:
 * Engage → Introduction, Explore + Explain → Competence development,
 * Elaborate → Design, Evaluate → Assessment. Each phase is headed with its own
 * name, and (unlike a primary plan) the learners' column holds what the plan
 * actually says learners do.
 */
function fiveESteps(plan: FiveELessonPlan): ComplianceStepRow[] {
  const { engage, explore, explain, elaborate, evaluate } = plan.teaching_sequence;
  const learnerLines = (name: string, st: FiveEStage) => headed(name, st.student_activity);
  return [
    {
      step: "UTANGULIZI / INTRODUCTION",
      time: minutesLabel(engage.minutes),
      teaching: headed("Engage", engage.text),
      learning: learnerLines("Engage", engage),
      testing: [engage.checkpoint],
    },
    {
      step: "KUENDELEZA UJENZI WA UMAHIRI / COMPETENCE DEVELOPMENT",
      time: minutesLabel(explore.minutes + explain.minutes),
      teaching: [...headed("Explore", explore.text), ...headed("Explain", explain.text)],
      learning: [...learnerLines("Explore", explore), ...learnerLines("Explain", explain)],
      testing: [join([explore.checkpoint, explain.checkpoint], "  |  ")],
    },
    {
      step: "KUBUNI / DESIGN",
      time: minutesLabel(elaborate.minutes),
      teaching: headed("Elaborate", elaborate.text),
      learning: learnerLines("Elaborate", elaborate),
      testing: [elaborate.checkpoint],
    },
    {
      ...assessmentStep(plan, minutesLabel(evaluate.minutes)),
      teaching: [
        ...headed("Evaluate", evaluate.text),
        `Records evidence (${plan.assessment_method})`,
      ],
      learning: [
        ...headed("Evaluate", evaluate.student_activity),
        ...exitTicketLines(plan.conclusion_and_exit_ticket.exit_ticket),
      ],
      testing: [evaluate.checkpoint, plan.conclusion_and_exit_ticket.understanding],
    },
  ];
}

/** A primary plan (Hook / I Do / We Do / You Do) filled into the form. */
function primarySteps(plan: PrimaryLessonPlan): ComplianceStepRow[] {
  const ts = plan.teaching_sequence;
  return [
    {
      step: "UTANGULIZI / INTRODUCTION",
      time: "",
      teaching: stepLines(ts.introduction_hook.text),
      learning: [
        learnersUse(
          "Learners observe and answer the guiding question orally",
          ts.introduction_hook.sentence_frame,
        ),
      ],
      testing: [ts.introduction_hook.checkpoint],
    },
    {
      step: "KUENDELEZA UJENZI WA UMAHIRI / COMPETENCE DEVELOPMENT",
      time: "",
      teaching: [...headed("I Do", ts.i_do.text), ...headed("We Do", ts.we_do.text)],
      learning: [
        learnersUse(
          "Learners follow the teacher's modelling, then practise together",
          ts.we_do.sentence_frame,
        ),
      ],
      testing: [join([ts.i_do.checkpoint, ts.we_do.checkpoint], "  |  ")],
    },
    {
      step: "KUBUNI / DESIGN",
      time: "",
      teaching: stepLines(ts.you_do.text),
      learning: [
        learnersUse("Learners work on the task independently", ts.you_do.sentence_frame),
      ],
      testing: [ts.you_do.checkpoint],
    },
    assessmentStep(plan, ""),
  ];
}

export function toComplianceForm(
  plan: LessonPlan,
  durationMinutes: number | null,
): ComplianceForm {
  const id = plan.identifier;
  const className = gradeClassName(id.grade);
  const minutes = durationMinutes ?? DEFAULT_DURATION_MINUTES;

  const steps = isFiveEPlan(plan) ? fiveESteps(plan) : primarySteps(plan);

  return {
    schoolName: SCHOOL_NAME,
    mainCompetence: id.main_competence,
    subject: id.subject,
    className,
    time: `${minutes} minutes`,
    specificCompetence: id.specific_competence,
    mainActivity: id.title,
    specificActivity: join(plan.success_criteria),
    teachingAids: join(plan.materials_and_prep),
    reference: `Tanzania Institute of Education (TIE) — ${className} ${id.subject} Scheme of Work`,
    steps,
  };
}
