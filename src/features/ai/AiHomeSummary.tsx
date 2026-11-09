/**
 * 4c (I): one AI summary on Home per role. Each line is a thing the AI has for this person right now, and deep-links
 * to the place it applies (review page, deal Details tab, funding card). Shows only what is open; empty = hidden.
 * Labelled as a suggestion: nothing on this card has happened to a record (plan critic P18).
 */
import { Link } from "@tanstack/react-router";
import { ArrowRight, Sparkles } from "lucide-react";
import { Chip } from "@/components/kit";
import { aiSummaryFor } from "@/domain/ai4c";
import { brokerOSOn, strictFor, visibleTransactions } from "@/domain/permissions";
import { useActor, useData, useSession } from "@/domain/store";
import { TraceTag } from "@/trace/TraceUI";
import { Ai4cTag } from "./Ai4cBits";

const KIND: Record<string, string> = { E: "First look", F: "Amendment", G: "Answers", H: "Funding" };

export function AiHomeSummary() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  if (!brokerOSOn(data, client) || !data.licenses.aiReview) return null;
  const visible = visibleTransactions(data, actor, client);
  const strict = (tx: (typeof visible)[number]) => strictFor(data, client, tx);
  const lines = aiSummaryFor(data, actor, visible, visible[0] ? strict(visible[0]) : true);
  if (!lines.length) return null;
  return (
    <div className="surface-card mb-5 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-4 text-brand" />
        <p className="text-sm font-semibold">What the AI has for you</p>
        <Ai4cTag />
        <TraceTag id="ai-discoverability" className="ml-auto" />
      </div>
      <ul className="mt-2 divide-y divide-border">
        {lines.map((l, i) => {
          const [path, query] = l.to.split("?");
          const hash = path?.includes("#") ? path.split("#")[1] : undefined;
          const to = (path ?? "/").split("#")[0]!;
          const search = query ? Object.fromEntries(new URLSearchParams(query)) : undefined;
          return (
            <li key={i} className="py-1.5">
              <Link
                to={to}
                {...(search ? { search } : {})}
                {...(hash ? { hash } : {})}
                className="flex items-center gap-2 text-sm hover:text-primary"
              >
                <Chip tone="brand">{KIND[l.kind] ?? l.kind}</Chip>
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{l.address}</span> <span className="text-muted-foreground">· {l.text}</span>
                </span>
                <ArrowRight className="size-3.5 text-muted-foreground" />
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] text-muted-foreground">Suggestions waiting for a person; none of them has changed a record.</p>
    </div>
  );
}
