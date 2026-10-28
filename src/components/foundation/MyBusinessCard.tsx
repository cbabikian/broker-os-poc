import { useState } from "react";
import { ArrowRight, Briefcase, Home } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";

type Deal = {
  id: string;
  address: string;
  line: string;
  progress?: { done: number; total: number } | undefined;
  tag?: string | undefined;
  status: string;
  statusTone: "urgent" | "warn" | "ok" | "muted";
  summary?:
    | {
        parties: string;
        dates: string[];
        milestones: { label: string; done: boolean }[];
      }
    | undefined;
};

const deals: Deal[] = [
  {
    id: "oak",
    address: "1234 Oak Meadow Dr",
    line: "Purchase · Closing 9/18/2026",
    progress: { done: 6, total: 10 },
    status: "Missing 2 documents",
    statusTone: "urgent",
    summary: {
      parties: "Buyer: Daniel & Amy Cortez · Seller: R. Whitfield",
      dates: ["Under contract 8/12/2026", "Inspection complete 8/22/2026", "Closing 9/18/2026"],
      milestones: [
        { label: "Offer accepted", done: true },
        { label: "Inspection", done: true },
        { label: "Appraisal", done: true },
        { label: "Disclosures uploaded", done: false },
        { label: "Final walkthrough", done: false },
      ],
    },
  },
  {
    id: "maple",
    address: "5678 Maple Ridge Ln",
    line: "Listing · Active",
    tag: "Marketing",
    status: "7 days left",
    statusTone: "warn",
    summary: {
      parties: "Seller: The Nguyen Family",
      dates: ["Listed 8/26/2026", "Agreement expires 11/26/2026"],
      milestones: [
        { label: "Listing agreement signed", done: true },
        { label: "Photos uploaded", done: false },
        { label: "MLS syndication", done: false },
      ],
    },
  },
  {
    id: "sunset",
    address: "9101 Sunset Blvd #4B",
    line: "Purchase · Closing 9/30/2026",
    progress: { done: 8, total: 10 },
    status: "On Track",
    statusTone: "ok",
    summary: {
      parties: "Buyer: Marcus Hale · Seller: Lakeview Holdings LLC",
      dates: ["Under contract 8/28/2026", "Closing 9/30/2026"],
      milestones: [
        { label: "Offer accepted", done: true },
        { label: "Inspection", done: true },
        { label: "Financing cleared", done: true },
        { label: "Final walkthrough", done: false },
      ],
    },
  },
  {
    id: "river",
    address: "2222 River View Ct",
    line: "Listing · Pending",
    status: "Under Contract",
    statusTone: "muted",
    summary: {
      parties: "Seller: Karen Boyd · Buyer represented by Lone Star Realty",
      dates: ["Listed 7/15/2026", "Offer accepted 8/30/2026"],
      milestones: [
        { label: "Offer accepted", done: true },
        { label: "Option period", done: true },
        { label: "Buyer financing", done: false },
      ],
    },
  },
];

const extraDeals: Deal[] = [
  {
    id: "cedar",
    address: "3344 Cedar Hollow Dr",
    line: "Listing · Active",
    tag: "Marketing",
    status: "Agreement expiring",
    statusTone: "warn",
  },
  {
    id: "brazos",
    address: "770 Brazos St #12",
    line: "Purchase · Closing 10/14/2026",
    progress: { done: 3, total: 10 },
    status: "Early stage",
    statusTone: "muted",
  },
];

const statusClasses = {
  urgent: "text-urgent",
  warn: "text-warn",
  ok: "text-ok",
  muted: "text-muted-foreground",
} as const;

function DealRow({ deal, onClick }: { deal: Deal; onClick?: (() => void) | undefined }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className="flex w-full items-center gap-2.5 rounded-lg border border-transparent px-2 py-1 text-left transition-colors hover:border-border hover:bg-secondary/60 disabled:cursor-default disabled:hover:border-transparent disabled:hover:bg-transparent"
    >
      <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground">
        <Home className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold leading-tight">
          {deal.address}
          <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
            · {deal.line}
          </span>
        </span>
        {deal.progress ? (
          <span className="mt-0.5 flex items-center gap-2">
            <span className="h-1.5 w-24 overflow-hidden rounded-full bg-secondary">
              <span
                className="block h-full rounded-full bg-primary"
                style={{ width: `${(deal.progress.done / deal.progress.total) * 100}%` }}
              />
            </span>
            <span className="text-[11px] text-muted-foreground">
              {deal.progress.done} of {deal.progress.total}
            </span>
          </span>
        ) : null}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {deal.tag ? (
          <span className="rounded-full bg-info-soft px-2 py-0.5 text-[11px] font-semibold text-info">
            {deal.tag}
          </span>
        ) : null}
        <span className={`text-[11px] font-semibold ${statusClasses[deal.statusTone]}`}>
          {deal.status}
        </span>
      </span>
    </button>
  );
}

export function MyBusinessCard() {
  const [openId, setOpenId] = useState<string | null>(null);
  const [pipelineOpen, setPipelineOpen] = useState(false);
  const active = deals.find((d) => d.id === openId) ?? null;

  return (
    <section className="priority-card flex flex-col px-5 py-4">
      <div className="mb-1 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-ok-soft text-ok">
            <Briefcase className="size-4" />
          </span>
          <h2 className="text-lg font-bold tracking-tight">My Business</h2>
        </div>
        <button
          type="button"
          onClick={() => setPipelineOpen(true)}
          className="text-sm font-semibold text-primary hover:underline"
        >
          View pipeline →
        </button>
      </div>

      <div className="mt-2 flex flex-col gap-1">
        {deals.map((deal) => (
          <DealRow key={deal.id} deal={deal} onClick={() => setOpenId(deal.id)} />
        ))}
      </div>

      <Dialog open={Boolean(active)} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent>
          {active ? (
            <>
              <DialogHeader>
                <DialogTitle>{active.address}</DialogTitle>
                <DialogDescription>{active.line}</DialogDescription>
              </DialogHeader>
              {active.summary ? (
                <div className="space-y-4 text-sm">
                  <p className="text-muted-foreground">{active.summary.parties}</p>
                  <div>
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Key dates
                    </p>
                    <ul className="space-y-1">
                      {active.summary.dates.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Milestones
                    </p>
                    <ul className="space-y-1">
                      {active.summary.milestones.map((m) => (
                        <li
                          key={m.label}
                          className={m.done ? "text-ok" : "text-muted-foreground"}
                        >
                          {m.done ? "✓" : "○"} {m.label}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : null}
              <DialogFooter>
                <Button
                  onClick={() =>
                    toast(`This would open ${active.address} in Deal Tracker`)
                  }
                >
                  Open in Deal Tracker
                  <ArrowRight className="size-4" />
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Sheet open={pipelineOpen} onOpenChange={setPipelineOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>My Pipeline</SheetTitle>
            <SheetDescription>6 active transactions and listings</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-1 px-4 pb-6">
            {[...deals, ...extraDeals].map((deal) => (
              <DealRow key={deal.id} deal={deal} />
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </section>
  );
}
