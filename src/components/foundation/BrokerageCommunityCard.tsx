import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Bookmark,
  ChevronDown,
  ListFilter,
  MessageSquare,
  Plus,
  Search,
  Send,
  Share2,
  ThumbsUp,
} from "lucide-react";
import { toast } from "sonner";
import type { Role } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import emilyPhoto from "@/assets/agent-emily-carter.jpg";
import cedarBendPhoto from "@/assets/listing-cedar-bend.jpg";

type Comment = { id: string; author: string; text: string };

type Post = {
  id: string;
  author: string;
  office: string;
  time: string;
  category: string;
  categoryClass: string;
  body: string;
  chips: string[];
  official?: boolean;
  image?: string;
  imageAlt?: string;
  likes?: number;
  saves?: number;
  action?: { label: string; toast: string };
  profileCard?: { name: string; office: string; tag: string; photo: string };
  comments: Comment[];
};

const FILTERS = [
  "All",
  "My Office",
  "My Region",
  "Brokerage",
  "Buyer Needs",
  "Pocket Listings",
  "Coming Soon",
  "Events",
  "Training",
  "Agent Wins",
];

const initialPosts: Post[] = [
  {
    id: "p1",
    author: "Michael Torres",
    office: "Austin Downtown Office",
    time: "32 minutes ago",
    category: "Buyer Need",
    categoryClass: "cat-indigo",
    chips: ["My Region", "Buyer Needs"],
    body:
      "Looking for a 4+ bedroom home in Westlake or Rollingwood. Budget: $1.2M–$1.6M. Must have a pool or room to add one. Let me know if you have anything coming up!",
    saves: 8,
    comments: [
      { id: "c1", author: "Dana Whitfield", text: "I have a Rollingwood seller prepping for October — will DM you." },
      { id: "c2", author: "Chris Boone", text: "Westlake pocket listing at $1.45M, pool included. Sending details." },
      { id: "c3", author: "Alicia Reyes", text: "Check 78746 — two owners I know are considering a fall list." },
    ],
  },
  {
    id: "p2",
    author: "Jenna Morgan",
    office: "Cedar Park Office",
    time: "2 hours ago",
    category: "Coming Soon",
    categoryClass: "cat-teal",
    chips: ["My Region", "Coming Soon"],
    body:
      "Coming Soon in Leander — 512 Cedar Bend Trail. 4 Bed | 3 Bath | 2,850 Sq Ft. Expected List Price: $725,000. Expected MLS Date: September 24.",
    image: cedarBendPhoto,
    imageAlt: "Exterior of 512 Cedar Bend Trail, a two-story Hill Country home in Leander",
    saves: 14,
    comments: [
      { id: "c1", author: "Michael Torres", text: "Great price point for that square footage — I may have a buyer." },
      { id: "c2", author: "Priya Nair", text: "Is the seller open to a pre-MLS showing?" },
      { id: "c3", author: "Sam Ellis", text: "Photos look sharp. Sending to two Leander clients today." },
    ],
  },
  {
    id: "p3",
    author: "Jessica Martinez",
    office: "Austin Central Office",
    time: "2 hours ago",
    category: "Office Update",
    categoryClass: "cat-slate",
    chips: ["My Office", "Brokerage", "Events"],
    official: true,
    body:
      "Don't forget our Lunch & Learn this Saturday in the main conference room. See you there!",
    likes: 12,
    comments: [
      { id: "c1", author: "Maria Gonzalez", text: "Adding it to my calendar now." },
      { id: "c2", author: "David Kim", text: "Will lunch be provided again this time?" },
      { id: "c3", author: "Jessica Martinez", text: "Yes — sandwiches and salads at 11:45." },
    ],
  },
  {
    id: "p4",
    author: "Summit Realty Group",
    office: "Brokerage-wide",
    time: "5 hours ago",
    category: "Training",
    categoryClass: "cat-sky",
    chips: ["Brokerage", "Training", "Events"],
    official: true,
    body:
      "Contract Changes You Need to Know — Thursday · 10:00 AM · Austin Central Office, Training Room A.",
    action: { label: "View Event", toast: "This would open the event details in Foundation." },
    comments: [
      { id: "c1", author: "Priya Nair", text: "Will this be recorded for the Cedar Park team?" },
      { id: "c2", author: "Summit Realty Group", text: "Yes — the recording posts to Quick Resources by Friday." },
    ],
  },
  {
    id: "p5",
    author: "Summit Realty Group",
    office: "Brokerage-wide",
    time: "1 day ago",
    category: "Welcome to the Brokerage",
    categoryClass: "cat-green",
    chips: ["Brokerage"],
    official: true,
    body: "Please welcome Emily Carter to Summit Realty Group! Emily joins our Round Rock Office.",
    profileCard: {
      name: "Emily Carter",
      office: "Round Rock Office",
      tag: "New Agent",
      photo: emilyPhoto,
    },
    action: { label: "View Profile", toast: "This would open Emily Carter's agent profile." },
    comments: [
      { id: "c1", author: "Maria Gonzalez", text: "Welcome, Emily! Great to have you." },
      { id: "c2", author: "Jenna Morgan", text: "Welcome aboard — ping me anytime about Cedar Park inventory." },
    ],
  },
  {
    id: "p6",
    author: "Maria Gonzalez",
    office: "Austin Central Office",
    time: "1 day ago",
    category: "Agent Win",
    categoryClass: "cat-violet",
    chips: ["My Office", "My Region", "Agent Wins"],
    body:
      "Just closed on 415 Barton Springs Rd — $1.1M! Thank you to everyone who helped make this happen.",
    likes: 22,
    comments: [
      { id: "c1", author: "David Kim", text: "Congratulations — that was a tough appraisal." },
      { id: "c2", author: "Jessica Martinez", text: "Well earned. Nice work closing on time." },
      { id: "c3", author: "Michael Torres", text: "Huge. Congrats to you and the buyers." },
    ],
  },
  {
    id: "p7",
    author: "David Kim",
    office: "Austin Downtown Office",
    time: "2 days ago",
    category: "Vendor Recommendation",
    categoryClass: "cat-amber",
    chips: ["My Region"],
    body:
      "Need a reliable foundation inspector in Austin — anyone have a go-to? Client's option period ends this weekend.",
    comments: [
      { id: "c1", author: "Priya Nair", text: "Hill Country Structural — they turn reports in 24 hours." },
      { id: "c2", author: "Sam Ellis", text: "Second that. Ask for Ray." },
    ],
  },
  {
    id: "p8",
    author: "Priya Nair",
    office: "Cedar Park Office",
    time: "3 days ago",
    category: "Open House Help",
    categoryClass: "cat-moss",
    chips: ["My Region"],
    body:
      "Looking for someone to host an open house this Saturday, 1–3 PM, in the 78645 area. Happy to return the favor!",
    comments: [
      { id: "c1", author: "Jenna Morgan", text: "I can cover it — I'm already in Jonestown that morning." },
      { id: "c2", author: "Michael Torres", text: "If Jenna can't, I'm available after 1:30." },
    ],
  },
];

