"use client";

import type { PagesContext } from "@sitecore-marketplace-sdk/client";
import { mdiChevronDown, mdiHelpCircleOutline, mdiRefresh } from "@mdi/js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/src/components/ui/alert";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/src/components/ui/collapsible";
import { EmptyStates } from "@/src/components/ui/empty-states";
import { Skeleton } from "@/src/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/src/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/src/components/ui/tooltip";
import { CategoryBreakdown } from "@/src/components/readiness/CategoryBreakdown";
import { DiagnosticNotice } from "@/src/components/readiness/DiagnosticNotice";
import { ExportMenu } from "@/src/components/readiness/ExportMenu";
import { FindingItem } from "@/src/components/readiness/FindingItem";
import { HelpDialog } from "@/src/components/readiness/HelpDialog";
import { HostStates } from "@/src/components/readiness/HostStates";
import { CATEGORY_HELP, byPriority, categoryTone, isActionable } from "@/src/components/readiness/meta";
import { ScoreSummary } from "@/src/components/readiness/ScoreSummary";
import { analyzeHtml } from "@/src/lib/analysis";
import { Icon } from "@/src/lib/icon";
import { fetchPageHtml, loadSitecoreContextId } from "@/src/lib/sitecore";
import { cn } from "@/src/lib/utils";
import { useMarketplaceClient } from "@/src/utils/hooks/useMarketplaceClient";
import type { AnalysisCategory, AnalysisFinding, AnalysisResult, CategoryResult } from "@/src/types/analysis";

type FindingTab = "fix" | "info" | "pass";

const TAB_FILTER: Record<FindingTab, (f: AnalysisFinding) => boolean> = {
  fix: isActionable,
  info: (f) => f.severity === "info",
  pass: (f) => f.severity === "pass",
};

/** Wait for Page Builder to settle after a page switch before fetching HTML. */
const SETTLE_MS = 500;

interface CurrentPage {
  id: string;
  name: string;
  path?: string;
  language: string;
}

function toCurrentPage(ctx: PagesContext | undefined): CurrentPage | null {
  const info = ctx?.pageInfo;
  const id = info?.id;
  if (!id) return null;
  return {
    id,
    name: info.displayName || info.name || "Untitled page",
    path: info.path,
    // Agent API requires a language; fall back to the site default.
    language: info.language || ctx?.siteInfo?.language || "en",
  };
}

