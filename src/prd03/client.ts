/** Client model (architecture only; not connected to the left-nav client switcher). */
export type Client = "personal" | "brokerage";

/** Which capabilities each client provides. Data only. */
export const CLIENT_ENTITLEMENTS: Record<Client, { capabilities: string[] }> = {
  personal: { capabilities: ["personal_event", "personal_task", "notification"] },
  brokerage: { capabilities: ["event", "training", "resource", "announcement", "reservation", "shift", "personal_event", "personal_task", "notification"] },
};

export interface ClientState { selectedClient: Client; contextId: string; remembered: Partial<Record<Client, string>> }

/**
 * Switch client: remembers the current context for the old client and restores the remembered one
 * (if still authorized) for the new client. Identity, memberships and permissions are not touched.
 */
export function switchClient(s: ClientState, next: Client, isAuthorized: (id: string) => boolean, fallback: string): ClientState {
  if (next === s.selectedClient) return s;
  const remembered = { ...s.remembered, [s.selectedClient]: s.contextId };
  const back = remembered[next];
  return { selectedClient: next, remembered, contextId: back && isAuthorized(back) ? back : s.contextId || fallback };
}
