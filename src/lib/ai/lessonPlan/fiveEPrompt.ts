/**
 * Prompt content for the secondary (Form 1–4) 5E lesson-plan format.
 *
 * Primary plans climb Hook → I Do → We Do → You Do. Secondary plans follow the
 * 5E instructional model (BSCS, Bybee 1987): Engage → Explore → Explain →
 * Elaborate → Evaluate. This is code, not an editable prompt part, for the same
 * reason as `LAYOUT_SECTION`: the 5E schema, the renderers and the government
 * form all depend on it, so an admin edit of the primary prompt parts must not
 * be able to change it.
 *
 * Pure module (no `server-only`, no DB, no network).
 */

/** Phase → typical share of the lesson period. Used to size the plan, not enforced. */
export const FIVE_E_SHARES = { engage: 10, explore: 25, explain: 25, elaborate: 25, evaluate: 15 } as const;

export const FIVE_E_RULES = `=== SECONDARY LESSON FORMAT: THE 5E MODEL (this section WINS over any conflicting rule above) ===
This is a Form 1–4 (secondary) lesson. It is NOT taught as Hook / I Do / We Do /
You Do. Ignore every rule above about introduction_hook, i_do, we_do, you_do,
"depth", Surface/Deep and the surface->deep climb. \`teaching_sequence\` has exactly
five phases, in this order, with exactly these keys: engage, explore, explain,
elaborate, evaluate. Every other section rule above (success_criteria, knows,
shows, misconceptions, materials_and_prep, differentiation, conclusion_and_exit_ticket,
assessment_method, watch_for_notes, teacher_reflection, meta) still applies unchanged.

The 5E model is LEARNER-CENTRED and inquiry-based: learners meet and work with the
idea BEFORE it is named, then the teacher names it, then learners use it somewhere
new. Plan each phase like this:

1. ENGAGE (about 10% of the period) — capture interest and surface prior knowledge.
   A short real-life scenario, a surprising object/picture/demonstration, a
   problem or a provocative question, ideally from the learners' own Tanzanian
   context. Elicit what learners already think (this is where misconceptions show
   up). Pose the lesson's driving question. The teacher does NOT explain, define or
   give the answer here; naming the concept this early breaks the model.
2. EXPLORE (about 25%) — learners investigate FIRST, in pairs or small groups,
   with a concrete task: an experiment, measurement, data set, set of examples,
   text, model or structured problem. The teacher is a facilitator: circulates,
   asks probing questions, gives NO direct instruction and no formal definitions.
   Learners record observations, data or first ideas. Use low-cost materials
   a Tanzanian classroom actually has, or paper/board-based tasks.
3. EXPLAIN (about 25%) — learners first put into their own words what they found
   (group report-back). Then the teacher introduces the formal concept, definitions,
   key vocabulary (terms, formulae, rules) and worked examples, building directly on
   what learners found in Explore, and corrects misconceptions that surfaced. This
   is the only phase with direct teacher explanation.
4. ELABORATE (about 25%) — learners apply and extend the concept in a NEW context or
   a harder problem: a real-world Tanzanian situation, a multi-step problem, a
   design/decision task, a link to another idea. Higher-order thinking (apply,
   analyse, justify). Mostly independent or in pairs.
5. EVALUATE (about 15%) — check what each learner now understands against the
   success criteria: a short written task / exit ticket with a marking guide, and
   a learner self-check against the success criteria. The teacher gathers evidence
   and decides what to reteach.

PER-PHASE FIELDS (all required in every phase):
- \`minutes\`: whole minutes. The five values MUST SUM EXACTLY to the lesson period
  given in the SCHEME PACING CONTEXT (assume 40 if none is given). Use the shares
  above as a guide and adjust to the lesson.
- \`text\`: what the TEACHER does and says, one instruction per line, each line
  starting "- ".
- \`student_activity\`: what the LEARNERS do (grouping, tasks, what they record,
  say or produce), one action per line, each line starting "- ". It must be
  concrete and different from the teacher's lines — never a copy of \`text\`.
- \`sentence_frame\`: a frame learners can use to explain their thinking, or "" when
  none fits.
- \`checkpoint\`: ONE check-for-understanding question for that phase, answerable
  from what learners just did. Distribute the scheme's assessment questions across
  the phases: Engage probes prior knowledge, Explore asks about what they
  observed, Explain checks the concept, Elaborate asks them to apply it, Evaluate
  holds the hardest question. NEVER a block of questions at the end.

BACKWARDS DESIGN still holds: start from the scheme lesson's assessment questions
and the success criteria, and build the five phases to arrive at them.

If the scheme lesson gives its own Engage / Explore / Explain / Elaborate / Evaluate
detail, treat it as the school's authored script: carry it into the matching phase
faithfully (same tasks, questions, examples, materials), split into teacher and
learner lines, rather than inventing a new activity. Add only what the schema
needs and the scheme leaves out; note real gaps in meta.gaps_flagged.

SELF-CHECK before output (5E):
1 teaching_sequence has exactly engage, explore, explain, elaborate, evaluate.
2 Engage does not explain; Explore has learners doing something BEFORE any
  definition; the formal concept/vocabulary appears in Explain.
3 Every phase has teacher lines AND different learner lines.
4 The five \`minutes\` sum exactly to the lesson period.
5 One checkpoint per phase, distributed as above.
6 No depth field, no I Do / We Do / You Do wording.`;

