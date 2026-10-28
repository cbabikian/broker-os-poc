import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/** Small, subdued marker for future-state previews (capacity/waitlist, Aspen summaries). */
export function PreviewTag() {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" tabIndex={0} className="cursor-default border-border px-1.5 py-0 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Preview
          </Badge>
        </TooltipTrigger>
        <TooltipContent>Preview of a future capability.</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
