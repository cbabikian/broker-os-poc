import { Link } from "@tanstack/react-router";
import { MessagesSquare } from "lucide-react";
import { Card, Chip } from "@/components/kit";
import { personOf, relDay } from "@/domain/format";
import { useActor, useData } from "@/domain/store";
import { BROADCAST_CHANNELS, type Channel, type Post } from "@/domain/types";
import { TraceTag } from "@/trace/TraceUI";

export const CHANNEL_LABEL: Record<Channel, string> = {
  haves_wants: "Haves & wants",
  open_houses: "Open houses",
  office_news: "Office news",
  recognition: "Recognition",
};

/** Posts visible to someone in this office; feed channels only when the feed switch is on (4a, D10). */
export const postsFor = (posts: Post[], officeId: string, feedOn = true) =>
  posts.filter(
    (p) =>
      (p.officeId === "all" || p.officeId === officeId) &&
      (feedOn || BROADCAST_CHANNELS.includes(p.channel)),
  );

/** Broadcast (recognition, office news) first, then the feed, newest first within each. */
export const broadcastFirst = (posts: Post[]) =>
  [...posts].sort((a, b) => {
    const ab = BROADCAST_CHANNELS.includes(a.channel) ? 0 : 1;
    const bb = BROADCAST_CHANNELS.includes(b.channel) ? 0 : 1;
    return ab - bb || b.at.localeCompare(a.at);
  });

/**
 * D10 (Melissa WS @50:08–1:01:18; usage cohort: posts −64%, notices −14%): an optional module, broadcast
 * first. On Home it's a snippet, not a feed, so the agent's work stays first; feed posts only show when the
 * brokerage turned the feed on (4a).
 */
export function CommunitySnippet() {
  const data = useData();
  const actor = useActor();
  if (!data.settings.community) return null;
  const posts = broadcastFirst(postsFor(data.posts, actor.officeId, data.settings.communityFeed)).slice(0, 3);
  return (
    <Card
      title="Community"
      action={
        <span className="flex items-center gap-2">
          <TraceTag id="community" />
          <Link to="/community" className="text-xs font-semibold text-primary hover:underline">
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
