import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { Ban, Bell, BellRing, CalendarPlus, CheckCircle2, RefreshCw, type LucideIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { markAllRead, markRead, usePrd03Data } from "@/prd03/store";
import { today } from "@/prd03/dates";
import { DEFAULT_PERSONA_ID } from "@/prd03/seed";
import { groupNotifications, myNotifications, notifKind, unreadCount, type NotifKind } from "@/prd03/home/homeFeed";
import type { Notification } from "@/prd03/types";

const ICONS: Record<NotifKind, LucideIcon> = { new: CalendarPlus, updated: RefreshCw, cancelled: Ban, reminder: BellRing, rsvp: CheckCircle2 };

/** Header bell: Melissa's PRD-03 notifications ("Viewing as" doesn't change the recipient). */
export function NotificationsBell({ badge }: { badge: (count: number) => React.ReactNode }) {
  const data = usePrd03Data();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const list = myNotifications(data, DEFAULT_PERSONA_ID);
  const unread = mounted ? unreadCount(list) : 0;
  const groups = groupNotifications(list, today());

  const openItem = (n: Notification) => {
    if (!n.readAt) markRead(n.id);
    setOpen(false);
    navigate({ href: n.link });
  };
  const section = (label: string, items: Notification[]) =>
    items.length > 0 && (
      <div>
        <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
        {items.map((n) => {
          const Icon = ICONS[notifKind(n.type)];
          return (
            <button key={n.id} type="button" onClick={() => openItem(n)} className="flex w-full items-start gap-2.5 px-3 py-2 text-left transition-colors hover:bg-secondary">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground"><Icon className="size-3.5" /></span>
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm ${n.readAt ? "text-foreground" : "font-semibold text-foreground"}`}>{n.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{n.body}</span>
                <span className="block text-[11px] text-muted-foreground">{format(parseISO(n.createdAt), "MMM d · h:mm a")}</span>
              </span>
              {!n.readAt && <span aria-label="Unread" className="mt-2 size-2 shrink-0 rounded-full bg-primary" />}
            </button>
          );
        })}
      </div>
    );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
          className="relative rounded-full p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <Bell className="h-5 w-5" />
          {unread > 0 && badge(unread)}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <p className="text-sm font-semibold text-foreground">Notifications</p>
          <button type="button" disabled={!unread} onClick={() => markAllRead(DEFAULT_PERSONA_ID)} className="text-xs font-semibold text-primary hover:underline disabled:pointer-events-none disabled:opacity-50">
            Mark all read
          </button>
        </div>
        <div className="max-h-96 overflow-y-auto pb-1">
          {list.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <Bell className="mx-auto size-6 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium text-foreground">You're all caught up</p>
              <p className="text-xs text-muted-foreground">New events, changes and reminders will show up here.</p>
            </div>
          ) : (
            <>
              {section("Today", groups.today)}
              {section("Earlier", groups.earlier)}
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
