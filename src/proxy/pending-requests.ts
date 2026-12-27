export const DEFAULT_REQUEST_TIMEOUT_MS = 60_000;

export function parseRequestTimeout(value: string | undefined): number {
  const timeout = value === undefined ? DEFAULT_REQUEST_TIMEOUT_MS : Number(value);
  // Node clamps larger delays to 1 ms; reject them instead of expiring immediately.
  if (
    (value !== undefined && !value.trim()) ||
    !Number.isInteger(timeout) ||
    timeout < 1 ||
    timeout > 2_147_483_647
  ) {
    throw new Error("Request timeout must be an integer between 1 and 2147483647 ms");
  }
  return timeout;
}

export interface PendingRequest {
  method: string;
  startedAt: number;
  requestTokens: number;
  requestBytes: number;
  toolName?: string;
}

type RequestId = string | number;

/** Tracking only: expiry never cancels or otherwise changes upstream execution. */
export class PendingRequests {
  private readonly entries = new Map<RequestId, {
    request: PendingRequest;
    timer: ReturnType<typeof setTimeout>;
  }>();

  constructor(
    private readonly timeoutMs: number,
    private readonly onTimeout: (request: PendingRequest) => void,
  ) {}

  get size(): number { return this.entries.size; }

  set(id: RequestId, request: PendingRequest): void {
    this.take(id);
    const timer = setTimeout(() => {
      this.entries.delete(id);
      this.onTimeout(request);
    }, this.timeoutMs);
    timer.unref();
    this.entries.set(id, { request, timer });
  }

  take(id: RequestId): PendingRequest | undefined {
    const entry = this.entries.get(id);
    if (!entry) return undefined;
    clearTimeout(entry.timer);
    this.entries.delete(id);
    return entry.request;
  }

  clear(): void {
    for (const entry of this.entries.values()) clearTimeout(entry.timer);
    this.entries.clear();
  }
}
