"use client";

import { Progress } from "@/src/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/src/components/ui/tooltip";
import { cn } from "@/src/lib/utils";
import type { CategoryResult } from "@/src/types/analysis";
import { CATEGORY_HELP, categoryTone, type Tone } from "./meta";

const INDICATOR: Record<Tone, string> = {
  success: "[&_[data-slot=progress-indicator]]:bg-success",
  warning: "[&_[data-slot=progress-indicator]]:bg-warning",
  danger: "[&_[data-slot=progress-indicator]]:bg-danger",
  neutral: "[&_[data-slot=progress-indicator]]:bg-neutral",
  primary: "",
};

const VALUE_TEXT: Record<Tone, string> = {
  success: "text-success-fg",
  warning: "text-warning-fg",
  danger: "text-danger-fg",
  neutral: "text-subtle-text",
  primary: "text-primary-fg",
};

interface Props {
  categories: CategoryResult[];
  onSelect?: (category: CategoryResult["category"]) => void;
  className?: string;
}

/** One row per category: label, weighted progress bar, score. */
export function CategoryBreakdown({ categories, onSelect, className }: Props) {
  return (
    <ul className={cn("flex flex-col gap-1", className)}>
      {categories.map((cat) => {
        const evaluated = cat.status === "evaluated";
        const tone = categoryTone(cat.score, cat.maxScore, evaluated);
        const pct = cat.maxScore > 0 ? Math.round((cat.score / cat.maxScore) * 100) : 0;
        const Row = onSelect ? "button" : "div";
        return (
          <li key={cat.category}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Row
                  {...(onSelect
                    ? { type: "button" as const, onClick: () => onSelect(cat.category) }
                    : {})}
                  className={cn(
                    "grid w-full grid-cols-[minmax(0,7.5rem)_1fr_2.75rem] items-center gap-2 rounded-sm px-1 py-1 text-left",
                    onSelect && "cursor-pointer hover:bg-neutral-bg focus-visible:outline-2 focus-visible:outline-ring"
                  )}
                >
                  <span className="truncate text-xs font-medium text-body-text">{cat.label}</span>
                  {evaluated ? (
                    <Progress
                      value={Math.max(pct, cat.score > 0 ? 3 : 0)}
                      className={cn("h-1.5", INDICATOR[tone])}
                      aria-label={`${cat.label}: ${cat.score} of ${cat.maxScore}`}
                    />
                  ) : (
                    <div
                      className="h-1.5 rounded-full bg-neutral-bg"
                      style={{
                        backgroundImage:
                          "repeating-linear-gradient(45deg, var(--color-blackAlpha-200) 0 3px, transparent 3px 6px)",
                      }}
                      aria-label={`${cat.label}: not enough content`}
                    />
                  )}
                  <span
                    className={cn("text-right text-xs font-semibold tabular-nums", VALUE_TEXT[tone])}
                  >
                    {evaluated ? `${cat.score}/${cat.maxScore}` : "N/A"}
                  </span>
                </Row>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-64">
                {CATEGORY_HELP[cat.category]}
              </TooltipContent>
            </Tooltip>
          </li>
        );
      })}
    </ul>
  );
}
