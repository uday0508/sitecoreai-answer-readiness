/**
 * True when a robots.txt group that applies to Google-Extended
 * (its own group, or `*` when it has none) disallows the whole site.
 * Follows Google's robots.txt grouping rules (RFC 9309).
 */
export function isGoogleExtendedBlocked(robots: string): boolean {
  type Group = { agents: string[]; rules: { allow: boolean; path: string }[] };
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;

  for (const rawLine of robots.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    const sep = line.indexOf(":");
    if (sep === -1) continue;
    const key = line.slice(0, sep).trim().toLowerCase();
    const value = line.slice(sep + 1).trim();

    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((key === "allow" || key === "disallow") && current) {
      current.rules.push({ allow: key === "allow", path: value });
      lastWasAgent = false;
    } else {
      lastWasAgent = false;
    }
  }

  const specific = groups.filter((g) => g.agents.includes("google-extended"));
  const applicable = specific.length > 0 ? specific : groups.filter((g) => g.agents.includes("*"));
  const rules = applicable.flatMap((g) => g.rules);

  const rootDisallowed = rules.some((r) => !r.allow && r.path === "/");
  const rootAllowed = rules.some((r) => r.allow && (r.path === "/" || r.path === "/$"));
  return rootDisallowed && !rootAllowed;
}
