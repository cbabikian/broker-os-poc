import { PRICING_NOT_SET } from "@/lib/pricing";
import { cn } from "@/lib/utils";

/** The one small label beside every hint that mentions a charge (see src/lib/pricing.ts). */
export function PricingNotSet({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full border border-dashed border-border px-1.5 py-px align-middle text-[10px] font-medium text-muted-foreground",
        className,
      )}
    >
      {PRICING_NOT_SET}
    </span>
  );
}
