/**
 * The 5E phases as they appear in a scheme of work.
 *
 * Secondary (Form 1–4) schemes carry the lesson's Engage / Explore / Explain /
 * Elaborate / Evaluate detail, usually as one column per phase. The scheme
 * parser maps only the standard SOW columns, so those cells survive solely in
 * `sow_lessons.raw_cells`. This module recognises such a header and pulls the
 * phase cells back out, so generation can carry the school's own 5E script into
 * the plan instead of inventing one.
 *
 * Pure module (no DB, no `server-only`).
 */

export const FIVE_E_PHASES = ["engage", "explore", "explain", "elaborate", "evaluate"] as const;
export type FiveEPhase = (typeof FIVE_E_PHASES)[number];

/** The scheme's own wording for each phase, keyed by phase. */
export type SchemeFiveE = Partial<Record<FiveEPhase, string>>;

/**
 * Which 5E phase a column header names ("Engage", "5E – Explore (10 min)"), or
 * null. A header naming SEVERAL phases is the combined activities column —
 * "Learning Activities (5-E: Engage → Explore → Explain → Elaborate →
 * Evaluate)", as the Silverleaf Form 1 schemes have it — not a phase column,
 * so it must stay a standard column.
 */
export function fiveEPhaseForHeader(header: string): FiveEPhase | null {
  const h = header.toLowerCase();
  const hits: FiveEPhase[] = [];
  if (/engag/.test(h)) hits.push("engage");
  if (/explor/.test(h)) hits.push("explore");
  if (/explain|explanation/.test(h)) hits.push("explain");
  if (/elaborat/.test(h)) hits.push("elaborate");
  if (/evaluat/.test(h)) hits.push("evaluate");
  return hits.length === 1 ? hits[0]! : null;
}

/**
 * True when free text carries 5E phase headings with minutes, the way the
 * scheme's activities cell writes them: "Engage (5 min): …", "Explore (10 min): …".
 */
export function textHasFiveE(text: string | null | undefined): boolean {
  return /\bEngage\s*\(\s*\d+\s*min/i.test(text ?? "") && /\bExplore\s*\(\s*\d+\s*min/i.test(text ?? "");
}

/** The scheme's 5E cells from a lesson's raw cells; empty when it has none. */
export function fiveEFromRawCells(rawCells: Record<string, string> | null | undefined): SchemeFiveE {
  const out: SchemeFiveE = {};
  for (const [header, value] of Object.entries(rawCells ?? {})) {
    const phase = fiveEPhaseForHeader(header);
    const text = value?.trim();
    if (!phase || !text) continue;
    out[phase] = out[phase] ? `${out[phase]}\n${text}` : text;
  }
  return out;
}

/** True when the scheme row carries any 5E detail. */
export function hasFiveE(fiveE: SchemeFiveE | null | undefined): boolean {
  return FIVE_E_PHASES.some((p) => fiveE?.[p]?.trim());
}