export const FIVE_E_BLUEPRINT = `# BLUEPRINT — shape of a 5E teaching_sequence (copy the structure, NEVER the content)

Illustration only (Form 1 Biology, "Why do we breathe faster after exercise?", 40-minute period).

engage (5 min)
  text: - Ask: "Run on the spot for 20 seconds. What happens to your breathing?" - Take 3 answers without confirming or correcting them. - Write the driving question on the board: "Why does exercise change how we breathe?"
  student_activity: - Run on the spot, then notice their own breathing and pulse. - Share one idea with a neighbour, then with the class.
  sentence_frame: After running, my breathing ___ because ___.
  checkpoint: What did you notice about your breathing and pulse after running?

explore (10 min)
  text: - Put learners in groups of 4 with a stopwatch or watch. - Give the task card; circulate and ask "What do you predict?" and "How could you check?" - Do not name oxygen demand or define respiration yet.
  student_activity: - Count breaths per minute at rest and after 1 minute of exercise. - Record the results in a table. - Discuss in the group what the numbers suggest.
  sentence_frame: Our results show that ___.
  checkpoint: By how much did your breathing rate change, and what pattern do you see across the group?

explain (10 min)
  text: - Groups report one finding each. - Introduce aerobic respiration, oxygen demand and carbon dioxide removal, linking each term to a group's result. - Model the equation on the board. - Correct the idea that "we breathe faster to get warm".
  student_activity: - Report back using the sentence frame. - Copy the equation and key terms into notebooks. - Match terms to their own results.
  sentence_frame: We breathe faster during exercise because muscles need more ___.
  checkpoint: Which gas do the muscles need more of during exercise, and why?

elaborate (10 min)
  text: - Pose: "A footballer in Mwanza and a person climbing Kilimanjaro both breathe harder. Explain what is the same and what differs." - Circulate; push for justification.
  student_activity: - Work in pairs to write a short explanation. - Swap with another pair and challenge one point.
  sentence_frame: Both ___, but at high altitude ___.
  checkpoint: How would breathing rate change at high altitude, and why?

evaluate (5 min)
  text: - Hand out the exit ticket. - Collect and sort responses into got-it / nearly / not yet. - Tell learners the success criteria and ask for a thumbs self-check.
  student_activity: - Answer the exit-ticket questions individually. - Tick which success criteria they can now meet.
  sentence_frame:
  checkpoint: Explain in two sentences why breathing rate rises during exercise.`;

export const FIVE_E_SCHEMA_NOTE = `OUTPUT CONTRACT — CRITICAL (5E / secondary)
Output ONLY one structured lesson-plan object. No markdown fences, no preamble, no
commentary. Use EXACTLY the keys and nesting required by the schema. Every key is
REQUIRED. Do NOT add any key that is not in the schema. Arrays of strings are flat
arrays of plain strings. \`teaching_sequence\` has exactly the keys engage, explore,
explain, elaborate, evaluate. Each phase uses exactly the keys
minutes/text/student_activity/sentence_frame/checkpoint — and NO \`depth\` key.
\`minutes\` is a whole number.`;

/** Pacing sentence for a 5E plan (the primary one names hook / I do / we do / you do). */
export function fiveEPacingLine(lessonDurationMins: number): string {
  return (
    `Plan this single lesson to fit one ${lessonDurationMins}-minute period: ` +
    `size the five 5E phases (engage, explore, explain, elaborate, evaluate) so their minutes sum to ${lessonDurationMins}, ` +
    `and size the exit ticket to the evaluate phase.`
  );
}

/** Source-fidelity text for a scheme lesson that carries its own 5E detail. */
export const FIVE_E_FIDELITY =
  "=== SOURCE FIDELITY (5E) ===\n" +
  "This scheme lesson already carries its own 5E script (the Learning Activities " +
  "text with \"Engage (5 min):\", \"Explore (10 min):\" … headings, or lines " +
  "labelled \"5E — Engage\"). Treat it as the school's authored source and carry it " +
  "into the matching teaching_sequence phase faithfully — same hook, tasks, " +
  "KLP/Round steps, examples, materials, questions and expected answers — " +
  "restructured into the teacher's lines (`text`) and the learners' lines " +
  "(`student_activity`), not rewritten.\n" +
  "- `minutes`: use the minutes the scheme gives each phase (\"Engage (5 min)\"). " +
  "They must still sum to the lesson period; if they do not, change the longest " +
  "phase only.\n" +
  "- `sentence_frame`: the scheme's \"Sentence frame (choral)\" for the lesson goes " +
  "on the Engage phase, verbatim; other phases use \"\" unless the scheme gives one.\n" +
  "- `checkpoint`: use the scheme's \"CFU\" question for that phase (with its " +
  "expected answer if given). If a phase has no CFU, write one from that phase's " +
  "task; never leave it blank.\n" +
  "- `exit_ticket`: reproduce the scheme's numbered Exit Ticket questions " +
  "(Q1, Q2, …) in full, then the Marking guide, laid out as the LAYOUT section " +
  "says. Do not shorten or replace them. The scheme's \"Ultimate Assessment " +
  "Question\" is the lesson's destination; build success_criteria, shows and the " +
  "Evaluate checkpoint towards it.\n" +
  "- Carry the scheme's misconceptions, differentiation (support / extension on " +
  "content and process), Watch-for notes and Reflection questions into the matching " +
  "fields; teacher_reflection must still have exactly three questions.\n" +
  "- Do NOT copy web addresses (http…) from the scheme into the plan; links are " +
  "added separately after generation. Keep the named resources (cards, templates, " +
  "textbook pages) in materials_and_prep.\n" +
  "If a phase is missing from the scheme, build it from the other phases and the " +
  "lesson objective, and say so in meta.gaps_flagged.";
