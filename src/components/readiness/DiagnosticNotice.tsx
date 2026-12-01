"use client";

import { Alert, AlertDescription, AlertTitle } from "@/src/components/ui/alert";
import { Button } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";
import type { AnalysisResult } from "@/src/types/analysis";

interface Props {
  result: AnalysisResult;
  onReanalyze?: () => void;
  loading?: boolean;
  density?: "compact" | "comfortable";
}

/** Shown when a page has too little content to produce a score. */
export function DiagnosticNotice({ result, onReanalyze, loading, density = "compact" }: Props) {
  const roomy = density === "comfortable";
  const stats = [
    { label: "Words", value: result.source.wordCount },
    { label: "Headings", value: result.source.headingCount },
    { label: "Paragraphs", value: result.source.paragraphCount },
  ];

  return (
    <div className="flex flex-col gap-3">
      <Alert variant="warning">
        <AlertTitle>Not enough content to score</AlertTitle>
        <AlertDescription>
          This page lacks the structured content needed for a meaningful readiness score.
        </AlertDescription>
      </Alert>

      <section className="rounded-md border border-border-color p-3">
        <h3 className="text-2xs font-semibold uppercase tracking-wide text-subtle-text">
          Missing signals · {result.diagnostics.length}
        </h3>
        <ul className={cn("mt-2 list-disc space-y-1 pl-4 text-body-text", roomy ? "text-md" : "text-xs")}>
          {result.diagnostics.map((d, i) => (
            <li key={i}>{d}</li>
          ))}
        </ul>
      </section>

      <dl className="grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <div key={s.label} className="rounded-md bg-subtle-bg p-2 text-center">
            <dd className={cn("font-bold tabular-nums text-body-text", roomy ? "text-2xl" : "text-lg")}>
              {s.value}
            </dd>
            <dt className="text-3xs font-medium uppercase tracking-wide text-subtle-text">{s.label}</dt>
          </div>
        ))}
      </dl>

      <p className={cn("text-subtle-text", roomy ? "text-md" : "text-xs")}>
        Add an H1, an opening paragraph, prose sections, and at least one FAQ or Q&amp;A section,
        then publish and re-run the analysis.
      </p>

      {onReanalyze && (
        <Button onClick={onReanalyze} disabled={loading} size="sm" className="self-start">
          {loading ? "Analyzing…" : "Re-analyze"}
        </Button>
      )}
    </div>
  );
}
