"use client";

import Link from "next/link";
import { Button } from "@/src/components/ui/button";
import { EmptyStates } from "@/src/components/ui/empty-states";
import { ErrorStates } from "@/src/components/ui/error-states";
import { Spinner } from "@/src/components/ui/spinner";
import { cn } from "@/src/lib/utils";
import type { MarketplaceClientStatus } from "@/src/utils/hooks/useMarketplaceClient";

interface Props {
  status: MarketplaceClientStatus;
  error: Error | null;
  onRetry: () => void;
  /** Which extension point, for the "open inside Sitecore" message. */
  surface: "Page Builder context panel" | "SitecoreAI full-screen app";
  className?: string;
}

/**
 * Renders the non-ready SDK states. Returns null once the client is ready.
 */
export function HostStates({ status, error, onRetry, surface, className }: Props) {
  if (status === "ready") return null;

  return (
    <div className={cn("flex h-full min-h-60 items-center justify-center p-6", className)}>
      {status === "initializing" && (
        <div className="flex flex-col items-center gap-3 text-sm text-subtle-text" role="status">
          <Spinner className="size-6" />
          Connecting to SitecoreAI…
        </div>
      )}

      {status === "not-embedded" && (
        <EmptyStates
          variant="nothing-created"
          title="Open this app inside SitecoreAI"
          description={`This view runs as the ${surface}. Install the app from the Sitecore Marketplace and open it from SitecoreAI.`}
          actions={
            <Button asChild variant="link">
              <Link href="/">About Answer Readiness</Link>
            </Button>
          }
        />
      )}

      {status === "error" && (
        <ErrorStates
          variant="generic"
          title="Couldn't connect to SitecoreAI"
          description={error?.message ?? "The Marketplace SDK handshake failed."}
          actions={
            <Button variant="outline" colorScheme="neutral" size="sm" onClick={onRetry}>
              Retry
            </Button>
          }
        />
      )}
    </div>
  );
}