const CATEGORY_GROUPS: { group: string; options: { label: string; className: string }[] }[] = [
  {
    group: "Listings",
    options: [
      { label: "Pocket Listing", className: "cat-teal" },
      { label: "Coming Soon", className: "cat-teal" },
      { label: "Featured Listing", className: "cat-sky" },
    ],
  },
  {
    group: "Agent Needs",
    options: [
      { label: "Buyer Need", className: "cat-indigo" },
      { label: "Vendor Recommendation", className: "cat-amber" },
      { label: "Open House Help", className: "cat-moss" },
    ],
  },
  {
    group: "Community",
    options: [
      { label: "Agent Win", className: "cat-violet" },
      { label: "Question/Advice", className: "cat-slate" },
      { label: "Community Update", className: "cat-green" },
    ],
  },
];

function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((n) => n[0])
    .join("");
}

const melissaAvatar = "/__l5e/assets-v1/1992fc0a-cbe8-4dd8-9662-5cc77a3dbe78/melissa-avatar.png";

function AuthorAvatar({ name }: { name: string }) {
  if (name === "Melissa Davis") {
    return (
      <img
        src={melissaAvatar}
        alt="Melissa Davis"
        loading="lazy"
        width={32}
        height={32}
        className="size-8 shrink-0 rounded-full object-cover"
      />
    );
  }
  return (
    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
      {initials(name)}
    </div>
  );
}

function chipMatches(post: Post, filter: string) {
  if (filter === "All") return true;
  if (post.chips.includes(filter)) return true;
  if (filter === "Buyer Needs") return post.category === "Buyer Need";
  if (filter === "Pocket Listings") return post.category === "Pocket Listing";
  if (filter === "Coming Soon") return post.category === "Coming Soon";
  if (filter === "Training") return post.category === "Training";
  if (filter === "Agent Wins") return post.category === "Agent Win";
  return false;
}

