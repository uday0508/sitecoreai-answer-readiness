"use client";

import { ClientSDK } from "@sitecore-marketplace-sdk/client";
import { XMC } from "@sitecore-marketplace-sdk/xmc";
import { useCallback, useEffect, useState } from "react";

export type MarketplaceClientStatus =
  | "initializing"
  | "ready"
  | "not-embedded"
  | "error";

export interface MarketplaceClientState {
  client: ClientSDK | null;
  status: MarketplaceClientStatus;
  error: Error | null;
  isInitialized: boolean;
  isLoading: boolean;
}

const RETRY_ATTEMPTS = 3;
const RETRY_DELAY_MS = 1000;

/**
 * One handshake per page load. Caching the promise (not just the resolved
 * client) keeps React Strict Mode's double-mount from opening two channels.
 */
let clientPromise: Promise<ClientSDK> | null = null;

async function initWithRetry(): Promise<ClientSDK> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= RETRY_ATTEMPTS; attempt++) {
    try {
      return await ClientSDK.init({ target: window.parent, modules: [XMC] });
    } catch (error) {
      lastError = error;
      if (attempt < RETRY_ATTEMPTS) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS * attempt));
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Failed to initialize the Marketplace SDK.");
}

function getMarketplaceClient(): Promise<ClientSDK> {
  if (!clientPromise) {
    clientPromise = initWithRetry().catch((error) => {
      clientPromise = null; // allow a manual retry
      throw error;
    });
  }
  return clientPromise;
}

function isEmbedded(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    // Cross-origin access to window.top throws — that means we are framed.
    return true;
  }
}

export function useMarketplaceClient() {
  const [state, setState] = useState<MarketplaceClientState>({
    client: null,
    status: "initializing",
    error: null,
    isInitialized: false,
    isLoading: true,
  });

  const initialize = useCallback(async () => {
    if (!isEmbedded()) {
      setState({
        client: null,
        status: "not-embedded",
        error: null,
        isInitialized: false,
        isLoading: false,
      });
      return;
    }
    setState((s) => ({ ...s, status: "initializing", isLoading: true, error: null }));
    try {
      const client = await getMarketplaceClient();
      setState({ client, status: "ready", error: null, isInitialized: true, isLoading: false });
    } catch (error) {
      setState({
        client: null,
        status: "error",
        error: error instanceof Error ? error : new Error(String(error)),
        isInitialized: false,
        isLoading: false,
      });
    }
  }, []);

  useEffect(() => {
    // Initialization is an external-system sync; state is set after the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void initialize();
  }, [initialize]);

  return { ...state, retry: initialize };
}
