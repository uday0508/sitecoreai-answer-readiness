import { NextResponse } from "next/server";
import { extractHtmlSignals } from "@/src/lib/analysis/html";
import { runRules } from "@/src/lib/analysis/rules";
import { calculateResult } from "@/src/lib/analysis/score";
import type { AnalysisPolicy, CrawlerStatus } from "@/src/types/analysis";
import { DEFAULT_ANALYSIS_POLICY } from "@/src/types/analysis";

export const runtime = "nodejs";

const MAX_HTML_BYTES = 2_000_000;

function readPolicy(raw: unknown): AnalysisPolicy {
  if (!raw || typeof raw !== "object") return DEFAULT_ANALYSIS_POLICY;
  const input = raw as Record<string, unknown>;
  const pick = (key: keyof AnalysisPolicy, min: number, max: number) => {
    const value = input[key];
    return typeof value === "number" &&
      Number.isFinite(value) &&
      value >= min &&
      value <= max
      ? Math.round(value)
      : DEFAULT_ANALYSIS_POLICY[key];
  };
  return {
    staleAfterMonths: pick("staleAfterMonths", 1, 120),
    minExternalLinks: pick("minExternalLinks", 0, 50),
    minAttributions: pick("minAttributions", 0, 50),
  };
}

function readCrawlerStatus(raw: unknown): CrawlerStatus | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const input = raw as Record<string, unknown>;
  if (typeof input.checked !== "boolean") return undefined;
  return {
    checked: input.checked,
    googleExtendedBlocked: input.googleExtendedBlocked === true,
    llmsTxtPresent: input.llmsTxtPresent === true,
  };
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Body must be valid JSON." }, { status: 400 });
  }

  if (typeof body.html !== "string" || body.html.length === 0) {
    return NextResponse.json({ error: "html is required" }, { status: 400 });
  }

  if (new TextEncoder().encode(body.html).byteLength > MAX_HTML_BYTES) {
    return NextResponse.json(
      { error: "Rendered HTML is too large to analyze." },
      { status: 413 }
    );
  }

  try {
    const signals = extractHtmlSignals(body.html);
    const now =
      typeof body.now === "string" && !Number.isNaN(Date.parse(body.now))
        ? new Date(body.now)
        : new Date();

    const rules = runRules(signals, {
      crawlerStatus: readCrawlerStatus(body.crawlerStatus),
      policy: readPolicy(body.policy),
      now,
    });

    const result = calculateResult(
      rules,
      signals,
      typeof body.pageId === "string" ? body.pageId : undefined,
      typeof body.language === "string" ? body.language : undefined
    );

    return NextResponse.json(result);
  } catch (error) {
    console.error("[analyze] failed", error);
    return NextResponse.json({ error: "Analysis failed." }, { status: 500 });
  }
}
