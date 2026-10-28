import type { ReactNode } from "react";
import { Lock, SearchX } from "lucide-react";

function Panel({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center rounded-xl border border-border bg-card px-6 py-12 text-center">
      <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">{icon}</div>
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function PermissionDenied({ action, body }: { action?: ReactNode; body?: string }) {
  return <Panel icon={<Lock className="size-5" />} title="You don't have access to this" body={body ?? "This item isn't shared with your office or team. If you think you should see it, ask your office admin."} action={action} />;
}

export function NotFound({ action, title, body }: { action?: ReactNode; title?: string; body?: string }) {
  return <Panel icon={<SearchX className="size-5" />} title={title ?? "We couldn't find that"} body={body ?? "It may have been removed, or the link may be incomplete."} action={action} />;
}
