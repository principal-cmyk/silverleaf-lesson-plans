/**
 * A minimal valid 5E (secondary, Form 1–4) plan — the secondary counterpart of
 * `structuredPlan.ts`. Form 1 Biology, 40-minute period (5+10+10+10+5).
 * Treat as immutable: spread or `structuredClone` before mutating.
 */
import type { FiveELessonPlan } from "@/lib/ai/lessonPlan/structuredSchema";

export const FIVE_E_PLAN: FiveELessonPlan = {
  identifier: {
    title: "Why we breathe faster after exercise",
    grade: "F1",
    subject: "Biology",
    term: "1A",
    week: "Week 3",
    lesson_number: "2",
    main_competence: "3. Life processes",
    specific_competence: "3.2 Explain the process of respiration",
  },
  success_criteria: [
    "Students can describe how breathing rate changes during exercise.",
    "Students can explain why muscles need more oxygen during exercise.",
  ],
  knows: [
    "Muscles use more oxygen during exercise.",
    "Carbon dioxide is a waste product of respiration.",
  ],
  shows: [
    "Measure and record breathing rate at rest and after exercise.",
    "Explain the change in breathing rate in a sentence.",
  ],
  misconceptions: [
    {
      misconception: "We breathe faster to get warm.",
      description: "Breathing rate rises because of oxygen demand, not temperature.",
    },
  ],
  materials_and_prep: ["Watch or phone stopwatch for each group", "Task cards", "Chalk and board"],
  teaching_sequence: {
    engage: {
      minutes: 5,
      text: "- Ask learners to run on the spot for 20 seconds.\n- Ask what happens to their breathing.",
      student_activity: "- Run on the spot.\n- Share one idea with a neighbour.",
      sentence_frame: "After running, my breathing ___ because ___.",
      checkpoint: "What did you notice about your breathing after running?",
    },
    explore: {
      minutes: 10,
      text: "- Put learners in groups of four.\n- Circulate and ask probing questions.",
      student_activity: "- Count breaths per minute at rest and after exercise.\n- Record results in a table.",
      sentence_frame: "Our results show that ___.",
      checkpoint: "By how much did your breathing rate change?",
    },
    explain: {
      minutes: 10,
      text: "- Take group reports.\n- Introduce aerobic respiration and oxygen demand.",
      student_activity: "- Report findings.\n- Copy the key terms.",
      sentence_frame: "We breathe faster because muscles need more ___.",
      checkpoint: "Which gas do muscles need more of during exercise?",
    },
    elaborate: {
      minutes: 10,
      text: "- Pose the high-altitude problem.\n- Ask learners to justify their answer.",
      student_activity: "- Work in pairs to write an explanation.\n- Swap and challenge another pair.",
      sentence_frame: "",
      checkpoint: "How would breathing change at high altitude, and why?",
    },
    evaluate: {
      minutes: 5,
      text: "- Hand out the exit ticket.\n- Sort responses.",
      student_activity: "- Answer the exit ticket.\n- Self-check against the success criteria.",
      sentence_frame: "",
      checkpoint: "Explain in two sentences why breathing rate rises during exercise.",
    },
  },
  differentiation: {
    remedial: "Use a labelled diagram of the lungs and muscles.",
    support: "Give a partly completed results table.",
    challenge: "Predict the effect of 5 minutes of exercise and justify it.",
    digital_resources: ["A short respiration animation (if available)"],
  },
  conclusion_and_exit_ticket: {
    understanding: "Muscles need more oxygen during exercise, so we breathe faster.",
    exit_ticket:
      "Q1: Why does breathing rate rise during exercise?\nMarking guide:\nQ1: Muscles need more oxygen, so breathing rate rises to supply it.",
  },
  assessment_method: "Observe group work and mark the exit ticket.",
  watch_for_notes: ["Learners often say breathing speeds up to cool the body."],
  teacher_reflection: [
    "Did learners explore before I explained?",
    "Which phase ran longest?",
    "What would I change next time?",
  ],
  meta: { source_lesson_idx: 0, grade: "F1", subject: "Biology", gaps_flagged: [] },
};
