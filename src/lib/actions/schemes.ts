"use server";

/**
 * Admin server actions — Schemes of Work (AI Studio v2).
 *
 * CRUD + upload-preview for `schemes_of_work` and their `sow_lessons` rows.
 * All actions are admin-only. Mutations revalidate the schemes admin page via
 * its "/[locale]/..." route pattern (locale-less literals match nothing — see
 * feedback.ts).
 *
 * gradeNum:    parseGradeNum(grade) (lib/naming/grade)   "Grade 7" → 7, "KG1" → -2
 * termOrdinal: { "1a":1, "1b":2, "2a":3, "2b":4 }
 */
import { asc, count, countDistinct, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { hasApiKey } from "@/lib/ai/model";
import { gradeLabel, gradeToken, parseGradeNum } from "@/lib/naming/grade";
import { requireAdmin } from "@/lib/auth";
import { actionFailure, type ActionResult } from "@/lib/contracts";
import { db } from "@/lib/db";
import { lessonPlans, schemesOfWork, sowLessons } from "@/lib/db/schema";
import {
  extractSowWithModel,
  MAX_TEXT_CHARS,
  SchemeTooLargeError,
} from "@/lib/sow/aiExtract";
import {
  docxPlainText,
  parseSowDocx,
  parseSowCsv,
  parseSowTables,
  type ParsedSow,
  type ParsedSowRow,
} from "@/lib/sow/parse";
import {
  isEmptyHeaderContext,
  type SchemeHeaderContext,
} from "@/lib/sow/types";

// ── helpers ──────────────────────────────────────────────────────────────────

const TERM_ORDINAL_MAP: Record<string, number> = {
  "1a": 1,
  "1b": 2,
  "2a": 3,
  "2b": 4,
};

/** Grade number for the preview, 0 when the label names no valid grade. */
function deriveGradeNum(grade: string): number {
  return parseGradeNum(grade) ?? 0;
}

function deriveTermOrdinal(term: string): number {
  return TERM_ORDINAL_MAP[term.toLowerCase()] ?? 0;
}

/** The scheme header/meta fields derived for previewing and persisting. */
interface DerivedSchemeFields {
  title: string;
  grade: string;
  gradeNum: number;
  subject: string;
  term: string;
  termOrdinal: number;
  year: string | undefined;
  mainCompetence: string | undefined;
  weeksCount: number | undefined;
  lessonsPerWeek: number | undefined;
  lessonDurationMins: number | undefined;
  totalLessons: string | undefined;
}

/** Best-effort scheme meta derived from ParsedSow (filename backs up title only). */
function deriveSchemeFields(
  parsed: ParsedSow,
  filename?: string,
): DerivedSchemeFields {
  const s = parsed.scheme;

  // Deliberately NO filename fallback for grade/subject/term: a filename is
  // not a grade, and feeding one through deriveGradeNum would turn e.g.
  // "SOW-2024-Arithmetic.docx" into gradeNum 2024 (wrong sorting, wrong batch
  // naming). Blank fields are reviewed/overridden by the admin in the upload
  // preview before anything is persisted. Only `title` falls back to filename.
  const grade = s.grade ?? "";
  const subject = s.subject ?? "";
  const term = s.term ?? "";
  const year = s.year;

  const gradeNum = deriveGradeNum(grade);
  const termOrdinal = deriveTermOrdinal(term);

  // Build a sensible title from available parts.
  const parts = [grade, subject, term ? `Term ${term.toUpperCase()}` : ""]
    .filter(Boolean);
  const title = s.title ?? (parts.length > 0 ? parts.join(" — ") : (filename ?? "Untitled scheme"));

  return {
    title,
    grade,
    gradeNum,
    subject,
    term,
    termOrdinal,
    year,
    mainCompetence: s.mainCompetence,
    weeksCount: s.weeksCount,
    lessonsPerWeek: s.lessonsPerWeek,
    lessonDurationMins: s.lessonDurationMins,
    totalLessons: s.totalLessons,
  };
}

// Input types ─────────────────────────────────────────────────────────────────

/**
 * The file kinds an upload can carry. Binary kinds (`docx`, `pdf`) travel as
 * base64 in `dataBase64`; text kinds (`csv`, `text`) travel as `text`.
 * `text` is any plain-text scheme (.txt / .md) — it has no table structure
 * for the rules to read, so it always goes to the AI extractor.
 */
export type SowUploadKind = "docx" | "pdf" | "csv" | "text";

export interface SowUploadInput {
  kind: SowUploadKind;
  /** Base-64 encoded file bytes (docx, pdf). */
  dataBase64?: string;
  /** Raw text (csv, text). */
  text?: string;
  /** Original filename for fallback meta derivation. */
  filename?: string;
}

export interface CreateSchemeInput extends SowUploadInput {
  /** Optional caller-supplied overrides for scheme metadata. */
  title?: string;
  grade?: string;
  subject?: string;
  term?: string;
  year?: string;
}

// ── listSchemes ───────────────────────────────────────────────────────────────

/** List all schemes of work with a lesson-row count. Admin-only. */
export async function listSchemes(): Promise<
  ActionResult & {
    schemes?: Array<
      typeof schemesOfWork.$inferSelect & {
        rowCount: number;
        /** How many of the scheme's lesson rows already have a saved plan. */
        plannedCount: number;
      }
    >;
  }
> {
  await requireAdmin();

  try {
    const rows = await db
      .select({
        scheme: schemesOfWork,
        rowCount: count(sowLessons.id),
      })
      .from(schemesOfWork)
      .leftJoin(sowLessons, eq(sowLessons.schemeId, schemesOfWork.id))
      .groupBy(schemesOfWork.id)
      .orderBy(
        asc(schemesOfWork.gradeNum),
        asc(schemesOfWork.subject),
        asc(schemesOfWork.termOrdinal),
      );

    // Plan coverage, counted separately so the lesson-row count above isn't
    // multiplied by a second one-to-many join. A lesson regenerated twice
    // still counts once.
    const planned = await db
      .select({
        schemeId: sowLessons.schemeId,
        planned: countDistinct(lessonPlans.schemeLessonId),
      })
      .from(lessonPlans)
      .innerJoin(sowLessons, eq(sowLessons.id, lessonPlans.schemeLessonId))
      .groupBy(sowLessons.schemeId);
    const plannedBy = new Map(planned.map((p) => [p.schemeId, Number(p.planned)]));

    const schemes = rows.map((r) => ({
      ...r.scheme,
      rowCount: Number(r.rowCount),
      plannedCount: plannedBy.get(r.scheme.id) ?? 0,
    }));

    return { ok: true, schemes };
  } catch (err) {
    return actionFailure("failed", { cause: err });
  }
}

// ── getScheme ─────────────────────────────────────────────────────────────────

/** Fetch one scheme + its sow_lessons rows ordered by orderIndex. Admin-only. */
export async function getScheme(schemeId: string): Promise<
  ActionResult & {
    scheme?: typeof schemesOfWork.$inferSelect;
    lessons?: Array<typeof sowLessons.$inferSelect>;
  }
> {
  await requireAdmin();

  if (!schemeId) return actionFailure("invalid-input");

  try {
    const schemeRows = await db
      .select()
      .from(schemesOfWork)
      .where(eq(schemesOfWork.id, schemeId))
      .limit(1);

    const scheme = schemeRows[0];
    if (!scheme) return actionFailure("not-found");

    const lessons = await db
      .select()
      .from(sowLessons)
      .where(eq(sowLessons.schemeId, schemeId))
      .orderBy(asc(sowLessons.orderIndex));

    return { ok: true, scheme, lessons };
  } catch (err) {
    return actionFailure("failed", { cause: err });
  }
}

// ── parse helper (shared by preview + create) ────────────────────────────────

/**
 * Parse an upload in two stages. The rule-based parser runs first for every
 * kind that has structure to read (docx tables, PDF text geometry, CSV
 * headers) — it is free, deterministic and handles every Silverleaf
 * template. Only when it finds NO rows, and a model key is configured, does
 * the document's plain text go to the AI extractor, which maps whatever
 * layout it is given onto the same 11 columns. `stats.parser` records which
 * stage produced the rows so the preview can say so.
 *
 * Without a key an unrecognised format returns zero rows (not an error): the
 * preview shows "no rows" and the admin can convert the file, or add a key.
 */
async function parseUpload(
  input: SowUploadInput,
): Promise<
  { ok: true; parsed: ParsedSow } | { ok: false; error: "invalid-input"; message?: string }
> {
  const isBinary = input.kind === "docx" || input.kind === "pdf";
  if (isBinary && !input.dataBase64) return actionFailure("invalid-input");
  if (!isBinary && !input.text) return actionFailure("invalid-input");
  const buf = isBinary ? Buffer.from(input.dataBase64!, "base64") : null;

  try {
    // Stage 1 — rules.
    let parsed: ParsedSow;
    switch (input.kind) {
      case "docx":
        parsed = await parseSowDocx(buf!);
        break;
      case "pdf":
        parsed = await (await import("@/lib/sow/pdf")).parseSowPdf(buf!);
        break;
      case "csv":
        parsed = parseSowCsv(input.text!);
        break;
      case "text":
        parsed = parseSowTables([]);
        break;
    }
    if (parsed.rows.length > 0 || !hasApiKey()) return { ok: true, parsed };

    // Stage 2 — the model, on the plain text.
    let text: string;
    switch (input.kind) {
      case "docx":
        text = await docxPlainText(buf!);
        break;
      case "pdf":
        text = await (await import("@/lib/sow/pdf")).pdfPlainText(buf!);
        break;
      default:
        text = input.text!;
    }
    if (!text.trim()) return { ok: true, parsed };

    const extracted = await extractSowWithModel(text);
    // Keep anything the rules did learn (a metadata grid, a UbD header) and
    // let the model fill the gaps.
    return {
      ok: true,
      parsed: {
        scheme: { ...extracted.scheme, ...stripUndefined(parsed.scheme) },
        headerContext: isEmptyHeaderContext(parsed.headerContext)
          ? extracted.headerContext
          : parsed.headerContext,
        rows: extracted.rows,
        stats: extracted.stats,
      },
    };
  } catch (err) {
    if (err instanceof SchemeTooLargeError) {
      return actionFailure("invalid-input", {
        message:
          `This file's text is ${err.chars.toLocaleString()} characters, more than the ` +
          `${MAX_TEXT_CHARS.toLocaleString()} the AI extractor accepts. ` +
          "Split the scheme into smaller files, or export it in the Silverleaf template.",
        cause: err,
      });
    }
    // Admin-only action: show the real reason so a deployment-specific failure
    // (missing library, model error) is diagnosable instead of a generic message.
    console.error("[parseUpload] failed", err);
    return actionFailure("invalid-input", {
      message: `Could not read this file: ${err instanceof Error ? err.message : String(err)}`,
      cause: err,
    });
  }
}

/** Drop `undefined` values so a spread cannot overwrite a real value with one. */
function stripUndefined<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}

