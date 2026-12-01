import type { AnalysisPolicy, AnalysisResult, CrawlerStatus } from "@/src/types/analysis";
import { extractHtmlSignals } from "./html";
import { runRules } from "./rules";
import { calculateResult } from "./score";

export { CATEGORY_SPECS } from "./rules";

export interface AnalyzeOptions {
  pageId?: string;
  language?: string;
  crawlerStatus?: CrawlerStatus;
  policy?: AnalysisPolicy;
  now?: Date;
}

/**
 * Runs the deterministic pipeline (HTML signals → rules → score).
 * Pure and isomorphic: the extension UIs call it in the browser so page HTML
 * never leaves the user's session; /api/analyze wraps the same function.
 */
export function analyzeHtml(html: string, options: AnalyzeOptions = {}): AnalysisResult {
  const signals = extractHtmlSignals(html);
  const rules = runRules(signals, {
    crawlerStatus: options.crawlerStatus,
    policy: options.policy,
    now: options.now,
  });
  return calculateResult(rules, signals, options.pageId, options.language);
}
