// Thin client: every call goes to the Rust side, which holds the API key and talks to the AI service.
import { invoke } from "@tauri-apps/api/core";
import type { Provider } from "./platform";

export const MAX_CHARS = 7000; // ~2 A4 pages (also enforced in Rust)
export const MODELS = [
  { id: "claude-haiku-5-5", label: "Haiku 5.5 (fast, cheapest)" },
  { id: "claude-sonnet-5-5", label: "Sonnet 5.5 (better style)" },
  { id: "claude-opus-5-5", label: "Opus 5.5 (best)" },
];
export const DEFAULT_MODEL = MODELS[0].id; // the model only matters for Claude

export type Lang = "de" | "en" | "fr";
export type LangChoice = "auto" | Lang;
export const LANG_NAMES: Record<Lang, string> = { de: "German", en: "English", fr: "French" };

export type Issue = { original: string; replacement: string; category: string; reason: string };
export type CheckResult = { language: Lang; issues: Issue[] };
export type TranslateResult = { source_language: Lang; translation: string };
export type ImproveResult = { language: Lang; improved: string; changes: string[] };

export const check = (provider: Provider, model: string, text: string, lang: LangChoice) =>
  invoke<CheckResult>("check", { provider, model, text, lang });
export const translate = (provider: Provider, model: string, text: string, target: Lang, formal: boolean, lang: LangChoice) =>
  invoke<TranslateResult>("translate", { provider, model, text, target, formal, lang });
export const improve = (provider: Provider, model: string, text: string, lang: LangChoice) =>
  invoke<ImproveResult>("improve", { provider, model, text, lang });

/** Replace the first occurrence of `original` (models are unreliable with offsets, so we locate it ourselves). */
export function applyOne(text: string, issue: Issue): string | null {
  const idx = text.indexOf(issue.original);
  if (idx < 0) return null;
  return text.slice(0, idx) + issue.replacement + text.slice(idx + issue.original.length);
}

/** Split text into plain and highlighted segments for the preview. */
export function segments(text: string, issues: Issue[]) {
  const found = issues
    .map((issue, n) => ({ issue, n, start: text.indexOf(issue.original) }))
    .filter((f) => f.start >= 0)
    .sort((a, b) => a.start - b.start);
  const out: { text: string; n?: number }[] = [];
  let pos = 0;
  for (const f of found) {
    if (f.start < pos) continue; // overlapping, skip
    if (f.start > pos) out.push({ text: text.slice(pos, f.start) });
    out.push({ text: f.issue.original, n: f.n });
    pos = f.start + f.issue.original.length;
  }
  if (pos < text.length) out.push({ text: text.slice(pos) });
  return out;
}
