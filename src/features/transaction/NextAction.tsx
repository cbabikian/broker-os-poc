/**
 * Lab 4a-exploratory H3 (hypothesis): one next thing per deal for the agent, the list collapsed behind it.
 * Nobody asked for this; the evidence is "not another task list" (Gong call 45), checklists used by a minority of
 * visitors (Pendo), and agents who never build the file (calls 16, 47). Validation question in cards.lab.ts.
 */
import { useState } from "react";
import { ArrowRight, Check, Upload } from "lucide-react";
import { Btn, Card, Chip, DealLink } from "@/components/kit";
import { toggleChecklistItem, uploadDoc } from "@/domain/actions";
import { nextAction, type NextAction as Next } from "@/domain/lab";
import { brokerOSOn, strictFor } from "@/domain/permissions";
import { useActor, useData, useSession } from "@/domain/store";
import type { Transaction } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";

const KIND_TONE: Record<Next["kind"], "urgent" | "warn" | "info" | "ok" | "muted" | "brand"> = {
  correct: "urgent",
  wait: "muted",
  document: "warn",
  step: "info",
  answer: "info",
  submit: "ok",
};
const KIND_LABEL: Record<Next["kind"], string> = {
  correct: "Fix",
  wait: "Waiting",
  document: "Upload",
  step: "Step",
  answer: "Detail",
  submit: "Submit",
};

/** The card at the top of the agent's deal page. `onSubmit` opens the existing submission wizard. */
export function NextActionCard({ tx, onSubmit, onShowList }: { tx: Transaction; onSubmit: () => void; onShowList: () => void }) {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const strict = strictFor(data, client, tx);
  const next = nextAction(tx, data, strict);
  const isAgent = actor.id === tx.agentId;
  if (!isAgent || !strict) return null;
  return (
    <Card
      className="mb-4 border-primary/30"
      title={
        <span className="flex items-center gap-2">
          <ArrowRight className="size-4 text-primary" /> Next on this file
        </span>
      }
      action={
        <span className="flex items-center gap-2">
          <Chip tone="brand">Hypothesis</Chip>
          <TraceTag id="next-action" />
        </span>
      }
    >
      {next ? (
        <div className="flex flex-wrap items-center gap-3">
          <Chip tone={KIND_TONE[next.kind]}>{KIND_LABEL[next.kind]}</Chip>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{next.title}</span>
            <span className="block text-xs text-muted-foreground">
              {next.because}
              {next.remaining > 0 ? ` · ${next.remaining} more after this` : " · last one"}
            </span>
          </span>
          {next.kind === "document" && next.ruleId && !tx.locked && (
            <Btn size="sm" onClick={() => uploadDoc(tx.id, next.ruleId!, next.title.replace(/^Upload: /, ""))}>
              <Upload className="size-3" /> Upload (demo)
            </Btn>
          )}
          {next.kind === "correct" && next.ruleId && (
            <Btn size="sm" onClick={() => uploadDoc(tx.id, next.ruleId!, next.title.replace(/^Fix and re-upload: /, ""))}>
              <Upload className="size-3" /> Re-upload (demo)
            </Btn>
          )}
          {next.kind === "step" && next.itemId && (
            <Btn size="sm" onClick={() => toggleChecklistItem(tx.id, next.itemId!)}>
              <Check className="size-3" /> Done
            </Btn>
          )}
          {next.kind === "submit" && (
            <Btn size="sm" onClick={onSubmit}>
              Submit for review
            </Btn>
          )}
          <Btn size="sm" variant="ghost" onClick={onShowList}>
            Show the full list
          </Btn>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing open on this file right now.</p>
      )}
    </Card>
  );
}

/** Agent Home: the next thing on each of their deals, soonest closing first. */
export function NextOnYourDeals() {
  const data = useData();
  const actor = useActor();
  const { client } = useSession();
  const [more, setMore] = useState(false);
  if (!brokerOSOn(data, client) || actor.role !== "agent") return null;
  // Critic X16: the same strict rule per deal as the deal page (strictFor), so Home and the card agree.
  const items = data.transactions
    .filter((t) => t.agentId === actor.id && t.status === "active" && !t.filedAt)
    .sort((a, b) => (a.closingDate ?? "9").localeCompare(b.closingDate ?? "9"))
    .map((tx) => ({ tx, next: nextAction(tx, data, strictFor(data, client, tx)) }))
    .filter((x): x is { tx: Transaction; next: Next } => Boolean(x.next))
    .slice(0, more ? 20 : 3);
  if (!items.length) return null;
  return (
    <Card
      title="Next on your deals"
      action={
        <span className="flex items-center gap-2">
          <Chip tone="brand">Hypothesis</Chip>
          <TraceTag id="next-action" />
        </span>
      }
      pad={false}
    >
      <ul className="divide-y divide-border">
        {items.map(({ tx, next }) => (
          <li key={tx.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
            <Chip tone={KIND_TONE[next.kind]}>{KIND_LABEL[next.kind]}</Chip>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{next.title}</span>
              <span className="block text-xs text-muted-foreground">
                <DealLink tx={tx} className="font-normal" /> · {next.because}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <div className="px-4 py-2">
        <Btn size="sm" variant="ghost" onClick={() => setMore(!more)}>
          {more ? "Fewer" : "All deals"}
        </Btn>
      </div>
    </Card>
  );
}
