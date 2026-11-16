import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUp, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** The right rail on pages that have one (Home). Aspen used to open here; it now lives in the corner launcher. */
export function AspenColumn({ top, children }: { top?: ReactNode; children?: ReactNode }) {
  return (
    <aside className="hidden w-full shrink-0 flex-col gap-3 p-4 lg:flex lg:w-80 xl:w-96" data-testid="home-rail">
      {top}
      {children}
    </aside>
  );
}

const STARTERS = ["What needs me today?", "Summarize my open deals", "Which files are closing this week?"];

/**
 * Aspen, bottom right on every page (Dan, 2026-11-16): the icon opens a chat panel, the way Lone Wolf's other products
 * start a conversation. The chat itself is not part of this prototype: a message gets a fixed reply that says so.
 * `raised` lifts it clear of the guided-walk bar.
 */
export function AspenLauncher({ raised, body }: { raised?: boolean; body?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [log, setLog] = useState<Array<{ me: boolean; text: string }>>([]);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [log.length]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const send = (t: string) => {
    const q = t.trim();
    if (!q) return;
    setLog((l) => [...l, { me: true, text: q }, { me: false, text: "Aspen isn't connected in this prototype, so I can't answer that here." }]);
    setText("");
  };
  const lift = raised ? "bottom-48 md:bottom-36" : "bottom-5";
  return (
    <>
      {open && (
        <section role="dialog" aria-label="Aspen Assistant" data-testid="aspen-chat"
          className={cn("fixed right-5 z-50 flex h-[min(540px,calc(100vh-9rem))] w-[min(380px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow-raised)]", raised ? "bottom-[17rem] md:bottom-[13.5rem]" : "bottom-24")}>
          <header className="flex items-center gap-2 bg-primary px-4 py-3 text-primary-foreground">
            <span className="grid size-7 place-items-center rounded-full bg-white/15"><Sparkles className="size-4" /></span>
            <h2 className="text-sm font-semibold">Aspen Assistant</h2>
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">Beta</span>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close Aspen" className="ml-auto rounded-full p-1 hover:bg-white/15"><X className="size-4" /></button>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 text-sm">
            {body ?? (
              <>
                <p className="max-w-[85%] rounded-2xl rounded-tl-sm bg-secondary px-3 py-2">Hi, I'm Aspen. Ask me about your deals, your documents or what's due.</p>
                {log.length === 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {STARTERS.map((s) => (
                      <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-primary/30 px-3 py-1.5 text-xs font-medium text-primary hover:bg-accent">{s}</button>
                    ))}
                  </div>
                )}
                {log.map((m, i) => (
                  <p key={i} className={cn("max-w-[85%] rounded-2xl px-3 py-2", m.me ? "ml-auto rounded-tr-sm bg-primary text-primary-foreground" : "rounded-tl-sm bg-secondary")}>{m.text}</p>
                ))}
                <div ref={end} />
              </>
            )}
          </div>
          <form className="flex items-center gap-2 border-t border-border px-3 py-2.5" onSubmit={(e) => { e.preventDefault(); send(text); }}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask Aspen..." aria-label="Message Aspen" autoFocus
              className="h-9 min-w-0 flex-1 rounded-full border border-border bg-card px-3 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/20" />
            <button type="submit" aria-label="Send" disabled={!text.trim()} className="grid size-9 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"><ArrowUp className="size-4" /></button>
          </form>
          <p data-proto className="border-t border-border px-4 py-1.5 text-[11px] text-muted-foreground">Aspen's answers are not part of this prototype.</p>
        </section>
      )}
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label={open ? "Close Aspen" : "Ask Aspen"} aria-expanded={open} title="Ask Aspen" data-testid="aspen-launcher"
        className={cn("fixed right-5 z-50 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-[var(--shadow-raised)] transition-transform hover:scale-105", lift)}>
        {open ? <X className="size-6" /> : <Sparkles className="size-6" />}
      </button>
    </>
  );
}
