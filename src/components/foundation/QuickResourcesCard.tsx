import { useState, type ElementType } from "react";
import {
  BookOpen,
  ClipboardList,
  GraduationCap,
  Megaphone,
  Phone,
  ScrollText,
} from "lucide-react";
import { toast } from "sonner";
import { SummitMark } from "./SummitMark";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

type Resource = { id: string; label: string; icon: ElementType };

const visibleResources: Resource[] = [
  { id: "arc", label: "Agent Resource Center", icon: BookOpen },
  { id: "policies", label: "Brokerage Policies", icon: ScrollText },
  { id: "checklists", label: "Transaction Checklists", icon: ClipboardList },
  { id: "directory", label: "Office Phone Directory", icon: Phone },
];

const extraResources: Resource[] = [
  { id: "toolkit", label: "New Agent Marketing Toolkit", icon: Megaphone },
  { id: "ce", label: "CE Credit Tracker", icon: GraduationCap },
];

export function QuickResourcesCard() {
  const [allOpen, setAllOpen] = useState(false);

  function renderRow(r: Resource) {
    const Icon = r.icon;
    return (
      <button
        key={r.id}
        type="button"
        onClick={() => toast(`This would open ${r.label}`)}
        className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-secondary active:bg-secondary/80"
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          <Icon className="size-3.5" />
        </span>
        <span className="truncate text-sm font-medium">{r.label}</span>
      </button>
    );
  }

  return (
    <section className="surface-card px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight">Quick Resources</h2>
        <button
          type="button"
          onClick={() => setAllOpen(true)}
          className="text-xs font-semibold text-primary hover:underline"
        >
          View all →
        </button>
      </div>

      <div className="mt-1 flex flex-col">{visibleResources.map(renderRow)}</div>

      <div className="mt-2 flex items-center gap-1.5 border-t border-border pt-2 text-[11px] leading-tight text-muted-foreground">
        <SummitMark className="size-3.5 rounded-[4px]" />
        <p>
          <span className="font-medium text-brand">Summit Realty Group</span> · prototype content
          for demonstration
        </p>
      </div>

      <Sheet open={allOpen} onOpenChange={setAllOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Quick Resources</SheetTitle>
            <SheetDescription>Tools and references for Summit Realty Group agents.</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col px-4 pb-6">
            {[...visibleResources, ...extraResources].map(renderRow)}
          </div>
        </SheetContent>
      </Sheet>
    </section>
  );
}