// ── previewSowUpload ──────────────────────────────────────────────────────────

/**
 * Parse an uploaded SOW file and return the derived scheme header + rows
 * WITHOUT persisting anything. For pre-commit review. Admin-only.
 */
export async function previewSowUpload(input: SowUploadInput): Promise<
  ActionResult & {
    scheme?: DerivedSchemeFields;
    rows?: ParsedSowRow[];
    headerContext?: SchemeHeaderContext;
    stats?: ParsedSow["stats"];
  }
> {
  await requireAdmin();

  // Production masks thrown server-action errors, so catch here and return the
  // reason as an authored message (admin-only action).
  try {
    const result = await parseUpload(input);
    if (!result.ok) return result;

    const scheme = deriveSchemeFields(result.parsed, input.filename);
    return {
      ok: true,
      scheme,
      rows: result.parsed.rows,
      headerContext: result.parsed.headerContext,
      stats: result.parsed.stats,
    };
  } catch (err) {
    console.error("[previewSowUpload] failed", err);
    return actionFailure("invalid-input", {
      message: `Could not read this file: ${err instanceof Error ? err.message : String(err)}`,
      cause: err,
    });
  }
}

// ── createSchemeFromUpload ────────────────────────────────────────────────────

/**
 * Parse the upload, optionally override scheme meta with caller-supplied values,
 * insert `schemes_of_work` + `sow_lessons` rows, and return the new id.
 * Admin-only.
 */
