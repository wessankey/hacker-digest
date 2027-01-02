import { RetryError } from "ai";

// How GatewayError.isInstance recognizes its own errors. The class itself is
// only exported by @ai-sdk/gateway, which this project doesn't depend on.
const gatewayErrorMarker = Symbol.for("vercel.ai.gateway.error");

/**
 * Whether AI Gateway refused a call because its budget is spent. It answers 402
 * with the type "quota_for_entity_exceeded", which the SDK doesn't know and
 * reports as an internal server error, so only the status code tells.
 */
export function isGatewayBudgetError(error: unknown): boolean {
  // Wrapped if an earlier attempt failed in a way worth retrying.
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  return (
    cause instanceof Error &&
    gatewayErrorMarker in cause &&
    "statusCode" in cause &&
    cause.statusCode === 402
  );
}
