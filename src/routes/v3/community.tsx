import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { MessagesSquare } from "lucide-react";
import { FoundationShell } from "@/v3/components/foundation/FoundationShell";
import {
  BrokerOSTag,
  Btn,
  Card,
  Chip,
  EmptyState,
  PageHeader,
  PersonChip,
  Segmented,
} from "@/v3/components/kit";
import { createPost } from "@/v3/domain/actions";
import { officeOf, personOf, relDay } from "@/v3/domain/format";
import { useActor, useData } from "@/v3/domain/store";
import type { Channel } from "@/v3/domain/types";
import { CHANNEL_LABEL, postsFor } from "@/v3/features/home/CommunitySnippet";
import { TraceTag } from "@/v3/trace/TraceUI";

export const Route = createFileRoute("/v3/community")({
  head: () => ({ meta: [{ title: "Community | Broker OS" }] }),
  component: CommunityPage,
});

function CommunityPage() {
  const data = useData();
  const actor = useActor();
  const [channel, setChannel] = useState<Channel | "all">("all");
  const [post, setPost] = useState<Channel>("haves_wants");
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
  const posts = postsFor(data.posts, actor.officeId).filter(
    (p) => channel === "all" || p.channel === channel,
  );
  return (
    <FoundationShell>
      <PageHeader
        eyebrow="Broker OS"
        icon={MessagesSquare}
        title="Community"
        subtitle={`Real-estate channels for ${officeOf(data, actor.officeId)?.name} and all of Summit. Structured on purpose: a have, a want, an open house or office news.`}
        actions={
          <>
            <TraceTag id="community" />
            <BrokerOSTag />
          </>
        }
      />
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
            {(Object.keys(CHANNEL_LABEL) as Channel[]).map((c) => (
              <option key={c} value={c}>
                {CHANNEL_LABEL[c]}
              </option>
            ))}
          </select>
          <input
            aria-label="Post"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Have extra lockboxes? Need a co-host? Say it here."
            className="h-9 min-w-64 flex-1 rounded-full border border-border bg-surface px-3 text-sm"
          />
          <Btn type="submit" disabled={!text.trim()}>
            Post to {officeOf(data, actor.officeId)?.name}
          </Btn>
        </form>
      </Card>
      <div className="mb-3">
        <Segmented
          value={channel}
          onChange={setChannel}
          options={[
            { value: "all", label: "All" },
            ...(Object.keys(CHANNEL_LABEL) as Channel[]).map((c) => ({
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
