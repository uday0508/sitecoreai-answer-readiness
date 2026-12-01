import type { ApplicationContext, ClientSDK } from "@sitecore-marketplace-sdk/client";

/**
 * Context ID for the SitecoreAI APIs (Agent, Sites, Pages).
 * `resourceAccess` replaces the deprecated `resources` field in SDK 0.4+.
 * The live context ID is what the XMC module docs and starter kit use for
 * authoring-side API calls brokered by the host.
 */
export function getSitecoreContextId(app: ApplicationContext | undefined): string | null {
  const access = app?.resourceAccess ?? app?.resources ?? [];
  for (const resource of access) {
    const id = resource?.context?.live ?? resource?.context?.preview;
    if (id) return id;
  }
  return null;
}

interface SdkQueryResult<T> {
  data: T | undefined;
  error?: Error | undefined;
  isError?: boolean;
}

/** XMC operations resolve to a hey-api result: `{ data, error, response }`. */
interface ApiResult<T> {
  data?: T;
  error?: unknown;
  response?: Response;
}

function describeApiError(error: unknown, status?: number): string {
  if (status === 401 || status === 403) {
    return "SitecoreAI denied the request. Check that the app has “SitecoreAI APIs” access and your role can read this content.";
  }
  if (status === 404) return "SitecoreAI could not find this item in the selected language.";
  if (error && typeof error === "object") {
    const e = error as { detail?: unknown; message?: unknown; title?: unknown };
    const detail = e.detail ?? e.message ?? e.title;
    if (typeof detail === "string") return detail;
  }
  return status ? `SitecoreAI API request failed (HTTP ${status}).` : "SitecoreAI API request failed.";
}

/**
 * `client.query()` never throws: SDK transport errors come back as
 * `{ isError, error }`, and HTTP errors as `data.error`. Normalize both to exceptions.
 */
export function unwrap<T>(res: SdkQueryResult<ApiResult<T>>): T | undefined {
  if (res.isError || res.error) {
    throw res.error instanceof Error ? res.error : new Error("The request to SitecoreAI failed.");
  }
  const api = res.data;
  const status = api?.response?.status;
  if (api?.error !== undefined || (status !== undefined && status >= 400)) {
    throw new Error(describeApiError(api?.error, status));
  }
  return api?.data;
}

export async function loadSitecoreContextId(client: ClientSDK): Promise<string> {
  const res = await client.query("application.context");
  if (res.isError) throw res.error ?? new Error("Could not read the application context.");
  const id = getSitecoreContextId(res.data);
  if (!id) {
    throw new Error(
      "This app has no SitecoreAI API access. Enable “SitecoreAI APIs” for the app in App Studio, then reinstall it."
    );
  }
  return id;
}

/** Rendered HTML for a page via the Agent API (`GET /api/v1/pages/{pageId}/html`). */
export async function fetchPageHtml(
  client: ClientSDK,
  params: { pageId: string; language: string; sitecoreContextId: string }
): Promise<string> {
  const res = await client.query("xmc.agent.pagesGetPageHtml", {
    params: {
      path: { pageId: params.pageId },
      query: { language: params.language, sitecoreContextId: params.sitecoreContextId },
    },
  });
  const html = unwrap(res)?.html;
  if (typeof html !== "string" || html.length === 0) {
    throw new Error("The page did not return rendered HTML. Publish the page and try again.");
  }
  return html;
}

/** Normalizes Sitecore GUIDs to the dashed, lowercase form. */
export function formatGuid(id: string): string {
  const raw = id.replace(/[{}]/g, "");
  if (raw.includes("-")) return raw.toLowerCase();
  if (raw.length === 32) {
    return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20)}`.toLowerCase();
  }
  return raw;
}
