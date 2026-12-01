"use client";

import { mdiArrowDown, mdiArrowUp } from "@mdi/js";
import { Badge } from "@/src/components/ui/badge";
import { CircularProgress } from "@/src/components/ui/circular-progress";
import { Icon } from "@/src/lib/icon";
import { cn } from "@/src/lib/utils";
import type { AnalysisResult } from "@/src/types/analysis";
import { isActionable, readinessBand } from "./meta";

const RING_STROKE: Record<string, string> = {
  success: "[&_[data-slot=circular-progress-indicator]]:stroke-success",
  warning: "[&_[data-slot=circular-progress-indicator]]:stroke-warning",
  danger: "[&_[data-slot=circular-progress-indicator]]:stroke-danger",
  neutral: "[&_[data-slot=circular-progress-indicator]]:stroke-neutral",
};

interface ScoreRingProps {
  score: number | null;
  size?: number;
  className?: string;
}

export function ScoreRing({ score, size = 72, className }: ScoreRingProps) {
  const band = readinessBand(score);
  return (
    <div className={cn("relative shrink-0", className)} style={{ width: size, height: size }}>
      <CircularProgress
        value={score ?? 0}
        size={size}
        thickness={6}
        capIsRound
        aria-label={score === null ? "Not scored" : `Score ${score} of 100`}
        className={RING_STROKE[band.tone] ?? RING_STROKE.neutral}
      />
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-bold leading-none text-body-text tabular-nums">
          {score ?? "—"}
        </span>
        <span className="mt-0.5 text-3xs text-subtle-text">/100</span>
      </div>
    </div>
  );
}

export function ScoreDelta({ delta, suffix }: { delta: number | null; suffix?: string }) {
  if (delta === null || delta === 0) return null;
  const up = delta > 0;
  return (
    <Badge colorScheme={up ? "success" : "danger"} size="sm" className="gap-0.5">
      <Icon path={up ? mdiArrowUp : mdiArrowDown} className="size-3" />
      {up ? "+" : ""}
      {delta}
      {suffix ? ` ${suffix}` : ""}
    </Badge>
  );
}

interface ScoreSummaryProps {
  result: AnalysisResult;
  previousScore?: number | null;
}

/** Compact score header for the Page Builder context panel. */
export function ScoreSummary({ result, previousScore = null }: ScoreSummaryProps) {
  const band = readinessBand(result.score);
  const issues = result.findings.filter(isActionable).length;
  const delta =
    previousScore !== null && result.score !== null ? result.score - previousScore : null;

  return (
    <div className="flex items-center gap-4">
      <ScoreRing score={result.score} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={cn("text-md font-semibold", band.text)}>{band.label}</span>
          <ScoreDelta delta={delta} />
        </div>
        <p className="mt-0.5 text-xs text-subtle-text">
          {issues > 0 ? `${issues} issue${issues === 1 ? "" : "s"} to fix` : "No issues detected"}
        </p>
        <p className="mt-1 text-2xs text-subtle-text">
          {result.source.wordCount} words · {result.source.headingCount} headings ·{" "}
          {result.source.paragraphCount} paragraphs
        </p>
      </div>
    </div>
  );
}
