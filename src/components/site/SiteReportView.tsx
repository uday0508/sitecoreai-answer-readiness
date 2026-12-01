"use client";

import { mdiChevronLeft, mdiChevronRight, mdiHelpCircleOutline } from "@mdi/js";
import { useEffect, useMemo } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/src/components/ui/alert";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card } from "@/src/components/ui/card";
import { Kbd } from "@/src/components/ui/kbd";
import { Progress } from "@/src/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/src/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/src/components/ui/tooltip";
import { DiagnosticNotice } from "@/src/components/readiness/DiagnosticNotice";
import { ExportMenu } from "@/src/components/readiness/ExportMenu";
import { FindingItem } from "@/src/components/readiness/FindingItem";
import {
  CATEGORY_HELP,
  byPriority,
  categoryTone,
  isActionable,
  readinessBand,
  type Tone,
} from "@/src/components/readiness/meta";
import { ScoreDelta, ScoreRing } from "@/src/components/readiness/ScoreSummary";
import { Icon } from "@/src/lib/icon";
import { cn } from "@/src/lib/utils";
import type { CategoryResult } from "@/src/types/analysis";
import type { NormalizedPage } from "./SitePageTree";
import type { PageReport } from "./types";

interface Props {
  report: PageReport;
  siteAverage: number | null;
  flatPages: NormalizedPage[];
  currentIndex: number;
  onPrev: () => void;
  onNext: () => void;
  onSelectPage: (page: NormalizedPage) => void;
  onOpenHelp: () => void;
}

const INDICATOR: Record<Tone, string> = {
  success: "[&_[data-slot=progress-indicator]]:bg-success",
  warning: "[&_[data-slot=progress-indicator]]:bg-warning",
  danger: "[&_[data-slot=progress-indicator]]:bg-danger",
  neutral: "[&_[data-slot=progress-indicator]]:bg-neutral",
  primary: "",
};

