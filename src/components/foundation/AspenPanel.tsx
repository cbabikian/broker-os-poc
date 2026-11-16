import type { ReactNode } from "react";
import { ChevronsLeft, Sparkles, X } from "lucide-react";

export function AspenColumn({
  open,
  onOpen,
  onClose,
  body,
  top,
  children,
}: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  body?: ReactNode;
  /** Rendered above the Ask Aspen control (Home puts quick links here). */
  top?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <aside className="hidden w-full shrink-0 flex-col gap-3 p-4 lg:flex lg:w-80 xl:w-96">
      {top}
      {!open && (
        <button
          type="button"
          onClick={onOpen}
          aria-label="Ask Aspen"
          className="surface-card flex w-full items-center gap-2 px-4 py-2.5 text-left transition-colors hover:border-primary/40"
        >
          <Sparkles className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">Ask Aspen</span>
          <span
            title="3 things to look at today"
            className="ml-auto rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground"
          >
            3
          </span>
        </button>
      )}

      {open && (
        <section className="surface-card flex min-h-64 flex-col">
          <header className="flex items-center gap-2 border-b border-border px-4 py-3">
            <Sparkles className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Aspen Assistant</h2>
            <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent-foreground">
              Beta
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Hide Aspen"
              className="ml-auto rounded-full p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          {body ?? (
            <div className="flex-1 px-4 py-6 text-sm text-muted-foreground">
              Aspen content coming soon
            </div>
          )}

          <div className="border-t border-border px-4 py-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronsLeft className="h-3.5 w-3.5" />
              Hide Aspen
            </button>
          </div>
        </section>
      )}

      {children}
    </aside>
  );
}
