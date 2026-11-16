/**
 * Aspen, built to match the shipped chat in Cloud CMA (cloud_cma_app: Navigation.tsx with @lonewolf/aihub-chat 0.4.2)
 * and Broker Metrics (BrokerMetrics.UI: lumina/chat AssistantPanel, TalentAssistant). Read 2026-11-16.
 *
 *  - Launcher: an "Ask Aspen" tab on the right edge, halfway down, with the Aspen mark (the package's `edgeTab`).
 *    Hidden while the chat is open; a dot on it means a minimized chat is waiting ("Resume chat").
 *  - Cloud CMA also puts a sparkle button in the top bar: open, minimize, or restore, the same three states.
 *  - The chat is a full-height panel docked on the right. Wide screens push the page over (the package's "push"
 *    mode, >= 1024 px); narrower screens get it over the page behind a scrim ("sheet"); phones get it full screen.
 *  - Header: Aspen mark, "Aspen", chat history, new chat, minimize ("keep this chat"), close ("end this chat").
 *  - Empty state: the mark, "Hi <name>, how can I help?", starter cards, "Tips for what I can do".
 *  - Footer: "Powered by Aspen AI".
 *
 * Not connected in this prototype: a message gets a fixed reply that says so. State lives outside the domain store
 * so starting or resetting a guided walk does not close or wipe a conversation; it is kept in this browser and a
 * reload brings an open chat back minimized (Broker Metrics INN-1208).
 */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowUp, History, Lightbulb, Minus, SquarePen, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { AspenMark } from "./AspenMark";

/** The right rail on pages that have one (Home). */
export function AspenColumn({ top, children }: { top?: ReactNode; children?: ReactNode }) {
  return (
    <aside className="hidden w-full shrink-0 flex-col gap-3 p-4 lg:flex lg:w-80 xl:w-96" data-testid="home-rail">
      {top}
      {children}
    </aside>
  );
}

// ---------- state (closed / open / minimized), shared by the tab, the top-bar button and the panel ----------
type Msg = { me: boolean; text: string };
type Chat = { id: number; title: string; log: Msg[] };
type St = { status: "closed" | "open" | "minimized"; view: "chat" | "history"; chat: Chat; past: Chat[] };
let n = 1;
const fresh = (): Chat => ({ id: n++, title: "New chat", log: [] });
let st: St = { status: "closed", view: "chat", chat: fresh(), past: [] };
const subs = new Set<() => void>();
const KEY = "brokeros-poc-aspen";
const set = (f: (s: St) => St) => {
  st = f(st);
  // Like the shipped package, a chat survives a page load; it comes back minimized, never open.
  try { localStorage.setItem(KEY, JSON.stringify({ ...st, view: "chat" })); } catch { /* not remembered */ }
  subs.forEach((x) => x());
};
let loaded = false;
function load() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as St;
    n = Math.max(0, saved.chat.id, ...saved.past.map((c) => c.id)) + 1;
    st = { ...saved, view: "chat", status: saved.status === "closed" ? "closed" : "minimized" };
    subs.forEach((x) => x());
  } catch { /* nothing saved, or unreadable */ }
}
export function useAspen() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => st, () => st);
}
export const aspen = {
  /** The top-bar button and the tab: open a new chat, restore a minimized one, or minimize an open one. */
  toggle: () => set((s) => ({ ...s, status: s.status === "open" ? "minimized" : "open", view: "chat" })),
  openDraft: () => set((s) => ({ ...s, status: "open", view: "chat" })),
  minimize: () => set((s) => ({ ...s, status: "minimized" })),
  /** Close ends the chat: it goes to history if anything was said. */
  close: () => set((s) => ({ status: "closed", view: "chat", chat: fresh(), past: s.chat.log.length ? [s.chat, ...s.past] : s.past })),
  newChat: () => set((s) => ({ ...s, view: "chat", chat: fresh(), past: s.chat.log.length ? [s.chat, ...s.past] : s.past })),
  showHistory: (on: boolean) => set((s) => ({ ...s, view: on ? "history" : "chat" })),
  resume: (id: number) => set((s) => {
    const c = s.past.find((x) => x.id === id);
    if (!c) return s;
    return { ...s, view: "chat", chat: c, past: [...(s.chat.log.length ? [s.chat] : []), ...s.past.filter((x) => x.id !== id)] };
  }),
  send: (text: string) => set((s) => {
    const q = text.trim();
    if (!q) return s;
    const log = [...s.chat.log, { me: true, text: q }, { me: false, text: "Aspen isn't connected in this prototype, so I can't answer that here." }];
    return { ...s, chat: { ...s.chat, title: s.chat.log.length ? s.chat.title : q.slice(0, 48), log } };
  }),
};

