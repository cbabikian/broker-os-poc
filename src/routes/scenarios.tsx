/**
 * 4c (I): scripted, resettable scenarios, at least two per AI flow. Each names the persona, starts from a seeded file,
 * lists the steps and says what the AI should find (a promise the fixtures keep: tests/aiScenarios.test.ts checks it).
 * A demo tool, not a product feature: the trace labels it a design choice. Reset restores that one deal's subtree.
 */
import { aiHidden, aiOn } from "@/domain/aiVisibility";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Play, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { Btn, Card, Chip, PageHeader } from "@/components/kit";
import { lwaSignInPassword, lwaSignOut, resetOnboarding, resetScenario, setActor, setClient, setLicense } from "@/domain/actions";
import { DEMO_PASSWORD } from "@/domain/seed.5";
import { ONB_SCENARIOS, type OnbScenario } from "@/features/lwa/scenarios";
import { personOf } from "@/domain/format";
import { resetDemo, useData } from "@/domain/store";
import { ACCESS_SCENARIOS, type AccessScenario } from "@/features/access/scenarios";
import { SCENARIOS, type Scenario } from "@/features/ai/scenarios";
import { Ai4cTag } from "@/features/ai/Ai4cBits";
import { TraceTag } from "@/trace/TraceUI";
import { WalksSection } from "@/features/story/WalksSection";

export const Route = createFileRoute("/scenarios")({
  head: () => ({ meta: [{ title: "Scenarios | Broker OS" }] }),
  component: Scenarios,
});

const FLOW: Record<Scenario["flow"], string> = { E: "First look", F: "Amendment reader", G: "Phase answers", H: "Payout reconciliation" };

function Scenarios() {
  const data = useData();
  return (
    <FoundationShell>
      <PageHeader
        title="Scenarios"
        subtitle="Scripted walks through the prototype. Start one as its persona; reset puts the data back the way the demo seeds it."
        actions={<Ai4cTag />}
      />
      {!aiHidden() && (
      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <TraceTag id="ai-discoverability" />
        <span>
          {aiOn(data) ? "AI document review is on." : "AI document review is off: every AI surface shows its price card instead."}
        </span>
        {!aiOn(data) && (
          <Btn size="sm" variant="outline" onClick={() => setLicense("aiReview", true)}>
            Turn it on
          </Btn>
        )}
      </div>
      )}
      <WalksSection />
      <OnboardingScenarios />
      <AccessScenarios />
      {!aiHidden() && (
      <>
      <h2 className="mb-1 mt-8 text-lg font-semibold">AI reads the file (4c)</h2>
      <p className="mb-3 text-sm text-muted-foreground">Scripted walks through the AI, two or more per flow.</p>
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
                    if (!aiOn(data)) setLicense("aiReview", true);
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
      </>
      )}
    </FoundationShell>
  );
}

const TAG_TONE: Record<OnbScenario["tag"], "info" | "brand" | "muted"> = { Changed: "info", "New platform work": "brand", "Today, kept": "muted" };

/** Phase 5: getting people in. Each walk says what happens today and whether the prototype keeps, changes or adds to it. */
function OnboardingScenarios() {
  const navigate = useNavigate();
  const start = (sc: OnbScenario) => {
    // Every walk starts from the seeded accounts and invitations, so one walk never spoils the next.
    resetOnboarding();
    if (sc.persona) {
      setActor(sc.persona);
      setClient("all");
    } else {
      lwaSignOut();
      if (sc.signInAs) lwaSignInPassword(sc.signInAs, DEMO_PASSWORD);
    }
    void navigate(sc.start as never);
  };
  return (
    <section data-testid="onboarding-scenarios">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">Getting people in (phase 5)</h2>
        <Chip tone="muted">Simulated: nothing is sent, no real provider is called</Chip>
        <span className="flex-1" />
        <Btn
          size="sm"
          variant="outline"
          onClick={() => {
            resetOnboarding();
            toast.success("Accounts, invitations and providers are back to the seed");
          }}
        >
          <RotateCcw className="size-3.5" /> Reset onboarding data
        </Btn>
      </div>
      <p className="mb-3 text-sm text-muted-foreground">
        Twelve walks across the seven flows. Starting one puts the accounts and invitations back to the seed first. The sign-in screens stand alone (the person is not inside yet) with a prototype inbox beside them that shows the emails and codes they would receive.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {ONB_SCENARIOS.map((sc) => (
          <Card key={sc.id} title={sc.title} action={<><Chip tone={TAG_TONE[sc.tag]}>{sc.tag}</Chip><TraceTag id={sc.feature} /></>}>
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              {sc.steps.map((st, i) => (
                <li key={i}>{st}</li>
              ))}
            </ol>
            <p className="mt-2 rounded-lg bg-brand-soft/40 px-3 py-2 text-xs">
              <b>Should happen:</b> {sc.expect}
            </p>
            <p className="mt-1.5 px-3 text-xs text-muted-foreground">
              <b>Today:</b> {sc.today}
            </p>
            <div className="mt-3">
              <Btn size="sm" onClick={() => start(sc)}>
                <Play className="size-3.5" /> Start{sc.persona ? ` as ${sc.persona[0]!.toUpperCase()}${sc.persona.slice(1)}` : sc.signInAs ? " signed in as Harper" : " signed out"}
              </Btn>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}

/** Phase 6: access built around the person. Starting a walk resets the demo data. */
function AccessScenarios() {
  const navigate = useNavigate();
  const data = useData();
  const start = (sc: AccessScenario) => {
    resetDemo();
    setActor(sc.persona);
    setClient("all");
    void navigate(sc.start as never);
  };
  return (
    <section className="mt-8" data-testid="access-scenarios">
      <h2 className="mb-1 text-lg font-semibold">People, roles, products and offices (phase 6)</h2>
      <p className="mb-3 text-sm text-muted-foreground">Eight walks. Starting one resets the demo data so one walk never spoils the next.</p>
      <div className="grid gap-4 md:grid-cols-2">
        {ACCESS_SCENARIOS.map((sc) => (
          <Card key={sc.id} title={sc.title} action={<><Chip tone={sc.tag === "Changed" ? "info" : "brand"}>{sc.tag}</Chip><TraceTag id={sc.feature} /></>}>
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              {sc.steps.map((st, i) => (
                <li key={i}>{st}</li>
              ))}
            </ol>
            <p className="mt-2 rounded-lg bg-brand-soft/40 px-3 py-2 text-xs">
              <b>Should happen:</b> {sc.expect}
            </p>
            <p className="mt-1.5 px-3 text-xs text-muted-foreground">
              <b>Today:</b> {sc.today}
            </p>
            <div className="mt-3">
              <Btn size="sm" onClick={() => start(sc)}>
                <Play className="size-3.5" /> Start as {data.people.find((p) => p.id === sc.persona)?.name.split(" ")[0] ?? sc.persona}
              </Btn>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
