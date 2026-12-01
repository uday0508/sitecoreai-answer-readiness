"use client";

import { mdiChevronRight } from "@mdi/js";
import { useState } from "react";
import { Icon } from "@/src/lib/icon";
import { cn } from "@/src/lib/utils";
import { readinessBand } from "@/src/components/readiness/meta";
import type { PageScoreEntry } from "./types";

export interface NormalizedPage {
  itemId: string;
  path: string;
  name: string;
  depth: number;
  children: NormalizedPage[];
}

interface Props {
  root: NormalizedPage;
  selectedPath: string | null;
  scoreByPageId: Map<string, PageScoreEntry>;
  onSelect: (page: NormalizedPage) => void;
  /** Lower-cased filter; matching nodes and their ancestors are shown expanded. */
  filter?: string;
}

function matches(node: NormalizedPage, filter: string): boolean {
  if (!filter) return true;
  return (
    node.name.toLowerCase().includes(filter) ||
    node.path.toLowerCase().includes(filter) ||
    node.children.some((c) => matches(c, filter))
  );
}

export default function SitePageTree({ root, selectedPath, scoreByPageId, onSelect, filter = "" }: Props) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set([root.path]));

  const toggle = (path: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  if (!matches(root, filter)) {
    return <p className="px-3 py-4 text-sm text-subtle-text">No pages match “{filter}”.</p>;
  }

  return (
    <ul role="tree" aria-label="Site pages" className="flex flex-col gap-px">
      <TreeItem
        node={root}
        selectedPath={selectedPath}
        scoreByPageId={scoreByPageId}
        expanded={expanded}
        filter={filter}
        onToggle={toggle}
        onSelect={onSelect}
      />
    </ul>
  );
}

interface ItemProps {
  node: NormalizedPage;
  selectedPath: string | null;
  scoreByPageId: Map<string, PageScoreEntry>;
  expanded: Set<string>;
  filter: string;
  onToggle: (path: string) => void;
  onSelect: (page: NormalizedPage) => void;
}

function TreeItem({ node, selectedPath, scoreByPageId, expanded, filter, onToggle, onSelect }: ItemProps) {
  const children = node.children.filter((c) => matches(c, filter));
  const hasChildren = children.length > 0;
  const isExpanded = filter ? true : expanded.has(node.path);
  const isSelected = selectedPath === node.path;
  const entry = scoreByPageId.get(node.itemId);
  const scored = entry && entry.mode === "scored" && entry.score !== null;
  const band = readinessBand(scored ? entry.score : null);

  return (
    <li role="treeitem" aria-expanded={hasChildren ? isExpanded : undefined} aria-selected={isSelected}>
      <div
        className={cn(
          "group flex items-center gap-1 rounded-md pr-2 transition-colors",
          isSelected ? "bg-primary-bg text-primary-fg" : "text-body-text hover:bg-neutral-bg"
        )}
        style={{ paddingLeft: 4 + node.depth * 16 }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggle(node.path)}
            aria-label={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
            className="flex size-6 shrink-0 items-center justify-center rounded-sm text-subtle-text hover:bg-neutral-bg-active"
          >
            <Icon
              path={mdiChevronRight}
              className={cn("size-4 transition-transform", isExpanded && "rotate-90")}
            />
          </button>
        ) : (
          <span className="size-6 shrink-0" />
        )}

        <button
          type="button"
          onClick={() => onSelect(node)}
          className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span
            aria-hidden
            className={cn("size-2 shrink-0 rounded-full", entry ? band.bar : "bg-neutral-bg-active")}
          />
          <span className={cn("min-w-0 flex-1 truncate text-sm", isSelected && "font-semibold")}>
            {node.name}
          </span>
          <span
            className={cn(
              "shrink-0 text-xs font-semibold tabular-nums",
              scored ? band.text : "text-subtle-text"
            )}
            title={scored ? `Score ${entry.score}/100` : entry ? "Not scoreable" : "Not analyzed"}
          >
            {scored ? entry.score : entry ? "—" : ""}
          </span>
        </button>
      </div>

      {hasChildren && isExpanded && (
        <ul role="group" className="flex flex-col gap-px">
          {children.map((child) => (
            <TreeItem
              key={child.path}
              node={child}
              selectedPath={selectedPath}
              scoreByPageId={scoreByPageId}
              expanded={expanded}
              filter={filter}
              onToggle={onToggle}
              onSelect={onSelect}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