export default function AnswerReadinessPanel() {
  const { client, status, error: clientError, retry } = useMarketplaceClient();

  const [page, setPage] = useState<CurrentPage | null>(null);
  const [contextError, setContextError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [resultKey, setResultKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [edited, setEdited] = useState(false);
  const [previousScore, setPreviousScore] = useState<number | null>(null);
  const [tab, setTab] = useState<FindingTab>("fix");
  const [openCategories, setOpenCategories] = useState<Set<AnalysisCategory>>(new Set());
  const [helpOpen, setHelpOpen] = useState(false);
  const [contextReady, setContextReady] = useState(false);

  const contextIdRef = useRef<string | null>(null);
  const pageRef = useRef<CurrentPage | null>(null);
  const requestRef = useRef(0);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastScoreRef = useRef(new Map<string, number>());
  const categoryRefs = useRef(new Map<AnalysisCategory, HTMLElement>());

  const pageKey = page ? `${page.id}:${page.language}` : null;
  const isCurrent = result !== null && resultKey === pageKey;

  const analyze = useCallback(async () => {
    const current = pageRef.current;
    const contextId = contextIdRef.current;
    if (!client || !current || !contextId) return;

    const requestId = ++requestRef.current;
    const key = `${current.id}:${current.language}`;
    setLoading(true);
    setMessage(null);

    try {
      const html = await fetchPageHtml(client, {
        pageId: current.id,
        language: current.language,
        sitecoreContextId: contextId,
      });
      if (requestId !== requestRef.current) return;

      const next = analyzeHtml(html, { pageId: current.id, language: current.language });
      setPreviousScore(lastScoreRef.current.get(key) ?? null);
      if (next.score !== null) lastScoreRef.current.set(key, next.score);

      setResult(next);
      setResultKey(key);
      setEdited(false);
      setOpenCategories(
        new Set(next.categories.filter((c) => c.findings.some(isActionable)).map((c) => c.category))
      );
    } catch (e) {
      if (requestId !== requestRef.current) return;
      setMessage(e instanceof Error ? e.message : "Analysis failed.");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [client]);

  // Subscribe to Page Builder context and content-change events.
  useEffect(() => {
    if (!client) return;
    let cancelled = false;
    const requests = requestRef;
    let unsubscribeContext: (() => void) | undefined;
    const unsubscribers: Array<() => void> = [];

    const handleContext = (ctx: PagesContext | undefined) => {
      const next = toCurrentPage(ctx);
      if (!next || cancelled) return;
      const prev = pageRef.current;
      pageRef.current = next;
      setPage(next);
      if (prev && prev.id === next.id && prev.language === next.language) return;

      // Page or language switched: drop the old result and re-analyze once settled.
      requestRef.current++;
      setResult(null);
      setResultKey(null);
      setMessage(null);
      setLoading(false);
      setEdited(false);
      setTab("fix");
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      settleTimerRef.current = setTimeout(() => void analyze(), SETTLE_MS);
    };

    const markEdited = () => {
      if (!cancelled && pageRef.current) setEdited(true);
    };

    (async () => {
      try {
        contextIdRef.current = await loadSitecoreContextId(client);
        if (cancelled) return;
        setContextReady(true);
        const res = await client.query("pages.context", {
          subscribe: true,
          onSuccess: handleContext,
        });
        unsubscribeContext = res.unsubscribe;
        handleContext(res.data);

        unsubscribers.push(
          client.subscribe("pages.content.fieldsUpdated", { onData: markEdited }),
          client.subscribe("pages.content.layoutUpdated", { onData: markEdited })
        );
      } catch (e) {
        if (!cancelled) setContextError(e instanceof Error ? e.message : "Could not read the page context.");
      }
    })();

    return () => {
      cancelled = true;
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      unsubscribeContext?.();
      unsubscribers.forEach((u) => u());
      requests.current++;
    };
  }, [client, analyze]);

  // "R" re-runs the analysis.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "r" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      if (loading) return;
      e.preventDefault();
      void analyze();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [loading, analyze]);

  const jumpToCategory = useCallback(
    (category: AnalysisCategory) => {
      if (!result) return;
      const cat = result.categories.find((c) => c.category === category);
      const firstTab: FindingTab =
        cat?.findings.some(isActionable) ? "fix" : cat?.findings.some((f) => f.severity === "info") ? "info" : "pass";
      setTab(firstTab);
      setOpenCategories((prev) => new Set(prev).add(category));
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          categoryRefs.current.get(category)?.scrollIntoView({ behavior: "smooth", block: "start" })
        )
      );
    },
    [result]
  );

  const counts = useMemo(() => {
    const f = result?.findings ?? [];
    return {
      fix: f.filter(TAB_FILTER.fix).length,
      info: f.filter(TAB_FILTER.info).length,
      pass: f.filter(TAB_FILTER.pass).length,
    };
  }, [result]);

  if (status !== "ready") {
    return <HostStates status={status} error={clientError} onRetry={retry} surface="Page Builder context panel" />;
  }

  const canAnalyze = Boolean(page && contextReady && !loading);

  return (
    <div className="flex h-screen min-h-0 flex-col bg-body-bg">
      {/* Header */}
      <header className="z-10 flex shrink-0 items-start gap-2 border-b border-border-color px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-3xs font-semibold uppercase tracking-wider text-subtle-text">
              Answer readiness
            </span>
            <Badge colorScheme="primary" size="sm">
              AEO / GEO
            </Badge>
          </div>
          <h1 className="mt-0.5 truncate text-md font-semibold text-body-text" title={page?.name}>
            {page?.name ?? "No page selected"}
          </h1>
          {page?.path && (
            <p className="truncate text-2xs text-subtle-text" title={page.path}>
              {page.path} · {page.language}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                colorScheme="neutral"
                size="icon-sm"
                onClick={() => setHelpOpen(true)}
                aria-label="How this score is calculated"
              >
                <Icon path={mdiHelpCircleOutline} className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>How the score works</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                colorScheme="neutral"
                size="icon-sm"
                onClick={() => void analyze()}
                disabled={!canAnalyze}
                aria-label="Re-analyze page"
              >
                <Icon path={mdiRefresh} className={cn("size-4", loading && "animate-spin")} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Re-analyze (R)</TooltipContent>
          </Tooltip>
          {isCurrent && page && (
            <ExportMenu
              result={result}
              subject={{ name: page.name, path: page.path, language: page.language }}
            />
          )}
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-4 p-4">
          {contextError && (
            <Alert variant="danger">
              <AlertDescription>{contextError}</AlertDescription>
            </Alert>
          )}

          {!page && !contextError && (
            <EmptyStates
              variant="no-search-results"
              title="Waiting for Page Builder"
              description="Open a page in Page Builder to analyze its answer readiness."
              actions={null}
            />
          )}

          {page && loading && !isCurrent && <PanelSkeleton />}

          {message && (
            <Alert variant="danger">
              <AlertDescription className="flex flex-col items-start gap-2">
                <span>{message}</span>
                <Button variant="outline" colorScheme="neutral" size="xs" onClick={() => void analyze()}>
                  Retry
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {isCurrent && edited && (
            <Alert variant="primary">
              <AlertDescription className="flex items-center justify-between gap-2">
                <span>Page edited since this analysis. Results reflect the last saved HTML.</span>
                <Button variant="outline" colorScheme="primary" size="xs" onClick={() => void analyze()}>
                  Re-run
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {isCurrent && result.mode === "diagnostic" && (
            <DiagnosticNotice result={result} onReanalyze={() => void analyze()} loading={loading} />
          )}

          {isCurrent && result.mode === "scored" && (
            <>
              <section aria-label="Score" className="flex flex-col gap-3">
                <ScoreSummary result={result} previousScore={previousScore} />
                <CategoryBreakdown categories={result.categories} onSelect={jumpToCategory} />
              </section>

              <Tabs value={tab} onValueChange={(v) => setTab(v as FindingTab)} className="gap-3">
                <TabsList variant="soft-rounded" className="w-full justify-start">
                  <TabsTrigger value="fix" variant="soft-rounded" className="h-8 px-3 text-sm">
                    To fix <TabCount n={counts.fix} tone={counts.fix ? "warning" : "neutral"} />
                  </TabsTrigger>
                  <TabsTrigger value="info" variant="soft-rounded" className="h-8 px-3 text-sm">
                    Info <TabCount n={counts.info} />
                  </TabsTrigger>
                  <TabsTrigger value="pass" variant="soft-rounded" className="h-8 px-3 text-sm">
                    Passed <TabCount n={counts.pass} tone="success" />
                  </TabsTrigger>
                </TabsList>

                {(Object.keys(TAB_FILTER) as FindingTab[]).map((key) => (
                  <TabsContent key={key} value={key} className="flex flex-col gap-3">
                    {key === "fix" && <TopFixes result={result} onSelect={jumpToCategory} />}
                    <CategorySections
                      categories={result.categories}
                      filter={TAB_FILTER[key]}
                      open={openCategories}
                      onOpenChange={(cat, isOpen) =>
                        setOpenCategories((prev) => {
                          const next = new Set(prev);
                          if (isOpen) next.add(cat);
                          else next.delete(cat);
                          return next;
                        })
                      }
                      registerRef={(cat, el) => {
                        if (el) categoryRefs.current.set(cat, el);
                        else categoryRefs.current.delete(cat);
                      }}
                      emptyLabel={
                        key === "fix"
                          ? "Nothing to fix — every check passed or is informational."
                          : key === "info"
                            ? "No informational findings."
                            : "No checks passed yet."
                      }
                    />
                  </TabsContent>
                ))}
              </Tabs>

              <p className="text-3xs text-subtle-text">
                Analyzed {new Date(result.analyzedAt).toLocaleTimeString()} from rendered HTML.
              </p>
            </>
          )}
        </div>
      </main>

      <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} result={isCurrent ? result : null} />
    </div>
  );
}

function TabCount({ n, tone = "neutral" }: { n: number; tone?: "neutral" | "warning" | "success" }) {
  return (
    <Badge colorScheme={tone} size="sm" className="ml-1 min-w-5 justify-center tabular-nums">
      {n}
    </Badge>
  );
}

function TopFixes({
  result,
  onSelect,
}: {
  result: AnalysisResult;
  onSelect: (category: AnalysisCategory) => void;
}) {
  const all = result.findings.filter(isActionable).sort(byPriority);
  const top = all.slice(0, 3);
  if (top.length === 0) return null;

  return (
    <section className="rounded-md border border-border-color p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-2xs font-semibold uppercase tracking-wide text-subtle-text">Fix these first</h2>
        <span className="text-3xs text-subtle-text">
          {top.length} of {all.length}
        </span>
      </div>
      <ol className="mt-2 flex flex-col gap-1">
        {top.map((f, i) => (
          <li key={f.id}>
            <button
              type="button"
              onClick={() => onSelect(f.category)}
              className="flex w-full items-start gap-2 rounded-sm p-1.5 text-left hover:bg-neutral-bg focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span
                className={cn(
                  "mt-px flex size-4 shrink-0 items-center justify-center rounded-full text-3xs font-bold",
                  f.severity === "error" ? "bg-danger-bg text-danger-fg" : "bg-warning-bg text-warning-fg"
                )}
              >
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-body-text">{f.title}</span>
                <span className="mt-0.5 line-clamp-2 block text-2xs text-subtle-text">{f.recommendation}</span>
              </span>
              <Badge colorScheme="neutral" size="sm" className="shrink-0">
                +{f.scoreImpact}
              </Badge>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

function CategorySections({
  categories,
  filter,
  open,
  onOpenChange,
  registerRef,
  emptyLabel,
}: {
  categories: CategoryResult[];
  filter: (f: AnalysisFinding) => boolean;
  open: Set<AnalysisCategory>;
  onOpenChange: (category: AnalysisCategory, open: boolean) => void;
  registerRef: (category: AnalysisCategory, el: HTMLElement | null) => void;
  emptyLabel: string;
}) {
  const visible = categories
    .map((cat) => ({ cat, findings: cat.findings.filter(filter).sort(byPriority) }))
    .filter(({ findings }) => findings.length > 0);

  if (visible.length === 0) {
    return <p className="rounded-md bg-subtle-bg px-3 py-4 text-center text-xs text-subtle-text">{emptyLabel}</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      {visible.map(({ cat, findings }) => {
        const evaluated = cat.status === "evaluated";
        const tone = categoryTone(cat.score, cat.maxScore, evaluated);
        const isOpen = open.has(cat.category);
        return (
          <Collapsible
            key={cat.category}
            open={isOpen}
            onOpenChange={(o) => onOpenChange(cat.category, o)}
            ref={(el: HTMLDivElement | null) => registerRef(cat.category, el)}
            className="scroll-mt-2 rounded-md border border-border-color"
          >
            <CollapsibleTrigger className="flex w-full items-center gap-2 rounded-md px-3 py-2.5 text-left hover:bg-neutral-bg focus-visible:outline-2 focus-visible:outline-ring">
              <span className="min-w-0 flex-1 truncate text-xs font-semibold text-body-text">{cat.label}</span>
              <span className="text-3xs text-subtle-text">{findings.length}</span>
              <Badge colorScheme={tone} size="sm" className="tabular-nums">
                {evaluated ? `${cat.score}/${cat.maxScore}` : "N/A"}
              </Badge>
              <Icon
                path={mdiChevronDown}
                className={cn("size-4 shrink-0 text-subtle-text transition-transform", isOpen && "rotate-180")}
              />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <p className="border-t border-border-color bg-subtle-bg px-3 py-2 text-2xs text-subtle-text">
                {CATEGORY_HELP[cat.category]}
              </p>
              <ul className="divide-y divide-border-color border-t border-border-color">
                {findings.map((f) => (
                  <li key={f.id} className="px-3 py-3">
                    <FindingItem finding={f} density="compact" />
                  </li>
                ))}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        );
      })}
    </div>
  );
}

function PanelSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Analyzing page">
      <div className="flex items-center gap-4">
        <Skeleton className="size-[72px] rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      {Array.from({ length: 7 }).map((_, i) => (
        <Skeleton key={i} className="h-3 w-full" />
      ))}
    </div>
  );
}
