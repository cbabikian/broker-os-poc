import { createFileRoute } from "@tanstack/react-router";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import { GreetingRow } from "@/components/foundation/GreetingRow";
import { TodayCard } from "@/components/foundation/TodayCard";
import { NeedsAttentionCard } from "@/components/foundation/NeedsAttentionCard";
import { MyBusinessCard } from "@/components/foundation/MyBusinessCard";
import { BrokerageCommunityCard } from "@/components/foundation/BrokerageCommunityCard";
import { BrokerageCommunicationsCard } from "@/components/foundation/BrokerageCommunicationsCard";
import { UpcomingEventsCard } from "@/components/foundation/UpcomingEventsCard";
import { MiniCalendar } from "@/components/foundation/MiniCalendar";
import { QuickResourcesCard } from "@/components/foundation/QuickResourcesCard";
import { LocalContextSection } from "@/components/foundation/LocalContextSection";
import { IndustryNewsSection } from "@/components/foundation/IndustryNewsSection";
import { BannerCarousel } from "@/components/foundation/BannerCarousel";
import { AspenBody } from "@/components/foundation/AspenBody";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Role } from "@/lib/roles";
import { toast } from "sonner";
import { useActingActor, useHomeOffice, useHomeRole, useViewingContext } from "@/prd03/HomeStateProvider";
import { homeCityForUnit } from "@/prd03/access";
import { getUnit } from "@/prd03/orgScope";
import { usePrd03Data } from "@/prd03/store";
import { isGoing } from "@/prd03/home/homeFeed";
import { setHomeGoing } from "@/prd03/home/homeActions";

const MIXER_ID = "home-mixer";


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BrokerOS Home | Foundation" },
      {
        name: "description",
        content:
          "BrokerOS Home: the personalized daily command center for agents and brokers inside Foundation.",
      },
      { property: "og:title", content: "BrokerOS Home | Foundation" },
      {
        property: "og:description",
        content:
          "Transactions, tasks, brokerage feed, events, and market context in one daily dashboard.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [acknowledged, setAcknowledged] = useState<string[]>([]);
  const acknowledge = (id: string) =>
    setAcknowledged((prev) => (prev.includes(id) ? prev : [...prev, id]));

  // The Fall Agent Mixer RSVP is the shared Calendar record for Melissa (one source of truth).
  const prd03 = usePrd03Data();
  const mixerGoing = isGoing(prd03.rsvps, MIXER_ID, null);
  const setMixerGoing = (going: boolean) => setHomeGoing(prd03, MIXER_ID, null, going);
  const [attentionFocus, setAttentionFocus] = useState<string | null>(null);
  const [todayFocus, setTodayFocus] = useState<string | null>(null);
  const clearAttentionFocus = useCallback(() => setAttentionFocus(null), []);
  const clearTodayFocus = useCallback(() => setTodayFocus(null), []);

  const [role, setRole] = useHomeRole();
  const [demoEmpty, setDemoEmpty] = useState(false);
  const [loading, setLoading] = useState(true);

  const [office] = useHomeOffice();
  const [contextId, setContextId] = useViewingContext();
  const actor = useActingActor();
  const dallasToastShown = useRef(false);
  // The selected context maps to Home's city content; loading only runs when the city changes.
  const handleContextChange = (unitId: string) => {
    if (unitId === contextId) return;
    const nextCity = homeCityForUnit(actor, unitId);
    setContextId(unitId);
    if (nextCity === office.id) return;
    setLoading(true);
    if (nextCity === "dallas" && !dallasToastShown.current) {
      dallasToastShown.current = true;
      toast(
        `Dashboard content updated for ${getUnit(actor.org, unitId)?.name ?? "Dallas North Office"} — in the full product, your entire Home view would personalize by office, region, and role.`
      );
    }
  };

  useEffect(() => {
    if (!loading) return;
    const t = setTimeout(() => setLoading(false), 500);
    return () => clearTimeout(t);
  }, [loading]);

  return (
    <FoundationShell
      role={role}
      onRoleChange={setRole}
      aspenBody={
        <AspenBody
          onOpenAttentionItem={(id) => setAttentionFocus(id)}
          onOpenClosings={() => setTodayFocus("closings")}
        />
      }
      aspenExtras={
        <>
          <MiniCalendar empty={demoEmpty} />
          <UpcomingEventsCard
            empty={demoEmpty}
            mixerGoing={mixerGoing}
            onMixerRsvp={() => setMixerGoing(true)}
          />
          <QuickResourcesCard />
        </>
      }
    >
      <h1 className="sr-only">BrokerOS Home</h1>
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <div className="flex items-center justify-between gap-3">
          <GreetingRow office={office} onContextChange={handleContextChange} />
          <button
            type="button"
            onClick={() => setDemoEmpty((v) => !v)}
            className="shrink-0 self-start rounded-full border border-dashed border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary active:bg-secondary/80"
          >
            Demo: empty states {demoEmpty ? "on" : "off"}
          </button>
        </div>

        {loading ? (
          <div className="flex animate-pulse flex-col gap-6" aria-hidden>
            <div className="h-[132px] rounded-2xl bg-muted" />
            <div className="h-20 rounded-xl bg-muted" />
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="h-56 rounded-xl bg-muted" />
              <div className="h-56 rounded-xl bg-muted" />
            </div>
            <div className="h-64 rounded-xl bg-muted" />
          </div>
        ) : (
        <div className="flex animate-in flex-col gap-6 fade-in duration-300">
        <BannerCarousel mixerGoing={mixerGoing} onMixerRsvp={() => setMixerGoing(true)} />

        <TodayCard focusKey={todayFocus} onFocusHandled={clearTodayFocus} role={role} empty={demoEmpty} />


        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <NeedsAttentionCard
            policyAcknowledged={acknowledged.includes("policy")}
            onPolicyAcknowledged={() => acknowledge("policy")}
            focusId={attentionFocus}
            onFocusHandled={clearAttentionFocus}
            role={role}
            empty={demoEmpty}
          />
          <MyBusinessCard />
        </div>

        <BrokerageCommunityCard role={role} />

        <BrokerageCommunicationsCard acknowledged={acknowledged} onAcknowledge={acknowledge} />

        <LocalContextSection officeId={office.id} />
        <IndustryNewsSection />
        </div>
        )}
      </div>
    </FoundationShell>
  );
}