// ---------- the pieces ----------
/** Cloud CMA's top-bar button: a sparkle that opens, minimizes or restores. */
export function AspenTopButton() {
  const s = useAspen();
  return (
    <button type="button" onClick={aspen.toggle} title="Ask Aspen" aria-label="Ask Aspen" aria-expanded={s.status === "open"} data-testid="aspen-topbar"
      className={cn("rounded-full p-2 transition-colors hover:bg-secondary hover:text-foreground", s.status === "open" ? "bg-accent text-primary" : "text-muted-foreground")}>
      <AspenMark className="h-5 w-5" />
    </button>
  );
}

/** The edge tab: right edge, halfway down. Hidden while the chat is open, as in the package. */
function EdgeTab() {
  const s = useAspen();
  if (s.status === "open") return null;
  const resume = s.status === "minimized";
  return (
    <button type="button" onClick={resume ? aspen.toggle : aspen.openDraft} aria-label={resume ? "Resume chat" : "Open Ask Aspen"} data-testid="aspen-launcher"
      className="fixed right-0 top-1/2 z-[45] flex -translate-y-1/2 flex-col items-center gap-2 rounded-l-[10px] bg-primary px-2 py-3.5 text-primary-foreground shadow-[-2px_2px_12px_rgba(0,0,0,0.18)] transition-colors hover:bg-primary/85">
      <AspenMark className="h-5 w-5" />
      <span className="text-[13px] font-semibold tracking-[0.04em] [writing-mode:vertical-rl]">Ask Aspen</span>
      {resume && <span aria-hidden="true" className="absolute right-1.5 top-1.5 size-2 rounded-full bg-white shadow-[0_0_0_2px_var(--color-primary)]" />}
    </button>
  );
}

const STARTERS = [
  { label: "What needs me today?", prompt: "What needs me today?" },
  { label: "Summarize a file", prompt: "Summarize my file at " },
  { label: "Which deals close this week?", prompt: "Which of my deals close this week?" },
  { label: "Draft a notice to agents", prompt: "Draft a notice to my agents about " },
];

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-[30px] place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
      {children}
    </button>
  );
}