export async function createSchemeFromUpload(
  input: CreateSchemeInput,
): Promise<
  ActionResult & {
    schemeId?: string;
    rowCount?: number;
    /** Where the new scheme is filed, so the list can open that grade/term. */
    gradeToken?: string;
    term?: string;
  }
> {
  const user = await requireAdmin();

  const result = await parseUpload(input);
  if (!result.ok) return result;

  const derived = deriveSchemeFields(result.parsed, input.filename);

  // Caller overrides win over derived values.
  const title = input.title?.trim() || derived.title;
  const gradeRaw = input.grade?.trim() || derived.grade;
  const parsedGradeNum = parseGradeNum(gradeRaw);
  // Store the canonical label ("kg 1" → "KG1") so the list groups cleanly.
  const grade = parsedGradeNum != null ? gradeLabel(parsedGradeNum) : gradeRaw;
  const subject = input.subject?.trim() || derived.subject;
  const term = input.term?.trim() || derived.term;
  const termOrdinal = deriveTermOrdinal(term);
  const year = input.year?.trim() || derived.year;

  // Reject degenerate scheme meta instead of persisting it: batch generation
  // derives its grade token from gradeNum (an unreadable grade would file
  // every plan under a bogus token), and a blank subject/term makes
  // `savePlanStructured` reject each plan AFTER a paid model call. The Schemes
  // page's upload grid lets the admin fill these in; the Studio panel has no
  // meta fields, so it surfaces this authored message instead.
  const missing: string[] = [];
  if (parsedGradeNum == null) missing.push("grade");
  if (!subject) missing.push("subject");
  if (!term) missing.push("term");
  if (parsedGradeNum == null || missing.length > 0) {
    return actionFailure("invalid-input", {
      message: `Scheme metadata is missing or invalid: ${missing.join(", ")}. Fill in these fields (or fix the file's header), then save again.`,
    });
  }
  const gradeNum = parsedGradeNum;

  // Only persist a header context when it carries real curriculum content.
  const headerContext: SchemeHeaderContext | null = isEmptyHeaderContext(
    result.parsed.headerContext,
  )
    ? null
    : result.parsed.headerContext;

  try {
    const inserted = await db
      .insert(schemesOfWork)
      .values({
        title,
        grade,
        gradeNum,
        subject,
        term,
        termOrdinal,
        year,
        mainCompetence: derived.mainCompetence,
        weeksCount: derived.weeksCount,
        lessonsPerWeek: derived.lessonsPerWeek,
        lessonDurationMins: derived.lessonDurationMins,
        totalLessons: derived.totalLessons,
        headerContext,
        sourceFilename: input.filename,
        createdBy: user.id,
      })
      .returning();

    const schemeId = inserted[0]?.id;
    if (!schemeId) {
      return actionFailure("failed", { cause: "insert returned no scheme id" });
    }

    const rows = result.parsed.rows;
    if (rows.length > 0) {
      await db.insert(sowLessons).values(
        rows.map((row, idx) => ({
          schemeId,
          orderIndex: idx,
          week: row.week,
          lessonNumber: row.lessonNumber,
          specificCompetence: row.specificCompetence,
          mainActivity: row.mainActivity,
          lessonObjective: row.lessonObjective,
          knowledgeAndSkills: row.knowledgeAndSkills,
          assessmentEvidence: row.assessmentEvidence,
          learningActivities: row.learningActivities,
          misconceptions: row.misconceptions,
          differentiationSupport: row.differentiationSupport,
          resources: row.resources,
          reflection: row.reflection,
          source: "parsed" as const,
          rawCells: row.rawCells,
        })),
      );
    }

    revalidatePath("/[locale]/admin/ai-studio/schemes", "page");
    return {
      ok: true,
      schemeId,
      rowCount: rows.length,
      gradeToken: gradeToken(gradeNum),
      term: term.toLowerCase(),
    };
  } catch (err) {
    return actionFailure("failed", { cause: err });
  }
}

