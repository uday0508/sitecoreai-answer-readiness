import type {
  AnalysisCategory,
  AnalysisFinding,
  FindingSeverity,
  FindingSource,
} from "@/src/types/analysis";

/** Blok badge/alert color schemes used for scores and severities. */
export type Tone = "success" | "warning" | "danger" | "neutral" | "primary";

export interface ReadinessBand {
  label: string;
  tone: Tone;
  /** Tailwind text class using Blok semantic foreground tokens. */
  text: string;
  /** Tailwind class for progress indicators. */
  bar: string;
}

export function readinessBand(score: number | null): ReadinessBand {
  if (score === null)
    return { label: "Not scored", tone: "neutral", text: "text-neutral-fg", bar: "bg-neutral" };
  if (score >= 80)
    return { label: "Good readiness", tone: "success", text: "text-success-fg", bar: "bg-success" };
  if (score >= 60)
    return { label: "Needs improvement", tone: "warning", text: "text-warning-fg", bar: "bg-warning" };
  if (score >= 35)
    return { label: "Significant gaps", tone: "warning", text: "text-orange-600", bar: "bg-orange-500" };
  return { label: "Not answer-ready", tone: "danger", text: "text-danger-fg", bar: "bg-danger" };
}

export function categoryTone(score: number, max: number, evaluated: boolean): Tone {
  if (!evaluated) return "neutral";
  if (score === max) return "success";
  if (score >= max * 0.6) return "warning";
  return "danger";
}

export const TONE_BAR: Record<Tone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  neutral: "bg-neutral",
  primary: "bg-primary",
};

export const SEVERITY_META: Record<
  FindingSeverity,
  { label: string; tone: Tone; dot: string; rank: number }
> = {
  error: { label: "Error", tone: "danger", dot: "bg-danger", rank: 0 },
  warning: { label: "Warning", tone: "warning", dot: "bg-warning", rank: 1 },
  info: { label: "Info", tone: "neutral", dot: "bg-neutral", rank: 2 },
  pass: { label: "Pass", tone: "success", dot: "bg-success", rank: 3 },
};

export const SOURCE_META: Record<FindingSource, { label: string; tooltip: string; tone: Tone }> = {
  "open-graph": {
    label: "OGP",
    tooltip: "Detected by parsing Open Graph Protocol metadata (ogp.me).",
    tone: "primary",
  },
  "schema-org": {
    label: "schema.org",
    tooltip: "Detected by parsing schema.org JSON-LD or Microdata.",
    tone: "primary",
  },
  "html-standard": {
    label: "HTML",
    tooltip: "Detected by parsing standard HTML elements (HTML Living Standard, WHATWG).",
    tone: "primary",
  },
  "robots-exclusion": {
    label: "robots.txt",
    tooltip: "Detected by parsing robots.txt against Google's published crawler documentation.",
    tone: "primary",
  },
  "llms-txt": {
    label: "llms.txt",
    tooltip: "Detected against the llms.txt convention (llmstxt.org). Emerging, not a formal standard.",
    tone: "warning",
  },
  heuristic: {
    label: "heuristic",
    tooltip:
      "Detected by an editorial heuristic — a pattern or threshold chosen by this app, not a published standard.",
    tone: "neutral",
  },
};

export const LEVEL_LABEL: Record<AnalysisFinding["level"], string | null> = {
  page: "Page settings",
  layout: "Layout",
  component: "Component",
  unknown: null,
};

export const CATEGORY_HELP: Record<AnalysisCategory, string> = {
  "answer-structure":
    "AI systems extract direct answers from headings and opening paragraphs. Question-form headings map cleanly to how users ask.",
  "passage-integrity":
    "AI retrieves passages, not pages. If a section depends on the one above it, the extracted fragment becomes unusable.",
  "factual-density":
    "Concrete claims — numbers, dates, comparisons — are preferentially quoted by AI answer engines over vague prose.",
  "entity-clarity":
    "Clear entity definition and authorship signals help AI attribute claims to the right source.",
  "faq-readiness":
    "FAQPage schema mirrors Q&A extraction. Pages with no FAQ content and no FAQPage schema score 0 in this category.",
  freshness:
    "AI engines weight recency. A machine-readable last-modified date (article:modified_time, dateModified) helps them trust the page as current. Pages with no freshness signal score 0.",
  citation:
    "Pages that cite external sources and attribute claims to named sources are more quotable by AI answer engines.",
};

export function isActionable(f: AnalysisFinding): boolean {
  return f.severity === "error" || f.severity === "warning";
}

/** Errors first, then by score impact. */
export function byPriority(a: AnalysisFinding, b: AnalysisFinding): number {
  const s = SEVERITY_META[a.severity].rank - SEVERITY_META[b.severity].rank;
  return s !== 0 ? s : b.scoreImpact - a.scoreImpact;
}

export type SeverityFilter = "all" | FindingSeverity;

export function matchesFilter(f: AnalysisFinding, filter: SeverityFilter): boolean {
  return filter === "all" || f.severity === filter;
}
