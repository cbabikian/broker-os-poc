import { useState } from "react";
import { ArrowLeft, FileWarning, Home, SendHorizonal, UserX } from "lucide-react";
import { toast } from "sonner";
import type { ElementType } from "react";

type Summary = {
  id: string;
  icon: ElementType;
  title: string;
  meta?: string;
  link: string;
  action: () => void;
};

type Reply = { text: string; draft?: boolean };

const replies: { match: string[]; chip: string; reply: Reply }[] = [
  {
    chip: "Summarize my day",
    match: ["summar", "my day", "today"],
    reply: {
      text: "You have 1 meeting (9 AM Team Huddle), 3 tasks due, 2 events, and 1 closing this week. Your most urgent item is a missing disclosure on 1234 Oak Meadow Dr, due today.",
    },
  },
  {
    chip: "Show my pipeline",
    match: ["pipeline", "transaction", "deals"],
    reply: {
      text: "You have 4 active transactions. 1234 Oak Meadow Dr and 9101 Sunset Blvd #4B are under contract and closing this month. 5678 Maple Ridge Ln and 2222 River View Ct are active/pending listings.",
    },
  },
  {
    chip: "What needs my attention?",
    match: ["attention", "urgent", "open items"],
    reply: {
      text: "You have 4 open items: a missing disclosure (due today), an overdue buyer follow-up, a compliance acknowledgement (due in 3 days), and listing photos needed. Want me to open any of these?",
    },
  },
  {
    chip: "Draft a follow up email",
    match: ["draft", "email", "follow up", "follow-up"],
    reply: {
      draft: true,
      text: "Subject: Great connecting — next steps\n\nHi James & Sarah,\n\nThank you again for taking the time to tour homes with me this week. I'd love to set up a quick 15-minute call to talk through what you liked, refine the search, and map out timing before rates shift.\n\nWould Thursday at 4:00 PM work? Happy to find another time if that's tight.\n\nBest,\nMelissa Davis\nSummit Realty Group",
    },
  },
];

const fallback: Reply = {
  text: "I can help summarize your day, pipeline, or what needs attention — try one of the suggestions above, or ask me something specific about your transactions or schedule.",
};

export function AspenBody({
  onOpenAttentionItem,
  onOpenClosings,
}: {
  onOpenAttentionItem?: (id: string) => void;
  onOpenClosings?: () => void;
}) {
  const [input, setInput] = useState("");
  const [conversation, setConversation] = useState<{ question: string; reply: Reply } | null>(null);

  const summaries: Summary[] = [
    {
      id: "doc",
      icon: FileWarning,
      title: "Disclosure is missing for 1234 Oak Meadow Dr",
      meta: "Due today",
      link: "View item →",
      action: () => onOpenAttentionItem?.("doc"),
    },
    {
      id: "followup",
      icon: UserX,
      title: "Follow-up with James & Sarah is overdue",
      meta: "1 day overdue",
      link: "View item →",
      action: () => onOpenAttentionItem?.("followup"),
    },
    {
      id: "closing",
      icon: Home,
      title: "You have 1 closing this week",
      link: "View closing →",
      action: () => onOpenClosings?.(),
    },
  ];

  function ask(text: string) {
    const q = text.trim();
    if (!q) return;
    const lower = q.toLowerCase();
    const hit = replies.find((r) => r.chip.toLowerCase() === lower || r.match.some((m) => lower.includes(m)));
    setConversation({ question: q, reply: hit?.reply ?? fallback });
    setInput("");
  }

  return (
    <div className="flex flex-1 flex-col gap-3 px-4 py-3">
      {conversation ? (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setConversation(null)}
            className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" /> New chat
          </button>
          <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-secondary px-3 py-2 text-xs text-foreground">
            {conversation.question}
          </p>
          <div className="max-w-[92%] rounded-2xl rounded-bl-sm border border-border bg-card px-3 py-2 text-xs leading-relaxed text-foreground">
            <p className="whitespace-pre-line">{conversation.reply.text}</p>
            {conversation.reply.draft ? (
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => toast("This would insert the draft into your email composer")}
                  className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90"
                >
                  Insert into Draft
                </button>
                <button
                  type="button"
                  onClick={() => toast("Draft copied to clipboard")}
                  className="rounded-full border border-border px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-secondary"
                >
                  Copy
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          <div>
            <p className="text-sm font-semibold text-foreground">Good morning, Melissa.</p>
            <p className="text-xs text-muted-foreground">
              Here are 3 things I&apos;d look at first today.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            {summaries.map((s) => {
              const Icon = s.icon;
              return (
                <div
                  key={s.id}
                  className="flex items-start gap-2 rounded-lg border border-border bg-secondary/40 px-2.5 py-2"
                >
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md bg-card text-primary">
                    <Icon className="size-3" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold leading-snug text-foreground">{s.title}</p>
                    {s.meta ? (
                      <p className="text-[11px] text-muted-foreground">{s.meta}</p>
                    ) : null}
                    <button
                      type="button"
                      onClick={s.action}
                      className="mt-0.5 text-[11px] font-semibold text-primary hover:underline"
                    >
                      {s.link}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <div className="mt-auto">
        <p className="text-[11px] font-semibold text-muted-foreground">How can I help you today?</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {replies.map((r) => (
            <button
              key={r.chip}
              type="button"
              onClick={() => ask(r.chip)}
              className="rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-secondary"
            >
              {r.chip}
            </button>
          ))}
        </div>

        <form
          className="mt-2 flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Aspen anything..."
            aria-label="Ask Aspen anything"
            className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
          />
          <button
            type="submit"
            aria-label="Send"
            className="rounded-full p-1 text-primary transition-colors hover:bg-secondary"
          >
            <SendHorizonal className="size-3.5" />
          </button>
        </form>
        <p className="mt-1.5 text-[10px] text-muted-foreground">
          Aspen can make mistakes. Verify important information.
        </p>
      </div>
    </div>
  );
}
