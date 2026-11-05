import { Link } from "@tanstack/react-router";
import { MessagesSquare } from "lucide-react";
import { Card, Chip } from "@/v3/components/kit";
import { personOf, relDay } from "@/v3/domain/format";
import { useActor, useData } from "@/v3/domain/store";
import type { Channel, Post } from "@/v3/domain/types";
import { TraceTag } from "@/v3/trace/TraceUI";

export const CHANNEL_LABEL: Record<Channel, string> = {
  haves_wants: "Haves & wants",
  open_houses: "Open houses",
  office_news: "Office news",
};

export const postsFor = (posts: Post[], officeId: string) =>
  posts.filter((p) => p.officeId === "all" || p.officeId === officeId);

/**
 * D10 (Melissa WS @50:08–1:01:18; usage: sites over 200 users create 70% of posts): an optional
 * module. On Home it's a snippet, not a feed, so the agent's work stays first.
 */
export function CommunitySnippet() {
  const data = useData();
  const actor = useActor();
  if (!data.settings.community) return null;
  const posts = postsFor(data.posts, actor.officeId).slice(0, 3);
  return (
    <Card
      title="Community"
      action={
        <span className="flex items-center gap-2">
          <TraceTag id="community" />
          <Link to="/v3/community" className="text-xs font-semibold text-primary hover:underline">
            View all
          </Link>
        </span>
      }
    >
      <ul className="space-y-2 text-sm">
        {posts.map((p) => (
          <li key={p.id} className="flex gap-2">
            <MessagesSquare className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2">{p.text}</span>
              <span className="text-xs text-muted-foreground">
                {personOf(data, p.by)?.name} · {relDay(data.now, p.at)}
              </span>
            </span>
            <Chip tone="muted">{CHANNEL_LABEL[p.channel]}</Chip>
          </li>
        ))}
      </ul>
    </Card>
  );
}
