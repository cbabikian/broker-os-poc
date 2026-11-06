import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { MessagesSquare } from "lucide-react";
import { FoundationShell } from "@/components/foundation/FoundationShell";
import {
  BrokerOSTag,
  Btn,
  Card,
  Chip,
  EmptyState,
  PageHeader,
  PersonChip,
  Segmented,
} from "@/components/kit";
import { createPost } from "@/domain/actions";
import { officeOf, personOf, relDay } from "@/domain/format";
import { useActor, useData } from "@/domain/store";
import { BROADCAST_CHANNELS, FEED_CHANNELS, type Channel } from "@/domain/types";
import { can } from "@/domain/permissions";
import { broadcastFirst, CHANNEL_LABEL, postsFor } from "@/features/home/CommunitySnippet";
import { TraceTag } from "@/trace/TraceUI";

export const Route = createFileRoute("/community")({
  head: () => ({ meta: [{ title: "Community | Broker OS" }] }),
  component: CommunityPage,
});

function CommunityPage() {
  const data = useData();
  const actor = useActor();
  const [channel, setChannel] = useState<Channel | "all">("all");
  const [post, setPost] = useState<Channel>("office_news");
  const [text, setText] = useState("");
  if (!data.settings.community)
    return (
      <FoundationShell>
        <PageHeader eyebrow="Broker OS" icon={MessagesSquare} title="Community" />
        <Card>
          <EmptyState
            title="Community is off for this brokerage"
            body="It's an optional module. Turn it on in the Demo panel (Settings → Community module)."
          />
        </Card>
      </FoundationShell>
    );
  const feedOn = data.settings.communityFeed;
  const canBroadcast = can(actor, "notices.send");
  const channels = (Object.keys(CHANNEL_LABEL) as Channel[]).filter(
    (c) => feedOn || BROADCAST_CHANNELS.includes(c),
  );
  const postable = channels.filter((c) => (BROADCAST_CHANNELS.includes(c) ? canBroadcast : true));
  const posts = broadcastFirst(postsFor(data.posts, actor.officeId, feedOn)).filter(
    (p) => channel === "all" || p.channel === channel,
  );
  return (
    <FoundationShell>
      <PageHeader
        eyebrow="Broker OS"
        icon={MessagesSquare}
        title="Community"
        subtitle={`Broadcast first for ${officeOf(data, actor.officeId)?.name} and all of Summit: office news and recognition from staff${feedOn ? ", plus the agent feed (haves & wants, open houses)" : ". The agent feed is off for this brokerage (Demo panel → Community feed)"}.`}
        actions={
          <>
            <TraceTag id="community" />
            <BrokerOSTag />
          </>
        }
      />
      {postable.length > 0 && (
      <Card className="mb-4">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            createPost(post, actor.officeId, text);
            setText("");
          }}
        >
          <select
            aria-label="Channel"
            value={post}
            onChange={(e) => setPost(e.target.value as Channel)}
            className="h-9 rounded-full border border-border bg-surface px-3 text-sm"
          >
            {postable.map((c) => (
              <option key={c} value={c}>
                {CHANNEL_LABEL[c]}
              </option>
            ))}
          </select>
          <input
            aria-label="Post"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={FEED_CHANNELS.includes(post) ? "Have extra lockboxes? Need a co-host? Say it here." : "Office news or a shout-out for the team."}
            className="h-9 min-w-64 flex-1 rounded-full border border-border bg-surface px-3 text-sm"
          />
          <Btn type="submit" disabled={!text.trim() || !postable.includes(post)}>
            Post to {officeOf(data, actor.officeId)?.name}
          </Btn>
        </form>
      </Card>
      )}
      <div className="mb-3">
        <Segmented
          value={channel}
          onChange={setChannel}
          options={[
            { value: "all", label: "All" },
            ...channels.map((c) => ({
              value: c,
              label: CHANNEL_LABEL[c],
            })),
          ]}
        />
      </div>
      <Card pad={false}>
        <ul className="divide-y divide-border">
          {posts.map((p) => (
            <li key={p.id} className="flex gap-3 px-4 py-3 text-sm">
              <PersonChip person={personOf(data, p.by)} sub={relDay(data.now, p.at)} />
              <p className="min-w-0 flex-1">{p.text}</p>
              <Chip tone="muted">{CHANNEL_LABEL[p.channel]}</Chip>
              <Chip>{p.officeId === "all" ? "All offices" : officeOf(data, p.officeId)?.name}</Chip>
            </li>
          ))}
        </ul>
      </Card>
    </FoundationShell>
  );
}
