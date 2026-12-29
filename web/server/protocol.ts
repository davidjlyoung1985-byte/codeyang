/**
 * Inbound WebSocket message shapes for the web console server.
 *
 * Kept deliberately loose: messages arrive as JSON from the browser and are
 * validated field-by-field in `index.ts`. The client-facing types live in
 * `web/client/src/protocol.ts`.
 */
export interface BridgeMessageLike {
  type?: string;
  prompt?: unknown;
  answer?: unknown;
  id?: unknown;
  decision?: unknown;
  [key: string]: unknown;
}