export function BrokerageCommunityCard({ role = "Agent" }: { role?: Role } = {}) {
  const [posts, setPosts] = useState<Post[]>(initialPosts);
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [newCategory, setNewCategory] = useState<{ label: string; className: string } | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState("");
  const [withPhoto, setWithPhoto] = useState(false);
  const [asOfficial, setAsOfficial] = useState(false);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    // NOTE: the "All" view is intended to eventually prioritize posts from the
    // user's own office and region first; for now it stays most-recent-first.
    return posts.filter((p) => {
      if (!chipMatches(p, filter)) return false;
      if (!q) return true;
      return (
        p.body.toLowerCase().includes(q) ||
        p.author.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.office.toLowerCase().includes(q)
      );
    });
  }, [posts, filter, query]);

  function toggleExpanded(id: string) {
    setExpanded((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function addComment(e: FormEvent, postId: string) {
    e.preventDefault();
    const text = (drafts[postId] ?? "").trim();
    if (!text) return;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              comments: [...p.comments, { id: `${Date.now()}`, author: "Melissa Davis", text }],
            }
          : p,
      ),
    );
    setDrafts((prev) => ({ ...prev, [postId]: "" }));
  }

  function resetCreate() {
    setNewCategory(null);
    setNewTitle("");
    setNewBody("");
    setWithPhoto(false);
    setAsOfficial(false);
  }

  function submitPost() {
    if (!newCategory || !newBody.trim()) return;
    const post: Post = {
      id: `new-${Date.now()}`,
      author: "Melissa Davis",
      office: "Austin Central Office",
      time: "Just now",
      category: newCategory.label,
      categoryClass: newCategory.className,
      chips: ["My Office", "My Region", "Brokerage"],
      body: newTitle.trim() ? `${newTitle.trim()} — ${newBody.trim()}` : newBody.trim(),
      saves: 0,
      comments: [],
      ...(withPhoto ? { image: cedarBendPhoto, imageAlt: "Attached property photo" } : {}),
      ...(role === "Admin" && asOfficial ? { official: true } : {}),
    };
    setPosts((prev) => [post, ...prev]);
    setCreateOpen(false);
    resetCreate();
    setFilter("All");
    toast.success("Post shared with your brokerage community.");
  }

  return (
    <section className="surface-card px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight">Brokerage Community</h2>
        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1.5">
                <ListFilter className="size-4" />
                <span className="max-w-28 truncate">{filter}</span>
                <ChevronDown className="size-3.5 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {FILTERS.map((f) => (
                <DropdownMenuItem
                  key={f}
                  onSelect={() => setFilter(f)}
                  className={filter === f ? "font-semibold text-primary" : ""}
                >
                  {f}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {searchOpen ? (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onBlur={() => {
                  if (!query.trim()) setSearchOpen(false);
                }}
                placeholder="Search Community"
                aria-label="Search Community"
                className="h-8 w-44 pl-8 text-sm"
              />
            </div>
          ) : (
            <Button
              variant="outline"
              size="icon"
              className="size-8"
              onClick={() => setSearchOpen(true)}
              aria-label="Search Community"
            >
              <Search className="size-4" />
            </Button>
          )}

          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" /> Create Post
          </Button>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-2.5">
        {visible.length === 0 && (
          <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No posts match this filter or search.
          </p>
        )}

        {visible.map((post) => {
          const isOpen = expanded.includes(post.id);
          return (
            <article
              key={post.id}
              className={`rounded-xl border border-border bg-card px-4 py-3 ${post.official ? "official-post" : ""}`}
            >
              <div className="flex items-start gap-2.5">
                <AuthorAvatar name={post.author} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-semibold">{post.author}</span>
                    <span className="text-xs text-muted-foreground">· {post.office}</span>
                    <span className="text-xs text-muted-foreground">· {post.time}</span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    <span className={`cat-pill ${post.categoryClass}`}>{post.category}</span>
                    {post.official && (
                      <span className="cat-pill border border-brand/40 bg-transparent text-brand">
                        Official Brokerage Announcement
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <p className="mt-2 text-sm leading-relaxed text-foreground/90">{post.body}</p>

              {post.image && (
                <img
                  src={post.image}
                  alt={post.imageAlt ?? ""}
                  loading="lazy"
                  width={1024}
                  height={640}
                  className="mt-3 h-56 w-full rounded-lg border border-border object-cover"
                />
              )}

              {post.profileCard && (
                <div className="mt-3 flex items-center gap-3 rounded-lg border border-border bg-secondary/40 p-3">
                  <img
                    src={post.profileCard.photo}
                    alt={post.profileCard.name}
                    loading="lazy"
                    width={512}
                    height={512}
                    className="size-14 rounded-full object-cover"
                  />
                  <div>
                    <p className="text-sm font-semibold">{post.profileCard.name}</p>
                    <p className="text-xs text-muted-foreground">{post.profileCard.office}</p>
                    <span className="cat-pill cat-green mt-1">{post.profileCard.tag}</span>
                  </div>
                </div>
              )}

              {post.action && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => toast(post.action!.toast)}
                >
                  {post.action.label} <ArrowRight className="size-4" />
                </Button>
              )}

              <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-border pt-2">
                <button
                  type="button"
                  onClick={() => toggleExpanded(post.id)}
                  className="inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <MessageSquare className="size-4" />
                  Comment
                  <span className="text-xs font-semibold">{post.comments.length}</span>
                </button>
                {typeof post.likes === "number" ? (
                  <button
                    type="button"
                    onClick={() => toast("Saved to your reactions.")}
                    className="inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    <ThumbsUp className="size-4" />
                    Like
                    <span className="text-xs font-semibold">{post.likes}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => toast("Saved to your community bookmarks.")}
                    className="inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    <Bookmark className="size-4" />
                    Save
                    <span className="text-xs font-semibold">{post.saves ?? 0}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toast("This would share the post with agents in Foundation.")}
                  className="inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <Share2 className="size-4" />
                  Share Internally
                </button>
              </div>

              {isOpen && (
                <div className="mt-2.5 space-y-2.5 border-t border-border pt-2.5">
                  {post.comments.map((c) => (
                    <div key={c.id} className="flex items-start gap-3">
                      <AuthorAvatar name={c.author} />
                      <div>
                        <p className="text-xs font-semibold">{c.author}</p>
                        <p className="text-sm text-foreground/85">{c.text}</p>
                      </div>
                    </div>
                  ))}
                  <form className="flex items-center gap-2" onSubmit={(e) => addComment(e, post.id)}>
                    <Input
                      value={drafts[post.id] ?? ""}
                      onChange={(e) => setDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))}
                      placeholder="Add a comment..."
                      aria-label={`Add a comment to ${post.author}'s post`}
                    />
                    <Button type="submit" size="sm" variant="secondary">
                      <Send className="size-4" /> Post
                    </Button>
                  </form>
                </div>
              )}
            </article>
          );
        })}
      </div>

      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) resetCreate();
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Post</DialogTitle>
            <DialogDescription>
              {newCategory
                ? `Posting to your brokerage community as Melissa Davis · ${newCategory.label}`
                : "Choose a category to get started."}
            </DialogDescription>
          </DialogHeader>

          {!newCategory ? (
            <div className="space-y-4">
              {CATEGORY_GROUPS.map((group) => (
                <div key={group.group}>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {group.group}
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {group.options.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setNewCategory(opt)}
                        className="rounded-lg border border-border bg-card p-3 text-left text-sm font-medium transition-colors hover:border-primary hover:bg-secondary"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Title (optional)"
                aria-label="Post title"
              />
              <Textarea
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
                placeholder="Share details with your brokerage..."
                aria-label="Post body"
                rows={5}
              />
              <button
                type="button"
                onClick={() => setWithPhoto((v) => !v)}
                className={`w-full rounded-lg border border-dashed p-4 text-sm transition-colors ${
                  withPhoto
                    ? "border-primary bg-secondary text-foreground"
                    : "border-border text-muted-foreground hover:bg-secondary"
                }`}
              >
                {withPhoto ? "Photo attached (placeholder)" : "Attach a photo (optional)"}
              </button>
              {role === "Admin" && (
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-brand/30 bg-brand-soft/60 px-3 py-2 text-sm font-medium text-brand transition-colors hover:bg-brand-soft">
                  <input
                    type="checkbox"
                    checked={asOfficial}
                    onChange={(e) => setAsOfficial(e.target.checked)}
                    className="size-4 accent-[var(--brand)]"
                  />
                  Post as Official Brokerage Announcement
                </label>
              )}
            </div>
          )}

          <DialogFooter>
            {newCategory && (
              <Button variant="ghost" onClick={() => setNewCategory(null)}>
                Back
              </Button>
            )}
            <Button onClick={submitPost} disabled={!newCategory || !newBody.trim()}>
              Post
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
