"use client";

import type { ClientSDK } from "@sitecore-marketplace-sdk/client";
import { mdiClose, mdiHelpCircleOutline, mdiMagnify, mdiPlay } from "@mdi/js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/src/components/ui/alert";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card } from "@/src/components/ui/card";
import { EmptyStates } from "@/src/components/ui/empty-states";
import { ErrorStates } from "@/src/components/ui/error-states";
import { Input } from "@/src/components/ui/input";
import { Progress } from "@/src/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/src/components/ui/select";
import { Skeleton } from "@/src/components/ui/skeleton";
import { Spinner } from "@/src/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/src/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/src/components/ui/tooltip";
import { HelpDialog } from "@/src/components/readiness/HelpDialog";
import { HostStates } from "@/src/components/readiness/HostStates";
import { readinessBand } from "@/src/components/readiness/meta";
import { analyzeHtml } from "@/src/lib/analysis";
import { Icon } from "@/src/lib/icon";
import { fetchPageHtml, formatGuid, loadSitecoreContextId, unwrap } from "@/src/lib/sitecore";
import { cn } from "@/src/lib/utils";
import { useMarketplaceClient } from "@/src/utils/hooks/useMarketplaceClient";
import type { AnalysisResult } from "@/src/types/analysis";
import SitePageTree, { type NormalizedPage } from "./SitePageTree";
import SiteReportView from "./SiteReportView";
import type { PageReport, PageScoreEntry } from "./types";

interface SiteOption {
  id: string;
  name: string;
  displayName: string;
  languages: string[];
}

/** Item paths under these folders are content data, not navigable pages. */
const EXCLUDED_PATH_SEGMENTS = ["/Data/", "/Settings/", "/Presentation/", "/Templates/", "/Media/", "/System/"];
/** Parallel HTML fetches during "Analyze all" — gentle on the Agent API. */
const BATCH_CONCURRENCY = 3;

function isNavigationPage(path: string): boolean {
  const normalized = path.endsWith("/") ? path : `${path}/`;
  return !EXCLUDED_PATH_SEGMENTS.some((seg) => normalized.includes(seg));
}

function sortLanguages(langs: string[]): string[] {
  return [...new Set(langs)].sort((a, b) => {
    if (a.toLowerCase() === "en") return -1;
    if (b.toLowerCase() === "en") return 1;
    return a.localeCompare(b);
  });
}

function toEntry(result: AnalysisResult): PageScoreEntry {
  return {
    score: result.score,
    mode: result.mode,
    criticalCount: result.findings.filter((f) => f.severity === "error").length,
    issueCount: result.findings.filter((f) => f.severity === "error" || f.severity === "warning").length,
  };
}

function buildPageTree(pages: NormalizedPage[]): NormalizedPage | null {
  if (pages.length === 0) return null;
  const sorted = [...pages].sort((a, b) => a.path.localeCompare(b.path));
  const lookup = new Map<string, NormalizedPage>();
  for (const p of sorted) lookup.set(p.path, { ...p, depth: 0, children: [] });
  const root = lookup.get(sorted[0].path)!;

  for (const p of sorted.slice(1)) {
    const node = lookup.get(p.path)!;
    let parentPath = p.path;
    let parent: NormalizedPage | undefined;
    while (parentPath.includes("/")) {
      parentPath = parentPath.slice(0, parentPath.lastIndexOf("/"));
      parent = lookup.get(parentPath);
      if (parent) break;
    }
    (parent ?? root).children.push(node);
  }

  const assignDepth = (node: NormalizedPage, depth: number) => {
    node.depth = depth;
    node.children.sort((a, b) => a.name.localeCompare(b.name));
    node.children.forEach((c) => assignDepth(c, depth + 1));
  };
  assignDepth(root, 0);
  return root;
}

async function loadSites(client: ClientSDK, sitecoreContextId: string): Promise<SiteOption[]> {
  const res = await client.query("xmc.sites.listSites", { params: { query: { sitecoreContextId } } });
  const sites = unwrap(res) ?? [];
  return sites
    .filter((s) => s.name)
    .map((s) => ({
      id: s.id ?? s.name!,
      name: s.name!,
      displayName: s.displayName || s.name!,
      languages: sortLanguages(s.supportedLanguages ?? s.languages ?? ["en"]),
    }));
}

