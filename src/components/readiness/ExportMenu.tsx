"use client";

import { mdiCheck, mdiDownload, mdiExportVariant, mdiFormatListChecks, mdiTextBoxOutline, mdiTextShort } from "@mdi/js";
import { useState } from "react";
import { Button } from "@/src/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuItemDescription,
  DropdownMenuItemText,
  DropdownMenuItemTitle,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/src/components/ui/tooltip";
import { Icon } from "@/src/lib/icon";
import type { AnalysisResult } from "@/src/types/analysis";
import { copyText, downloadText } from "./clipboard";
import {
  buildChecklist,
  buildFullReport,
  buildSummary,
  reportFilename,
  type ReportSubject,
} from "./reports";

interface Props {
  result: AnalysisResult;
  subject: ReportSubject;
  size?: "icon-sm" | "icon";
}

export function ExportMenu({ result, subject, size = "icon-sm" }: Props) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  const copy = async (build: (r: AnalysisResult, s: ReportSubject) => string) => {
    const ok = await copyText(build(result, subject));
    setStatus(ok ? "copied" : "failed");
    setTimeout(() => setStatus("idle"), 2000);
  };

  const label =
    status === "copied" ? "Copied" : status === "failed" ? "Copy blocked — enable clipboard permission" : "Export";

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" colorScheme="neutral" size={size} aria-label="Export report">
              <Icon path={status === "copied" ? mdiCheck : mdiExportVariant} className="size-4" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>Export</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => void copy(buildSummary)}>
          <Icon path={mdiTextShort} />
          <DropdownMenuItemText>
            <DropdownMenuItemTitle>Copy summary</DropdownMenuItemTitle>
            <DropdownMenuItemDescription>Score and top five fixes</DropdownMenuItemDescription>
          </DropdownMenuItemText>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void copy(buildChecklist)}>
          <Icon path={mdiFormatListChecks} />
          <DropdownMenuItemText>
            <DropdownMenuItemTitle>Copy checklist</DropdownMenuItemTitle>
            <DropdownMenuItemDescription>Markdown task list</DropdownMenuItemDescription>
          </DropdownMenuItemText>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void copy(buildFullReport)}>
          <Icon path={mdiTextBoxOutline} />
          <DropdownMenuItemText>
            <DropdownMenuItemTitle>Copy full report</DropdownMenuItemTitle>
            <DropdownMenuItemDescription>All findings and evidence</DropdownMenuItemDescription>
          </DropdownMenuItemText>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => downloadText(buildFullReport(result, subject), reportFilename(subject.name))}
        >
          <Icon path={mdiDownload} />
          <DropdownMenuItemText>
            <DropdownMenuItemTitle>Download .md</DropdownMenuItemTitle>
            <DropdownMenuItemDescription>Requires the download permission</DropdownMenuItemDescription>
          </DropdownMenuItemText>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
