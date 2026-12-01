"use client";

import { mdiCheck, mdiContentCopy } from "@mdi/js";
import { useState } from "react";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/src/components/ui/tooltip";
import { Icon } from "@/src/lib/icon";
import { cn } from "@/src/lib/utils";
import type { AnalysisFinding } from "@/src/types/analysis";
import { copyText } from "./clipboard";
import { LEVEL_LABEL, SEVERITY_META, SOURCE_META } from "./meta";

interface Props {
  finding: AnalysisFinding;
  /** compact = context panel; comfortable = fullscreen report. */
  density?: "compact" | "comfortable";
  index?: number;
}

function findingAsText(f: AnalysisFinding): string {
  return [
    f.title,
    "",
    f.description,
    "",
    `Fix: ${f.recommendation}`,
    f.suggestion ? `Replace: "${f.suggestion.from}" → "${f.suggestion.to}"` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function FindingItem({ finding, density = "compact", index }: Props) {
  const [copied, setCopied] = useState(false);
  const severity = SEVERITY_META[finding.severity];
  const source = finding.source ? SOURCE_META[finding.source] : null;
  const level = LEVEL_LABEL[finding.level];
  const actionable = finding.severity !== "pass";
  const roomy = density === "comfortable";

  const handleCopy = async () => {
    if (await copyText(findingAsText(finding))) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <article className={cn("group flex items-start", roomy ? "gap-4" : "gap-2.5")}>
      {index !== undefined ? (
        <span
          className={cn(
            "flex shrink-0 items-center justify-center rounded-full font-semibold tabular-nums",
            roomy ? "mt-0.5 size-7 text-sm" : "mt-0.5 size-5 text-3xs",
            severity.tone === "danger" && "bg-danger-bg text-danger-fg",
            severity.tone === "warning" && "bg-warning-bg text-warning-fg",
            severity.tone === "success" && "bg-success-bg text-success-fg",
            severity.tone === "neutral" && "bg-neutral-bg text-neutral-fg"
          )}
        >
          {index}
        </span>
      ) : (
        <span
          aria-hidden
          className={cn("mt-1.5 size-2 shrink-0 rounded-full", severity.dot)}
        />
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <h4
            className={cn(
              "min-w-0 flex-1 font-semibold leading-snug text-body-text",
              roomy ? "text-lg" : "text-sm"
            )}
          >
            {finding.title}
          </h4>
          {actionable && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  colorScheme="neutral"
                  size="icon-xs"
                  onClick={handleCopy}
                  aria-label={copied ? "Copied" : "Copy fix"}
                  className={cn(
                    "shrink-0 transition-opacity",
                    !roomy && "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  )}
                >
                  <Icon path={copied ? mdiCheck : mdiContentCopy} className="size-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{copied ? "Copied" : "Copy fix"}</TooltipContent>
            </Tooltip>
          )}
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-1">
          <Badge colorScheme={severity.tone} size="sm">
            {severity.label}
          </Badge>
          {source && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge colorScheme={source.tone} size="sm" variant="default" className="cursor-help">
                  {source.label}
                </Badge>
              </TooltipTrigger>
              <TooltipContent className="max-w-64">{source.tooltip}</TooltipContent>
            </Tooltip>
          )}
          {level && (
            <Badge colorScheme="neutral" size="sm">
              {level}
            </Badge>
          )}
          {actionable && finding.scoreImpact > 0 && (
            <span className="text-2xs text-subtle-text">+{finding.scoreImpact} pts</span>
          )}
        </div>

        <p className={cn("mt-1.5 leading-relaxed text-subtle-text", roomy ? "text-md" : "text-xs")}>
          {finding.description}
        </p>

        {actionable && (
          <div
            className={cn(
              "mt-2 rounded-md border-l-2 border-primary bg-subtle-bg",
              roomy ? "px-4 py-3" : "px-2.5 py-1.5"
            )}
          >
            {roomy && (
              <div className="text-2xs font-semibold uppercase tracking-wide text-subtle-text">
                Recommendation
              </div>
            )}
            <p className={cn("leading-relaxed text-body-text", roomy ? "mt-1 text-md" : "text-xs")}>
              {finding.recommendation}
            </p>
          </div>
        )}

        {finding.suggestion && (
          <div
            className={cn("mt-2 rounded-md bg-success-bg", roomy ? "px-4 py-3" : "px-2.5 py-1.5")}
          >
            <div className="text-2xs font-semibold uppercase tracking-wide text-success-fg">
              Suggested rewrite
            </div>
            <div className={cn("mt-1 space-y-0.5", roomy ? "text-md" : "text-xs")}>
              <p className="text-subtle-text line-through">{finding.suggestion.from}</p>
              <p className="font-medium text-body-text">{finding.suggestion.to}</p>
            </div>
            {finding.suggestion.rationale && (
              <p className="mt-1 text-xs text-success-fg">{finding.suggestion.rationale}</p>
            )}
          </div>
        )}

        {finding.samples && finding.samples.length > 0 && (
          <ul className="mt-2 space-y-1">
            {finding.samples.map((sample, i) => (
              <li
                key={i}
                className="flex items-start gap-2 rounded-sm bg-neutral-bg px-2 py-1"
              >
                <span className="mt-px shrink-0 text-3xs font-semibold uppercase tracking-wide text-subtle-text">
                  {sample.kind}
                </span>
                <span
                  className={cn(
                    "min-w-0 flex-1 font-mono text-body-text",
                    roomy ? "text-sm" : "truncate text-2xs"
                  )}
                  title={sample.value}
                >
                  {sample.value}
                </span>
              </li>
            ))}
          </ul>
        )}

        {roomy && finding.evidence?.value && !finding.samples?.length && (
          <p className="mt-2 truncate rounded-sm bg-neutral-bg px-2 py-1 font-mono text-sm text-subtle-text">
            {finding.evidence.source}: {finding.evidence.value.slice(0, 160)}
          </p>
        )}
      </div>
    </article>
  );
}
