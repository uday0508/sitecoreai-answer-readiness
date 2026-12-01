import type { AnalysisResult } from "@/src/types/analysis";
import { byPriority, isActionable } from "./meta";

export interface ReportSubject {
  name: string;
  path?: string;
  language?: string;
  siteAverage?: number | null;
}

function scoreLines(result: AnalysisResult, subject: ReportSubject): string[] {
  if (result.mode !== "scored" || result.score === null) {
    return ["Status: Not enough content to score"];
  }
  const lines = [`Score: ${result.score}/100`];
  if (subject.siteAverage != null) {
    const delta = result.score - subject.siteAverage;
    lines.push(`Site average: ${subject.siteAverage}/100 (${delta > 0 ? "+" : ""}${delta})`);
  }
  return lines;
}

export function buildSummary(result: AnalysisResult, subject: ReportSubject): string {
  const lines = [`Answer Readiness — ${subject.name}`, ...scoreLines(result, subject)];
  const top = result.findings.filter(isActionable).sort(byPriority).slice(0, 5);
  if (top.length > 0) {
    lines.push("", "Top fixes:");
    top.forEach((f, i) => lines.push(`${i + 1}. ${f.title}`, `   ${f.recommendation}`));
  }
  return lines.join("\n");
}

export function buildChecklist(result: AnalysisResult, subject: ReportSubject): string {
  const lines = [`# Answer Readiness fixes — ${subject.name}`, ""];
  for (const cat of result.categories) {
    const actionable = cat.findings.filter(isActionable);
    if (actionable.length === 0) continue;
    lines.push(`## ${cat.label}`);
    for (const f of actionable) {
      lines.push(`- [ ] ${f.title}`, `      ${f.recommendation}`);
      if (f.suggestion) lines.push(`      Replace: "${f.suggestion.from}" → "${f.suggestion.to}"`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function buildFullReport(result: AnalysisResult, subject: ReportSubject): string {
  const lines = ["# SitecoreAI Answer Readiness", "", `Page: ${subject.name}`];
  if (subject.path) lines.push(`Path: ${subject.path}`);
  if (subject.language) lines.push(`Language: ${subject.language}`);
  lines.push("", ...scoreLines(result, subject), "");

  if (result.mode === "diagnostic") {
    lines.push("Missing signals:", ...result.diagnostics.map((d) => `  - ${d}`), "");
  }

  lines.push("## Category breakdown");
  for (const cat of result.categories) {
    lines.push(
      `- ${cat.label}: ${cat.status === "insufficient-content" ? "N/A" : `${cat.score}/${cat.maxScore}`}`
    );
  }
  lines.push("");

  const actionable = result.findings.filter(isActionable).sort(byPriority);
  if (actionable.length > 0) {
    lines.push(`## Actionable findings (${actionable.length})`);
    for (const f of actionable) {
      lines.push(`- [${f.severity.toUpperCase()}] ${f.title} (+${f.scoreImpact} pts)`);
      lines.push(`  ${f.description}`, `  Fix: ${f.recommendation}`);
      if (f.suggestion) lines.push(`  Suggest: "${f.suggestion.from}" → "${f.suggestion.to}"`);
    }
    lines.push("");
  }

  const passed = result.findings.filter((f) => f.severity === "pass");
  if (passed.length > 0) {
    lines.push(`## Passed checks (${passed.length})`, ...passed.map((f) => `- ✓ ${f.title}`), "");
  }

  lines.push(`Analyzed: ${new Date(result.analyzedAt).toLocaleString()}`);
  return lines.join("\n");
}

export function reportFilename(name: string): string {
  const slug = name.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
  return `${slug || "page"}-answer-readiness.md`;
}
