"use client";

import { Badge } from "@/src/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Separator } from "@/src/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/src/components/ui/table";
import { CATEGORY_SPECS } from "@/src/lib/analysis";
import type { AnalysisResult } from "@/src/types/analysis";
import { SEVERITY_META, byPriority, isActionable } from "./meta";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  result?: AnalysisResult | null;
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-2xs font-semibold uppercase tracking-wide text-subtle-text">{children}</h3>
  );
}

export function HelpDialog({ open, onOpenChange, result }: Props) {
  const triggered = result ? result.findings.filter(isActionable).sort(byPriority) : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="lg"
        className="max-h-[calc(100vh-2rem)] max-w-[calc(100%-1.5rem)] overflow-y-auto px-4 sm:max-w-2xl sm:px-7 [&>*]:min-w-0"
      >
        <DialogHeader>
          <DialogTitle>How this score is calculated</DialogTitle>
          <DialogDescription>
            A deterministic rule engine — no LLM or machine-learning model. The freshness rule
            compares the page&apos;s last-modified date to the analysis time; everything else is
            time-independent. The same HTML, timestamp, and policy always produce the same score.
          </DialogDescription>
        </DialogHeader>

        <div className="-mx-1 overflow-x-auto px-1">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Category</TableHead>
              <TableHead className="text-right">Weight</TableHead>
              {result && <TableHead className="text-right">Score</TableHead>}
              {result && <TableHead className="text-right">Deducted</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {CATEGORY_SPECS.map((spec) => {
              const cat = result?.categories.find((c) => c.category === spec.category);
              const deducted = cat ? spec.maxScore - cat.score : null;
              return (
                <TableRow key={spec.category}>
                  <TableCell>{spec.label}</TableCell>
                  <TableCell className="text-right tabular-nums">{spec.maxScore}</TableCell>
                  {result && (
                    <TableCell className="text-right font-semibold tabular-nums">
                      {cat?.status === "insufficient-content" ? "N/A" : (cat?.score ?? "—")}
                    </TableCell>
                  )}
                  {result && (
                    <TableCell
                      className={
                        deducted
                          ? "text-right tabular-nums text-danger-fg"
                          : "text-right tabular-nums text-success-fg"
                      }
                    >
                      {deducted ? `−${deducted}` : "—"}
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell className="font-semibold">Total</TableCell>
              <TableCell className="text-right font-semibold">100</TableCell>
              {result && (
                <TableCell className="text-right font-bold">{result.score ?? "—"}</TableCell>
              )}
              {result && (
                <TableCell className="text-right">
                  {result.score !== null ? `−${100 - result.score}` : "—"}
                </TableCell>
              )}
            </TableRow>
          </TableFooter>
        </Table>
        </div>

        {result && triggered.length > 0 && (
          <section className="space-y-2">
            <SectionLabel>Rules triggered · {triggered.length}</SectionLabel>
            <ul className="space-y-1">
              {triggered.slice(0, 8).map((f) => (
                <li key={f.id} className="flex items-center gap-2 text-sm">
                  <span className={`size-1.5 shrink-0 rounded-full ${SEVERITY_META[f.severity].dot}`} />
                  <span className="min-w-0 flex-1 truncate text-body-text">{f.title}</span>
                  <Badge colorScheme="neutral" size="sm">
                    −{f.scoreImpact}
                  </Badge>
                </li>
              ))}
            </ul>
            {triggered.length > 8 && (
              <p className="text-xs text-subtle-text">…and {triggered.length - 8} more</p>
            )}
          </section>
        )}

        {result && (
          <section className="space-y-2 rounded-md bg-subtle-bg p-3">
            <SectionLabel>Policy applied</SectionLabel>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-subtle-text">Stale content threshold</dt>
              <dd className="font-medium">{result.policy.staleAfterMonths} months (editorial)</dd>
              <dt className="text-subtle-text">Minimum external links</dt>
              <dd className="font-medium">{result.policy.minExternalLinks}</dd>
              <dt className="text-subtle-text">Minimum named attributions</dt>
              <dd className="font-medium">{result.policy.minAttributions}</dd>
              <dt className="text-subtle-text">Analyzed at</dt>
              <dd className="font-medium">{new Date(result.analyzedAt).toLocaleString()}</dd>
            </dl>
            <p className="text-xs text-subtle-text">
              Categories that detect the complete absence of a signal — FAQ Readiness, Freshness,
              Passage Integrity, Factual Density — score 0. Partial credit is not given when
              nothing is found.
            </p>
          </section>
        )}

        <Separator />

        <section className="space-y-2">
          <SectionLabel>Standards & conventions referenced</SectionLabel>
          <ul className="space-y-1 text-sm text-subtle-text">
            <li>
              <span className="font-medium text-body-text">Open Graph Protocol</span> —{" "}
              <code>article:modified_time</code>, <code>og:updated_time</code>, <code>og:url</code>
            </li>
            <li>
              <span className="font-medium text-body-text">schema.org</span> —{" "}
              <code>Article</code>, <code>BlogPosting</code>, <code>FAQPage</code>,{" "}
              <code>dateModified</code>, <code>author</code>
            </li>
            <li>
              <span className="font-medium text-body-text">HTML Living Standard</span> —{" "}
              <code>&lt;time&gt;</code>, <code>&lt;blockquote cite&gt;</code>, <code>&lt;a href&gt;</code>
            </li>
            <li>
              <span className="font-medium text-body-text">Google crawler documentation</span> —{" "}
              <code>Google-Extended</code>
            </li>
            <li>
              <span className="font-medium text-body-text">llms.txt</span> — emerging convention,
              not a formal standard
            </li>
          </ul>
          <p className="text-xs text-subtle-text">
            Thresholds and weights (for example the 12-month staleness cutoff) are editorial
            policy choices made by this app, not industry standards.
          </p>
        </section>

        <section className="space-y-2 rounded-md bg-subtle-bg p-3">
          <SectionLabel>What this score is not</SectionLabel>
          <ul className="list-disc space-y-0.5 pl-4 text-sm text-subtle-text">
            <li>Not a search-engine ranking score or a prediction of AI citation.</li>
            <li>Based on the page&apos;s rendered HTML — unsaved edits are not included.</li>
            <li>Does not verify factual accuracy.</li>
            <li>Named-attribution detection uses English-only patterns.</li>
          </ul>
        </section>
      </DialogContent>
    </Dialog>
  );
}
