import { createFileRoute, Link } from "@tanstack/react-router";
import { Construction } from "lucide-react";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { PLACEHOLDER_PAGES } from "@/lib/navPages";
import { useHomeRole } from "@/prd03/HomeStateProvider";

/** Placeholder destinations for nav entries that aren't prototyped yet (/p/<slug>). */
export const Route = createFileRoute("/p/$")({
  head: ({ params }) => {
    const page = PLACEHOLDER_PAGES[params._splat ?? ""];
    return { meta: [{ title: `${page?.title ?? "Not found"} | Foundation` }] };
  },
  component: PlaceholderPage,
});

function PlaceholderPage() {
  const [role, setRole] = useHomeRole();
  const { _splat } = Route.useParams();
  const page = PLACEHOLDER_PAGES[_splat ?? ""];
  return (
    <FoundationShell role={role} onRoleChange={setRole}>
      <div className="mx-auto max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {page?.area ?? "Foundation"}
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-foreground">
          {page?.title ?? "Page not found"}
        </h1>
        <div className="mt-6 rounded-2xl border border-dashed border-border bg-surface p-8 text-center shadow-[var(--shadow-card)]">
          <Construction className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 font-medium text-foreground">Not designed yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {page?.note ??
              "This destination is part of the Foundation shell and hasn't been prototyped."}
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex rounded-full border border-primary/40 px-4 py-2 text-sm font-semibold text-primary hover:bg-accent"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </FoundationShell>
  );
}
