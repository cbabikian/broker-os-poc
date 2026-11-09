/**
 * 4c (I): scripted, resettable scenarios, at least two per AI flow. Each names the persona, starts from a seeded file,
 * lists the steps and says what the AI should find (a promise the fixtures keep: tests/aiScenarios.test.ts checks it).
 * A demo tool, not a product feature: the trace labels it a design choice. Reset restores that one deal's subtree.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { Play, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { Btn, Card, Chip, PageHeader } from "@/components/kit";
import { resetScenario, setActor, setLicense } from "@/domain/actions";
import { personOf } from "@/domain/format";
import { useData } from "@/domain/store";
import { SCENARIOS, type Scenario } from "@/features/ai/scenarios";
import { Ai4cTag } from "@/features/ai/Ai4cBits";
import { TraceTag } from "@/trace/TraceUI";

export const Route = createFileRoute("/scenarios")({
  head: () => ({ meta: [{ title: "Scenarios | Broker OS" }] }),
  component: Scenarios,
});

const FLOW: Record<Scenario["flow"], string> = { E: "First look", F: "Amendment reader", G: "Phase answers", H: "Funding reconciliation" };

function Scenarios() {
  const data = useData();
  return (
    <FoundationShell>
      <PageHeader
        title="Scenarios"
        subtitle="Scripted walks through the AI, two or more per flow. Start one as its persona; reset puts that file back the way the demo seeds it."
        actions={<Ai4cTag />}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <TraceTag id="ai-discoverability" />
        <span>
          {data.licenses.aiReview ? "AI document review is on." : "AI document review is off: every AI surface shows its price card instead."}
        </span>
        {!data.licenses.aiReview && (
          <Btn size="sm" variant="outline" onClick={() => setLicense("aiReview", true)}>
            Turn it on
          </Btn>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {SCENARIOS.map((s) => {
          const tx = data.transactions.find((t) => t.id === s.txId);
          const persona = personOf(data, s.persona);
          return (
            <Card key={s.id} title={s.title} action={<Chip tone="brand">{FLOW[s.flow]}</Chip>}>
              <p className="text-xs text-muted-foreground">
                As <span className="font-medium text-foreground">{persona?.name ?? s.persona}</span> ({persona?.title}) · {tx?.address ?? s.txId}
              </p>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
                {s.steps.map((st, i) => (
                  <li key={i}>{st}</li>
                ))}
              </ol>
              <p className="mt-2 rounded-lg bg-brand-soft/40 px-3 py-2 text-xs">
                <Sparkles className="mr-1 inline size-3 text-brand" />
                <span className="font-medium">What the AI should find:</span> {s.expect}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  to={s.start.to}
                  params={s.start.params ?? {}}
                  {...(s.start.search ? { search: s.start.search } : {})}
                  onClick={() => {
                    setActor(s.persona);
                    if (!data.licenses.aiReview) setLicense("aiReview", true);
                  }}
                >
                  <Btn size="sm">
                    <Play className="size-3" /> Start as {persona?.name.split(" ")[0] ?? s.persona}
                  </Btn>
                </Link>
                <Btn
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    resetScenario(s.txId);
                    toast(`${tx?.address ?? s.txId} reset to the seed`);
                  }}
                >
                  <RotateCcw className="size-3" /> Reset this file
                </Btn>
              </div>
            </Card>
          );
        })}
      </div>
    </FoundationShell>
  );
}