function Panel({ name }: { name?: string | undefined }) {
  const s = useAspen();
  const [text, setText] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [s.chat.log.length]);
  useEffect(() => { if (s.view === "chat") input.current?.focus({ preventScroll: true }); }, [s.view, s.chat.id]);
  const send = (t: string) => { aspen.send(t); setText(""); };
  const pick = (p: string) => { if (p.endsWith(" ")) { setText(p); input.current?.focus(); } else send(p); };

  return (
    <section role="dialog" aria-label="Aspen" data-testid="aspen-chat" className="flex h-full w-full flex-col bg-surface">
      <header className="relative flex shrink-0 items-center gap-2 border-b border-border px-4 py-3.5 before:absolute before:inset-x-0 before:top-0 before:h-[3px] before:bg-primary">
        <span className="text-primary"><AspenMark className="h-5 w-5" /></span>
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold">{s.view === "history" ? "Chat history" : s.chat.log.length ? s.chat.title : "Aspen"}</h2>
        {s.view === "history"
          ? <IconBtn label="Back to chat" onClick={() => aspen.showHistory(false)}><SquarePen className="size-4" /></IconBtn>
          : <IconBtn label="Chat history" onClick={() => aspen.showHistory(true)}><History className="size-4" /></IconBtn>}
        <IconBtn label="New chat" onClick={aspen.newChat}><SquarePen className="size-4" /></IconBtn>
        <IconBtn label="Minimize — keep this chat" onClick={aspen.minimize}><Minus className="size-4" /></IconBtn>
        <IconBtn label="Close — end this chat" onClick={aspen.close}><X className="size-4" /></IconBtn>
      </header>

      {s.view === "history" ? (
        <div className="flex-1 overflow-y-auto px-4 py-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Previous chats</p>
          {s.past.length === 0 ? <p className="text-sm text-muted-foreground">No conversations yet</p> : (
            <ul className="divide-y divide-border">
              {s.past.map((c) => (
                <li key={c.id} className="flex items-center gap-2 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 truncate">{c.title}</span>
                  <button type="button" onClick={() => aspen.resume(c.id)} aria-label={`Resume ${c.title}`} className="rounded-full bg-brand-soft px-3.5 py-1.5 text-[13px] font-semibold text-primary hover:bg-accent">Resume</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div ref={log} className="flex-1 overflow-y-auto px-4 py-5 text-sm">
          {s.chat.log.length === 0 ? (
            <div data-testid="aspen-empty">
              <div className="flex flex-col items-center text-center">
                <span className="grid size-14 place-items-center rounded-full bg-brand-soft text-primary"><AspenMark className="h-7 w-7" sparkle /></span>
                <h3 className="mt-3 text-lg font-semibold">{name ? `Hi ${name}, how can I help?` : "How can I help?"}</h3>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {STARTERS.map((x) => (
                  <button key={x.label} type="button" onClick={() => pick(x.prompt)} className="rounded-xl border border-border bg-card px-3 py-2.5 text-left text-[13px] font-medium transition-colors hover:border-primary/40 hover:bg-accent">
                    {x.label}
                  </button>
                ))}
              </div>
              <div className="mt-5 rounded-xl bg-secondary/60 px-3.5 py-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold"><Lightbulb className="size-3.5 text-primary" /> Tips for what I can do</p>
                <p className="mt-1.5 text-xs font-medium">Try combining steps in one request</p>
                <p className="mt-1 text-xs text-muted-foreground">"Find my files closing this week that still need a document, and tell me which one to do first."</p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {s.chat.log.map((m, i) => (
                <p key={i} className={cn("max-w-[85%] whitespace-pre-wrap px-3.5 py-2.5 text-[14px] leading-snug", m.me ? "ml-auto rounded-[14px_14px_4px_14px] bg-brand-soft" : "rounded-[14px_14px_14px_4px] bg-secondary")}>{m.text}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {s.view === "chat" && (
        <form className="shrink-0 border-t border-border px-3 pb-2 pt-3" onSubmit={(e) => { e.preventDefault(); send(text); }}>
          <div className="flex items-end gap-2 rounded-xl border border-border bg-card px-3 py-2 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20">
            <textarea ref={input} rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message..." aria-label="Message Aspen"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }}
              className="max-h-[120px] min-h-[24px] flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
            <button type="submit" aria-label="Send" disabled={!text.trim()} className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground disabled:opacity-40"><ArrowUp className="size-4" /></button>
          </div>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground"><AspenMark className="h-3 w-3" /> Powered by <b>Aspen AI</b></p>
          <p data-proto className="mt-0.5 text-center text-[11px] text-muted-foreground">Aspen's answers are not part of this prototype.</p>
        </form>
      )}
    </section>
  );
}

/**
 * The tab, plus the docked panel when open. `raised` keeps the panel clear of the guided-walk bar.
 * The shell reads `useAspen().status` to make room for the panel on wide screens.
 */
export function AspenDock({ name, raised }: { name?: string | undefined; raised?: boolean }) {
  const s = useAspen();
  useEffect(() => load(), []);
  useEffect(() => {
    if (s.status !== "open") return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") aspen.minimize(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [s.status]);
  return (
    <>
      <EdgeTab />
      {s.status === "open" && (
        <>
          {/* Below 1024 px the panel covers the page, so a scrim; clicking it minimizes, as in the package. */}
          <div aria-hidden="true" onClick={aspen.minimize} className="fixed inset-0 z-[44] bg-black/30 lg:hidden" />
          <div data-testid="aspen-dock" className={cn("fixed right-0 top-0 z-[45] w-full border-l border-border shadow-[-8px_0_24px_rgba(0,0,0,0.12)] md:w-[380px] lg:w-[400px]", raised ? "bottom-44 md:bottom-32" : "bottom-0")}>
            <Panel name={name} />
          </div>
        </>
      )}
    </>
  );
}
