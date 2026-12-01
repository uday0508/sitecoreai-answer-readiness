import type { AnalysisResult } from "@/src/types/analysis";
import type { NormalizedPage } from "./SitePageTree";

export interface PageReport {
  page: NormalizedPage;
  result: AnalysisResult;
  language: string;
}

export interface PageScoreEntry {
  score: number | null;
  mode: "scored" | "diagnostic";
  criticalCount: number;
  issueCount: number;
}