async function loadPages(
  client: ClientSDK,
  params: { siteName: string; language: string; sitecoreContextId: string }
): Promise<NormalizedPage | null> {
  const res = await client.query("xmc.agent.sitesGetAllPagesBySite", {
    params: {
      path: { siteName: params.siteName },
      query: { language: params.language, sitecoreContextId: params.sitecoreContextId },
    },
  });
  const pages = (unwrap(res) ?? [])
    .filter((p) => p.id && p.path && isNavigationPage(p.path))
    .map((p): NormalizedPage => {
      const segments = p.path.replace(/\/$/, "").split("/").filter(Boolean);
      return {
        itemId: formatGuid(p.id),
        path: p.path,
        name: segments.at(-1) ?? "Home",
        depth: 0,
        children: [],
      };
    });
  return buildPageTree(pages);
}

export default function SiteAnalysisView() {
  const { client, status, error: clientError, retry } = useMarketplaceClient();

  const [contextId, setContextId] = useState<string | null>(null);
  const [sites, setSites] = useState<SiteOption[]>([]);
  const [siteName, setSiteName] = useState("");
  const [language, setLanguage] = useState("");
  const [bootError, setBootError] = useState<string | null>(null);

  /** Page tree for a site+language scope; loading is derived from the scope key. */
  const [loaded, setLoaded] = useState<{ key: string; tree: NormalizedPage | null; error: string | null } | null>(
    null
  );
  const [filter, setFilter] = useState("");

  const [selectedPage, setSelectedPage] = useState<NormalizedPage | null>(null);
  const [report, setReport] = useState<PageReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const [scores, setScores] = useState<Map<string, PageScoreEntry>>(new Map());
  const [helpOpen, setHelpOpen] = useState(false);
  const [batch, setBatch] = useState<{ running: boolean; done: number; total: number; failed: number }>({
    running: false,
    done: 0,
    total: 0,
    failed: 0,
  });

  const scoresRef = useRef(scores);
  useEffect(() => {
    scoresRef.current = scores;
  }, [scores]);
  const batchCancelRef = useRef(false);
  const reportRequestRef = useRef(0);

  const site = sites.find((s) => s.name === siteName) ?? null;
  const languages = site?.languages ?? [];
  const scopeKey = contextId && siteName && language ? `${siteName}:${language}` : null;
  const isCurrentScope = loaded !== null && loaded.key === scopeKey;
  const tree = isCurrentScope ? loaded.tree : null;
  const pagesError = isCurrentScope ? loaded.error : null;
  const pagesLoading = scopeKey !== null && !isCurrentScope;

  const flatPages = useMemo(() => {
    const out: NormalizedPage[] = [];
    const walk = (n: NormalizedPage) => {
      out.push(n);
      n.children.forEach(walk);
    };
    if (tree) walk(tree);
    return out;
  }, [tree]);

  const stats = useMemo(() => {
    const scored = [...scores.values()].filter((s) => s.mode === "scored" && s.score !== null);
    const values = scored.map((s) => s.score as number);
    return {
      total: flatPages.length,
      analyzed: scores.size,
      average: values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null,
      critical: scored.filter((s) => s.criticalCount > 0).length,
      below60: values.filter((v) => v < 60).length,
      distribution: {
        good: values.filter((v) => v >= 80).length,
        needsWork: values.filter((v) => v >= 60 && v < 80).length,
        gaps: values.filter((v) => v >= 35 && v < 60).length,
        notReady: values.filter((v) => v < 35).length,
      },
    };
  }, [scores, flatPages.length]);

  const priority = useMemo(
    () =>
      flatPages
        .map((page) => ({ page, entry: scores.get(page.itemId) }))
        .filter((x): x is { page: NormalizedPage; entry: PageScoreEntry } =>
          Boolean(x.entry && x.entry.mode === "scored" && x.entry.score !== null)
        )
        .sort((a, b) => (a.entry.score ?? 100) - (b.entry.score ?? 100))
        .slice(0, 15),
    [flatPages, scores]
  );

  // Bootstrap: context ID + site list.
  useEffect(() => {
    if (!client) return;
    let cancelled = false;
    (async () => {
      try {
        const ctx = await loadSitecoreContextId(client);
        const list = await loadSites(client, ctx);
        if (cancelled) return;
        if (list.length === 0) throw new Error("No sites are available in this environment.");
        setContextId(ctx);
        setSites(list);
        setSiteName(list[0].name);
        setLanguage(list[0].languages[0] ?? "en");
      } catch (e) {
        if (!cancelled) setBootError(e instanceof Error ? e.message : "Failed to load sites.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client]);

  // Load the page tree whenever the site/language scope changes.
  useEffect(() => {
    if (!client || !contextId || !scopeKey) return;
    let cancelled = false;
    const [scopeSite, scopeLanguage] = scopeKey.split(":");
    loadPages(client, { siteName: scopeSite, language: scopeLanguage, sitecoreContextId: contextId })
      .then((root) => !cancelled && setLoaded({ key: scopeKey, tree: root, error: null }))
      .catch(
        (e) =>
          !cancelled &&
          setLoaded({ key: scopeKey, tree: null, error: e instanceof Error ? e.message : "Failed to load pages." })
      );
    return () => {
      cancelled = true;
    };
  }, [client, contextId, scopeKey]);

  /** Switching site or language invalidates the selection, report, and scores. */
  const changeScope = useCallback(
    (next: { site?: string; language?: string }) => {
      batchCancelRef.current = true;
      reportRequestRef.current++;
      setSelectedPage(null);
      setReport(null);
      setReportError(null);
      setReportLoading(false);
      setScores(new Map());
      setFilter("");
      if (next.site !== undefined) {
        const nextSite = sites.find((s) => s.name === next.site);
        setSiteName(next.site);
        if (nextSite && !nextSite.languages.includes(language)) setLanguage(nextSite.languages[0] ?? "en");
      }
      if (next.language !== undefined) setLanguage(next.language);
    },
    [sites, language]
  );

  const analyzeOne = useCallback(
    async (page: NormalizedPage): Promise<AnalysisResult> => {
      if (!client || !contextId) throw new Error("Not connected to SitecoreAI.");
      const html = await fetchPageHtml(client, { pageId: page.itemId, language, sitecoreContextId: contextId });
      return analyzeHtml(html, { pageId: page.itemId, language });
    },
    [client, contextId, language]
  );

  const openPage = useCallback(
    async (page: NormalizedPage) => {
      const requestId = ++reportRequestRef.current;
      setSelectedPage(page);
      setReportLoading(true);
      setReport(null);
      setReportError(null);
      try {
        const result = await analyzeOne(page);
        if (requestId !== reportRequestRef.current) return;
        setReport({ page, result, language });
        setScores((prev) => new Map(prev).set(page.itemId, toEntry(result)));
      } catch (e) {
        if (requestId !== reportRequestRef.current) return;
        setReportError(e instanceof Error ? e.message : "Analysis failed.");
      } finally {
        if (requestId === reportRequestRef.current) setReportLoading(false);
      }
    },
    [analyzeOne, language]
  );

  const runBatch = useCallback(async () => {
    if (batch.running) return;
    const queue = flatPages.filter((p) => !scoresRef.current.has(p.itemId));
    batchCancelRef.current = false;
    setBatch({ running: true, done: 0, total: queue.length, failed: 0 });

    let cursor = 0;
    const worker = async () => {
      while (!batchCancelRef.current && cursor < queue.length) {
        const page = queue[cursor++];
        try {
          const result = await analyzeOne(page);
          if (batchCancelRef.current) return;
          setScores((prev) => new Map(prev).set(page.itemId, toEntry(result)));
        } catch {
          setBatch((b) => ({ ...b, failed: b.failed + 1 }));
        }
        setBatch((b) => ({ ...b, done: b.done + 1 }));
      }
    };
    await Promise.all(Array.from({ length: Math.min(BATCH_CONCURRENCY, queue.length) }, worker));
    setBatch((b) => ({ ...b, running: false }));
  }, [batch.running, flatPages, analyzeOne]);

  const currentIndex = selectedPage ? flatPages.findIndex((p) => p.path === selectedPage.path) : -1;
  const goPrev = useCallback(() => {
    if (currentIndex > 0) void openPage(flatPages[currentIndex - 1]);
  }, [currentIndex, flatPages, openPage]);
  const goNext = useCallback(() => {
    if (currentIndex >= 0 && currentIndex < flatPages.length - 1) void openPage(flatPages[currentIndex + 1]);
  }, [currentIndex, flatPages, openPage]);

  if (status !== "ready") {
    return <HostStates status={status} error={clientError} onRetry={retry} surface="SitecoreAI full-screen app" />;
  }

  if (bootError) {
    return (
      <div className="flex h-screen items-center justify-center p-8">
        <ErrorStates variant="generic" title="Couldn't load sites" description={bootError} actions={null} />
      </div>
    );
  }

  const unanalyzed = flatPages.length - scores.size;

  return (
    <div className="flex h-screen flex-col bg-subtle-bg">
      {/* App bar */}
      <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border-color bg-body-bg px-6 py-3">
        <div className="mr-2">
          <div className="text-3xs font-semibold uppercase tracking-wider text-subtle-text">Answer readiness</div>
          <h1 className="text-lg font-semibold leading-tight text-body-text">Site overview</h1>
        </div>

        <Select value={siteName} onValueChange={(v) => changeScope({ site: v })} disabled={sites.length === 0 || batch.running}>
          <SelectTrigger size="sm" className="min-w-44" aria-label="Site">
            <SelectValue placeholder="Select a site" />
          </SelectTrigger>
          <SelectContent>
            {sites.map((s) => (
              <SelectItem key={s.id} value={s.name}>
                {s.displayName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={language} onValueChange={(v) => changeScope({ language: v })} disabled={languages.length === 0 || batch.running}>
          <SelectTrigger size="sm" className="min-w-24" aria-label="Language">
            <SelectValue placeholder="Language" />
          </SelectTrigger>
          <SelectContent>
            {languages.map((l) => (
              <SelectItem key={l} value={l}>
                {l}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="ml-auto flex items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" colorScheme="neutral" size="icon-sm" onClick={() => setHelpOpen(true)} aria-label="How this score is calculated">
                <Icon path={mdiHelpCircleOutline} className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>How the score works</TooltipContent>
          </Tooltip>
          {batch.running ? (
            <Button variant="outline" colorScheme="neutral" size="sm" onClick={() => (batchCancelRef.current = true)}>
              <Icon path={mdiClose} className="size-4" />
              Stop
            </Button>
          ) : flatPages.length > 0 && unanalyzed === 0 ? (
            <Badge colorScheme="success" size="lg">
              All {flatPages.length} pages analyzed
            </Badge>
          ) : (
            <Button size="sm" onClick={() => void runBatch()} disabled={flatPages.length === 0}>
              <Icon path={mdiPlay} className="size-4" />
              {scores.size > 0 ? `Analyze remaining ${unanalyzed}` : "Analyze all pages"}
            </Button>
          )}
        </div>

        {batch.running && (
          <div className="flex w-full items-center gap-3" role="status" aria-live="polite">
            <Progress value={batch.total ? Math.round((batch.done / batch.total) * 100) : 0} className="h-1.5 flex-1" />
            <span className="shrink-0 text-xs tabular-nums text-subtle-text">
              {batch.done} of {batch.total}
              {batch.failed > 0 && ` · ${batch.failed} failed`}
            </span>
          </div>
        )}
      </header>

      {/* Summary */}
      {tree && <SummaryStrip stats={stats} />}

      <div className="flex min-h-0 flex-1">
        {/* Navigator */}
        <aside className="flex w-80 shrink-0 flex-col border-r border-border-color bg-body-bg">
          <Tabs defaultValue="pages" className="min-h-0 flex-1 gap-0">
            <TabsList className="w-full shrink-0 justify-start border-b border-border-color px-2">
              <TabsTrigger value="pages">Pages · {flatPages.length}</TabsTrigger>
              <TabsTrigger value="priority">Lowest scores</TabsTrigger>
            </TabsList>

            <TabsContent value="pages" className="flex min-h-0 flex-col">
              <div className="relative shrink-0 p-3">
                <Icon path={mdiMagnify} className="pointer-events-none absolute left-5.5 top-1/2 size-4 -translate-y-1/2 text-subtle-text" />
                <Input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Filter pages"
                  aria-label="Filter pages"
                  className="h-8 pl-8 text-sm"
                />
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
                {pagesLoading && (
                  <div className="flex flex-col gap-2 px-2" aria-busy="true">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <Skeleton key={i} className="h-6" style={{ marginLeft: (i % 3) * 16 }} />
                    ))}
                  </div>
                )}
                {pagesError && (
                  <Alert variant="danger" className="mx-1">
                    <AlertDescription>{pagesError}</AlertDescription>
                  </Alert>
                )}
                {tree && (
                  <SitePageTree
                    key={`${siteName}:${language}`}
                    root={tree}
                    selectedPath={selectedPage?.path ?? null}
                    scoreByPageId={scores}
                    onSelect={(p) => void openPage(p)}
                    filter={filter.trim().toLowerCase()}
                  />
                )}
              </div>
            </TabsContent>

            <TabsContent value="priority" className="min-h-0 overflow-y-auto">
              {priority.length === 0 ? (
                <p className="px-4 py-6 text-sm text-subtle-text">
                  No pages analyzed yet. Select a page or run “Analyze all pages”.
                </p>
              ) : (
                <ol className="divide-y divide-border-color">
                  {priority.map(({ page, entry }, i) => {
                    const band = readinessBand(entry.score);
                    return (
                      <li key={page.itemId}>
                        <button
                          type="button"
                          onClick={() => void openPage(page)}
                          className={cn(
                            "flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-neutral-bg focus-visible:outline-2 focus-visible:outline-ring",
                            selectedPage?.path === page.path && "bg-primary-bg"
                          )}
                        >
                          <span className="mt-0.5 w-4 shrink-0 text-right text-xs tabular-nums text-subtle-text">
                            {i + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-body-text">{page.name}</span>
                            <span className="block truncate text-2xs text-subtle-text">{page.path}</span>
                            <span className="mt-1 flex gap-1">
                              {entry.criticalCount > 0 && (
                                <Badge colorScheme="danger" size="sm">
                                  {entry.criticalCount} critical
                                </Badge>
                              )}
                              {entry.issueCount > 0 ? (
                                <Badge colorScheme="neutral" size="sm">
                                  {entry.issueCount} issues
                                </Badge>
                              ) : (
                                <Badge colorScheme="success" size="sm">
                                  no issues
                                </Badge>
                              )}
                            </span>
                          </span>
                          <span className={cn("text-lg font-bold tabular-nums", band.text)}>{entry.score}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </TabsContent>
          </Tabs>
        </aside>

        {/* Report */}
        <main className="min-h-0 flex-1 overflow-y-auto bg-body-bg">
          {!pagesLoading && !pagesError && !tree && (
            <div className="flex h-full items-center justify-center p-8">
              <EmptyStates
                variant="no-search-results"
                title="No pages in this site"
                description={`“${site?.displayName ?? siteName}” has no navigation pages in “${language}”. Publish pages in this language, or pick another site or language.`}
                actions={null}
              />
            </div>
          )}

          {tree && !selectedPage && (
            <div className="flex h-full items-center justify-center p-8">
              <EmptyStates
                variant="nothing-created"
                title="Select a page to analyze"
                description="Pick a page from the tree, or analyze every page at once to see where the site stands."
                actions={
                  <Button size="sm" onClick={() => void runBatch()} disabled={batch.running || unanalyzed === 0}>
                    Analyze all pages
                  </Button>
                }
              />
            </div>
          )}

          {reportLoading && (
            <div className="mx-auto flex max-w-6xl flex-col gap-6 px-8 py-8" aria-busy="true">
              <div className="flex items-center gap-2 text-sm text-subtle-text">
                <Spinner className="size-4" /> Analyzing {selectedPage?.name}…
              </div>
              <Skeleton className="h-40 rounded-lg" />
              <div className="grid grid-cols-4 gap-3">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-24 rounded-md" />
                ))}
              </div>
            </div>
          )}

          {!reportLoading && reportError && selectedPage && (
            <div className="flex h-full items-center justify-center p-8">
              <ErrorStates
                variant="generic"
                title={`Couldn't analyze “${selectedPage.name}”`}
                description={reportError}
                actions={
                  <Button variant="outline" colorScheme="neutral" size="sm" onClick={() => void openPage(selectedPage)}>
                    Retry
                  </Button>
                }
              />
            </div>
          )}

          {!reportLoading && report && (
            <SiteReportView
              report={report}
              siteAverage={stats.average}
              flatPages={flatPages}
              currentIndex={currentIndex}
              onPrev={goPrev}
              onNext={goNext}
              onSelectPage={(p) => void openPage(p)}
              onOpenHelp={() => setHelpOpen(true)}
            />
          )}
        </main>
      </div>

      <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} result={report?.result ?? null} />
    </div>
  );
}

interface Stats {
  total: number;
  analyzed: number;
  average: number | null;
  critical: number;
  below60: number;
  distribution: { good: number; needsWork: number; gaps: number; notReady: number };
}

function SummaryStrip({ stats }: { stats: Stats }) {
  const band = readinessBand(stats.average);
  const { good, needsWork, gaps, notReady } = stats.distribution;
  const scoredTotal = good + needsWork + gaps + notReady;
  const segments = [
    { key: "good", label: "80+", title: "Good readiness", count: good, className: "bg-success" },
    { key: "needs", label: "60–79", title: "Needs improvement", count: needsWork, className: "bg-warning" },
    { key: "gaps", label: "35–59", title: "Significant gaps", count: gaps, className: "bg-orange-500" },
    { key: "not", label: "<35", title: "Not answer-ready", count: notReady, className: "bg-danger" },
  ];

  return (
    <section aria-label="Site summary" className="grid shrink-0 grid-cols-2 gap-3 border-b border-border-color px-6 py-4 lg:grid-cols-5">
      <Metric label="Analyzed">
        <span className="tabular-nums">
          {stats.analyzed}
          <span className="text-md font-medium text-subtle-text">/{stats.total}</span>
        </span>
        <Progress
          value={stats.total ? Math.round((stats.analyzed / stats.total) * 100) : 0}
          className="mt-2 h-1"
        />
      </Metric>
      <Metric label="Site average">
        <span className={cn("tabular-nums", stats.average !== null && band.text)}>
          {stats.average ?? "—"}
        </span>
        <span className="block text-2xs font-medium text-subtle-text">
          {stats.average !== null ? band.label : "Analyze pages to see"}
        </span>
      </Metric>
      <Metric label="With critical errors">
        <span className={cn("tabular-nums", stats.critical > 0 && "text-danger-fg")}>{stats.critical}</span>
      </Metric>
      <Metric label="Scoring below 60">
        <span className={cn("tabular-nums", stats.below60 > 0 && "text-warning-fg")}>{stats.below60}</span>
      </Metric>
      <Metric label="Distribution" className="col-span-2 lg:col-span-1">
        <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-neutral-bg" aria-hidden>
          {scoredTotal > 0 &&
            segments.map((s) =>
              s.count > 0 ? (
                <div key={s.key} className={s.className} style={{ width: `${(s.count / scoredTotal) * 100}%` }} />
              ) : null
            )}
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-2xs font-normal text-subtle-text">
          {segments.map((s) => (
            <li key={s.key} className="flex items-center gap-1 whitespace-nowrap" title={s.title}>
              <span className={cn("size-1.5 rounded-full", s.className)} />
              {s.label} <span className="font-semibold tabular-nums text-body-text">{s.count}</span>
            </li>
          ))}
        </ul>
      </Metric>
    </section>
  );
}

function Metric({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card style="flat" padding="sm" className={cn("gap-1 bg-body-bg", className)}>
      <span className="text-3xs font-semibold uppercase tracking-wide text-subtle-text">{label}</span>
      <div className="text-2xl font-bold leading-tight text-body-text">{children}</div>
    </Card>
  );
}
