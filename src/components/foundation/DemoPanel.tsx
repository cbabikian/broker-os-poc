import { setPolished, usePolished } from "@/lib/polish";
import { Link } from "@tanstack/react-router";
import { FlaskConical, RotateCcw } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import {
  setActor,
  setBackOffice,
  setCapTracking,
  setCommunity,
  setCommunityFeed,
  setClient,
  setAiOnUpload,
  setLicense,
  setReviewTiers,
  setAiHiddenForDemo, setShowEarlierPhases,
  setSubmitMode,
} from "@/domain/actions";
import { ROLE_LABEL } from "@/domain/permissions";
import { resetDemo, useData, useSession } from "@/domain/store";
import { cn } from "@/lib/utils";
import { VersionSwitch } from "@/components/VersionSwitch";
import { TraceToggle } from "@/trace/TraceUI";
import { Sparkles } from "lucide-react";
import { withPricing } from "@/lib/pricing";

/** Demo-only controls: persona, ownership, licenses, brokerage settings, scenarios, reset. */
const PERSONAS = ["jordan", "ava", "farah", "priya", "marcus", "grace", "melissa", "mia", "agent-6"];

export function DemoPanel() {
  const polished = usePolished();
  const data = useData();
  const session = useSession();
  const scenarios = data.transactions.filter((t) => t.scenario);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Demo controls"
          title="Demo controls: persona, phase, evidence tags, settings, reset"
          className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <FlaskConical className="size-5" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[380px] rounded-[20px] p-0">
        <div className="max-h-[80vh] overflow-y-auto p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Prototype
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {session.showEarlierPhases && <VersionSwitch />}
            <TraceToggle />
            <Link
              to="/trace"
              search={{}}
              className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-secondary"
            >
              Evidence trace
            </Link>
          </div>

          <div className="mt-3 flex items-center gap-3 rounded-xl border border-border bg-secondary/40 px-3 py-2.5">
            <Sparkles className={cn("size-4 shrink-0", session.aiHidden ? "text-muted-foreground" : "text-brand")} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">AI recommendations</span>
              <span className="block text-xs text-muted-foreground">
                {session.aiHidden ? "Hidden everywhere: no AI panels, badges, summaries or upsell cards." : "Shown where the licence allows."}
              </span>
            </span>
            <Switch aria-label="AI recommendations" checked={!session.aiHidden} onCheckedChange={(v) => setAiHiddenForDemo(!v)} />
          </div>

          <label className="mt-2 flex items-center gap-3 rounded-xl border border-border px-3 py-2 text-xs">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Polished view</span>
              <span className="block text-muted-foreground">{polished ? "On: Broker OS chips, evidence tags, prototype notes and the Simulated / Not built labels are hidden. Say out loud what is simulated." : "Hide Broker OS chips, evidence tags, prototype notes and the Simulated / Not built labels."}</span>
            </span>
            <Switch aria-label="Polished view" checked={polished} onCheckedChange={(v) => setPolished(v)} />
          </label>

          <label className="mt-2 flex items-center gap-3 rounded-xl border border-border px-3 py-2 text-xs">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Earlier phases</span>
              <span className="block text-muted-foreground">Frozen phases 1–3, kept as they were (older wording).</span>
            </span>
            <Switch aria-label="Earlier phases" checked={Boolean(session.showEarlierPhases)} onCheckedChange={(v) => setShowEarlierPhases(v)} />
          </label>

          <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Viewing as
          </p>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {PERSONAS.map((id) => {
              const p = data.people.find((x) => x.id === id);
              if (!p) return null;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActor(id)}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-left text-sm transition-colors",
                    session.actorId === id
                      ? "border-primary bg-accent"
                      : "border-border hover:bg-secondary",
                  )}
                >
                  <span className="block font-medium">{p.name}</span>
                  <span className="block text-xs text-muted-foreground">{p.title}</span>
                </button>
              );
            })}
          </div>

          <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Licenses & settings
          </p>
          <div className="mt-2 space-y-2.5 text-sm">
            <Row label="Broker OS licensed" hint="Strict rules module + operating layer">
              <Switch
                checked={data.licenses.brokerOS}
                onCheckedChange={(v) => setLicense("brokerOS", v)}
              />
            </Row>
            <Row label="Personal client only" hint="Off = View all (the default). On = the agent's own client, Light Transact">
              <Switch
                checked={session.client === "personal"}
                onCheckedChange={(v) => setClient(v ? "personal" : "all")}
              />
            </Row>
            {!session.aiHidden && (
            <Row
              label="AI document review"
              hint={withPricing(`Metered add-on · ${(data.aiCalls ?? []).length} metered calls on record`)}
            >
              <Switch
                checked={data.licenses.aiReview}
                onCheckedChange={(v) => setLicense("aiReview", v)}
              />
            </Row>
            )}
            {!session.aiHidden && data.licenses.aiReview && (
              <Row
                label="AI pre-review on upload"
                hint={withPricing("Every landing document is pre-reviewed (metered)")}
              >
                <Switch
                  checked={data.settings.aiOnUpload ?? true}
                  onCheckedChange={(v) => setAiOnUpload(v)}
                />
              </Row>
            )}
            <Row label="Block submission" hint="Off = warn but allow">
              <Switch
                checked={data.settings.submitMode === "block"}
                onCheckedChange={(v) => setSubmitMode(v ? "block" : "warn")}
              />
            </Row>
            <Row label="Two-tier review" hint="Preliminary review, then broker approval">
              <Switch
                checked={data.settings.reviewTiers === 2}
                onCheckedChange={(v) => setReviewTiers(v ? 2 : 1)}
              />
            </Row>
            <Row label="Uses Lone Wolf Back Office" hint="Off = QuickBooks sync">
              <Switch checked={data.settings.backOffice} onCheckedChange={setBackOffice} />
            </Row>
            <Row
              label="Community module"
              hint="Broadcast first: office news, recognition, banner"
            >
              <Switch checked={data.settings.community} onCheckedChange={setCommunity} />
            </Row>
            {data.settings.community && (
              <Row
                label="Community feed"
                hint="Haves & wants, open houses (optional; posts fell 64% in the cohort)"
              >
                <Switch checked={data.settings.communityFeed} onCheckedChange={setCommunityFeed} />
              </Row>
            )}
            <Row
              label="Cap tracking module"
              hint="On by default: cap ledger, split cut to the remainder, cap notices. Only the managing broker can switch it."
            >
              <Switch
                checked={Boolean(data.settings.capTracking)}
                onCheckedChange={setCapTracking}
              />
            </Row>
          </div>

          <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Scenarios
          </p>
          <ul className="mt-2 space-y-1">
            {scenarios.map((t) => (
              <li key={t.id}>
                <Link
                  to="/transactions/$txId"
                  params={{ txId: t.id }}
                  search={{}}
                  className="block rounded-lg px-2 py-1.5 text-sm hover:bg-secondary"
                >
                  <span className="font-medium">{t.scenario}</span>
                  <span className="block text-xs text-muted-foreground">{t.address}</span>
                </Link>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={() => resetDemo()}
            className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full border border-border py-2 text-sm font-medium hover:bg-secondary"
          >
            <RotateCcw className="size-4" /> Reset demo data
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="font-medium text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      {children}
    </div>
  );
}
