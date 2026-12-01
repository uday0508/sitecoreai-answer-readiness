import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { NextResponse } from "next/server";
import { isGoogleExtendedBlocked } from "@/src/lib/robots";

export const runtime = "nodejs";

interface CrawlerCheckResponse {
  checked: boolean;
  googleExtendedBlocked: boolean;
  llmsTxtPresent: boolean;
  error?: string;
}

const TIMEOUT_MS = 5000;
const MAX_BODY_BYTES = 512 * 1024;

function fail(error: string): NextResponse<CrawlerCheckResponse> {
  return NextResponse.json({
    checked: false,
    googleExtendedBlocked: false,
    llmsTxtPresent: false,
    error,
  });
}

/** Loopback, private, link-local (incl. cloud metadata), CGNAT, multicast, reserved. */
function isPrivateAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const [a, b] = address.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (family === 6) {
    const v6 = address.toLowerCase();
    if (v6 === "::" || v6 === "::1") return true;
    const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v6);
  }
  return true;
}

async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("Internal hosts are not supported.");
  }
  let addresses: { address: string }[];
  try {
    addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error("Host could not be resolved.");
  }
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new Error("Internal hosts are not supported.");
  }
}

async function fetchText(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      // Never follow redirects: a public host could bounce us to an internal one.
      redirect: "manual",
      headers: { "User-Agent": "SitecoreAnswerReadiness/1.0" },
      cache: "no-store",
    });
    if (!res.ok || !res.body) return null;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
    return new TextDecoder().decode(Buffer.concat(chunks));
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(request: Request): Promise<NextResponse<CrawlerCheckResponse>> {
  let siteUrl: string | undefined;
  try {
    const body = (await request.json()) as { siteUrl?: unknown };
    siteUrl = typeof body.siteUrl === "string" ? body.siteUrl.trim() : undefined;
  } catch {
    return fail("Body must be valid JSON.");
  }
  if (!siteUrl) return fail("No site URL provided.");

  let baseUrl: URL;
  try {
    baseUrl = new URL(siteUrl);
  } catch {
    return fail("Invalid site URL.");
  }
  if (baseUrl.protocol !== "https:" && baseUrl.protocol !== "http:") {
    return fail("Only http and https URLs are supported.");
  }
  if (baseUrl.username || baseUrl.password) {
    return fail("URLs with credentials are not supported.");
  }

  try {
    await assertPublicHost(baseUrl.hostname);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Host could not be resolved.");
  }

  const origin = baseUrl.origin;
  const [robots, llms] = await Promise.all([
    fetchText(`${origin}/robots.txt`),
    fetchText(`${origin}/llms.txt`),
  ]);

  return NextResponse.json({
    checked: true,
    googleExtendedBlocked: robots ? isGoogleExtendedBlocked(robots) : false,
    llmsTxtPresent: llms !== null && llms.trim().length > 0,
  });
}