// ── upsertSowLesson ───────────────────────────────────────────────────────────

export type UpsertSowLessonInput = {
  id?: string;
  schemeId: string;
  orderIndex: number;
  week?: number | null;
  lessonNumber?: string | null;
  specificCompetence?: string | null;
  mainActivity?: string | null;
  lessonObjective?: string | null;
  knowledgeAndSkills?: string | null;
  assessmentEvidence?: string | null;
  learningActivities?: string | null;
  misconceptions?: string | null;
  differentiationSupport?: string | null;
  resources?: string | null;
  reflection?: string | null;
};

/**
 * Insert or update one sow_lessons row. Manual creates use source:"manual".
 * Admin-only.
 */
export async function upsertSowLesson(
  row: UpsertSowLessonInput,
): Promise<ActionResult & { lessonId?: string }> {
  await requireAdmin();

  if (!row.schemeId) return actionFailure("invalid-input");

  try {
    const values: typeof sowLessons.$inferInsert = {
      schemeId: row.schemeId,
      orderIndex: row.orderIndex,
      week: row.week ?? undefined,
      lessonNumber: row.lessonNumber ?? undefined,
      specificCompetence: row.specificCompetence ?? undefined,
      mainActivity: row.mainActivity ?? undefined,
      lessonObjective: row.lessonObjective ?? undefined,
      knowledgeAndSkills: row.knowledgeAndSkills ?? undefined,
      assessmentEvidence: row.assessmentEvidence ?? undefined,
      learningActivities: row.learningActivities ?? undefined,
      misconceptions: row.misconceptions ?? undefined,
      differentiationSupport: row.differentiationSupport ?? undefined,
      resources: row.resources ?? undefined,
      reflection: row.reflection ?? undefined,
      source: "manual",
    };

    if (row.id) {
      // Update existing row.
      const updated = await db
        .update(sowLessons)
        .set(values)
        .where(eq(sowLessons.id, row.id))
        .returning();
      const lessonId = updated[0]?.id;
      if (!lessonId) return actionFailure("not-found");
      revalidatePath("/[locale]/admin/ai-studio/schemes", "page");
      return { ok: true, lessonId };
    } else {
      // Insert new row.
      const inserted = await db
        .insert(sowLessons)
        .values(values)
        .onConflictDoUpdate({
          target: [sowLessons.schemeId, sowLessons.orderIndex],
          set: { ...values },
        })
        .returning();
      const lessonId = inserted[0]?.id;
      revalidatePath("/[locale]/admin/ai-studio/schemes", "page");
      return { ok: true, lessonId };
    }
  } catch (err) {
    return actionFailure("failed", { cause: err });
  }
}

// ── deleteScheme ──────────────────────────────────────────────────────────────

/** Permanently delete a scheme (cascades to sow_lessons). Admin-only. */
export async function deleteScheme(schemeId: string): Promise<ActionResult> {
  await requireAdmin();

  if (!schemeId) return actionFailure("invalid-input");

  try {
    await db.delete(schemesOfWork).where(eq(schemesOfWork.id, schemeId));
    revalidatePath("/[locale]/admin/ai-studio/schemes", "page");
    return { ok: true };
  } catch (err) {
    return actionFailure("failed", { cause: err });
  }
}