export default function SiteReportView({
  report,
  siteAverage,
  flatPages,
  currentIndex,
  onPrev,
  onNext,
  onSelectPage,
  onOpenHelp,
}: Props) {
  const { page, result, language } = report;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      if (e.key === "[") {
        e.preventDefault();
        onPrev();
      } else if (e.key === "]") {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onPrev, onNext]);

  const breadcrumb = useMemo(() => {
    const byPath = new Map(flatPages.map((p) => [p.path, p]));
    const crumbs: NormalizedPage[] = [];
    let current = page.path;
    while (current) {
      const found = byPath.get(current);
      if (found) crumbs.unshift(found);
      const idx = current.lastIndexOf("/");
      if (idx <= 0) break;
      current = current.slice(0, idx);
    }
    return crumbs;
  }, [page.path, flatPages]);

  const actionable = result.findings.filter(isActionable).sort(byPriority);
  const info = result.findings.filter((f) => f.severity === "info");
  const passed = result.findings.filter((f) => f.severity === "pass");
  const critical = result.findings.filter((f) => f.severity === "error").length;
  const band = readinessBand(result.score);
  const delta = siteAverage !== null && result.score !== null ? result.score - siteAverage : null;
  const topAction = actionable[0];

  return (
    <div className="mx-auto w-full max-w-6xl px-8 pb-16">
      {/* Sticky toolbar */}
      <div className="sticky top-0 z-10 -mx-8 flex items-center justify-between gap-4 border-b border-border-color bg-body-bg/95 px-8 py-3 backdrop-blur">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-sm text-subtle-text">
          {breadcrumb.map((crumb, i) => (
            <span key={crumb.path} className="flex min-w-0 items-center gap-1">
              {i > 0 && <Icon path={mdiChevronRight} className="size-4 shrink-0" />}
              {i === breadcrumb.length - 1 ? (
                <span aria-current="page" className="truncate font-medium text-body-text">
                  {crumb.name}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectPage(crumb)}
                  className="truncate hover:text-body-text hover:underline"
                >
                  {crumb.name}
                </button>
              )}
            </span>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" colorScheme="neutral" size="icon-sm" onClick={onOpenHelp} aria-label="How this score is calculated">
                <Icon path={mdiHelpCircleOutline} className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>How the score works</TooltipContent>
          </Tooltip>
          <ExportMenu
            result={result}
            subject={{ name: page.name, path: page.path, language, siteAverage }}
          />
          <span className="mx-2 h-5 w-px bg-border-color" aria-hidden />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                colorScheme="neutral"
                size="icon-sm"
                onClick={onPrev}
                disabled={currentIndex <= 0}
                aria-label="Previous page"
              >
                <Icon path={mdiChevronLeft} className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              Previous page <Kbd>[</Kbd>
            </TooltipContent>
          </Tooltip>
          <span className="px-1 text-xs tabular-nums text-subtle-text">
            {currentIndex + 1} / {flatPages.length}
          </span>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                colorScheme="neutral"
                size="icon-sm"
                onClick={onNext}
                disabled={currentIndex >= flatPages.length - 1}
                aria-label="Next page"
              >
                <Icon path={mdiChevronRight} className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              Next page <Kbd>]</Kbd>
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Hero */}
      <Card style="outline" padding="lg" className="mt-6 gap-5 hover:shadow-none">
        <div className="flex items-start gap-6">
          <ScoreRing score={result.score} size={96} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-3xl font-semibold text-body-text">{page.name}</h2>
            <p className="mt-1 truncate text-sm text-subtle-text">{page.path}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge colorScheme={band.tone} size="lg">
                {band.label}
              </Badge>
              <ScoreDelta delta={delta} suffix="vs site avg" />
              <Badge colorScheme={actionable.length ? "warning" : "success"} size="lg">
                {actionable.length} issue{actionable.length === 1 ? "" : "s"}
              </Badge>
              {critical > 0 && (
                <Badge colorScheme="danger" size="lg">
                  {critical} critical
                </Badge>
              )}
              <Badge colorScheme="neutral" size="lg">
                {language}
              </Badge>
            </div>
            <p className="mt-3 text-xs text-subtle-text">
              {result.source.wordCount} words · {result.source.headingCount} headings ·{" "}
              {result.source.paragraphCount} paragraphs · analyzed{" "}
              {new Date(result.analyzedAt).toLocaleTimeString()}
            </p>
          </div>
        </div>

        {result.mode === "scored" && topAction && (
          <Alert variant="warning">
            <AlertTitle>Start here: {topAction.title}</AlertTitle>
            <AlertDescription>{topAction.recommendation}</AlertDescription>
          </Alert>
        )}
      </Card>

      {result.mode === "diagnostic" ? (
        <div className="mt-6 max-w-3xl">
          <DiagnosticNotice result={result} density="comfortable" />
        </div>
      ) : (
        <>
          <section className="mt-8" aria-labelledby="breakdown-heading">
            <div className="flex items-baseline justify-between">
              <h3 id="breakdown-heading" className="text-xs font-semibold uppercase tracking-wide text-subtle-text">
                Category breakdown
              </h3>
              <span className="text-xs text-subtle-text">7 categories · 100 points</span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {result.categories.map((cat) => (
                <CategoryTile key={cat.category} category={cat} />
              ))}
            </div>
          </section>

          <section className="mt-8">
            <Tabs defaultValue={actionable.length ? "fix" : "pass"} className="gap-4">
              <TabsList>
                <TabsTrigger value="fix">To fix · {actionable.length}</TabsTrigger>
                <TabsTrigger value="info">Info · {info.length}</TabsTrigger>
                <TabsTrigger value="pass">Passed · {passed.length}</TabsTrigger>
              </TabsList>
              <TabsContent value="fix" className="flex flex-col gap-3">
                {actionable.length === 0 ? (
                  <EmptyNote>Nothing to fix on this page.</EmptyNote>
                ) : (
                  actionable.map((f, i) => (
                    <Card key={f.id} style="outline" padding="md" className="hover:shadow-none">
                      <FindingItem finding={f} index={i + 1} density="comfortable" />
                    </Card>
                  ))
                )}
              </TabsContent>
              <TabsContent value="info" className="flex flex-col gap-3">
                {info.length === 0 ? (
                  <EmptyNote>No informational findings.</EmptyNote>
                ) : (
                  info.map((f) => (
                    <Card key={f.id} style="outline" padding="md" className="hover:shadow-none">
                      <FindingItem finding={f} density="comfortable" />
                    </Card>
                  ))
                )}
              </TabsContent>
              <TabsContent value="pass">
                {passed.length === 0 ? (
                  <EmptyNote>No checks passed yet.</EmptyNote>
                ) : (
                  <Card style="outline" padding="sm" className="gap-0 hover:shadow-none">
                    <ul className="divide-y divide-border-color">
                      {passed.map((f) => (
                        <li key={f.id} className="px-2 py-3">
                          <FindingItem finding={f} density="compact" />
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}
              </TabsContent>
            </Tabs>
          </section>
        </>
      )}
    </div>
  );
}

function EmptyNote({ children }: { children: React.ReactNode }) {
  return <p className="rounded-md bg-subtle-bg px-4 py-6 text-center text-sm text-subtle-text">{children}</p>;
}

function CategoryTile({ category }: { category: CategoryResult }) {
  const evaluated = category.status === "evaluated";
  const tone = categoryTone(category.score, category.maxScore, evaluated);
  const pct = category.maxScore > 0 ? Math.round((category.score / category.maxScore) * 100) : 0;
  const issues = category.findings.filter(isActionable).length;
  const infos = category.findings.filter((f) => f.severity === "info").length;

  const status = !evaluated
    ? "Not enough content"
    : category.score === category.maxScore
      ? "All checks passed"
      : category.score === 0
        ? "Nothing detected"
        : issues > 0
          ? `${issues} to fix`
          : infos > 0
            ? `${infos} suggestion${infos === 1 ? "" : "s"} in Info`
            : "Partial credit";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Card style="outline" padding="sm" className="cursor-default gap-3 hover:shadow-none" tabIndex={0}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold text-body-text">{category.label}</span>
            <Badge colorScheme={tone} size="sm" className="tabular-nums">
              {evaluated ? `${category.score}/${category.maxScore}` : "N/A"}
            </Badge>
          </div>
          <Progress
            value={evaluated ? Math.max(pct, category.score > 0 ? 3 : 0) : 0}
            className={cn("h-1.5", INDICATOR[tone])}
            aria-label={`${category.label}: ${category.score} of ${category.maxScore}`}
          />
          <span
            className={cn(
              "text-2xs font-medium",
              tone === "success" && "text-success-fg",
              tone === "warning" && "text-warning-fg",
              tone === "danger" && "text-danger-fg",
              tone === "neutral" && "text-subtle-text"
            )}
          >
            {status}
          </span>
        </Card>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-72">
        {CATEGORY_HELP[category.category]}
      </TooltipContent>
    </Tooltip>
  );
}
