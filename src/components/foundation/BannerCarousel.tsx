import { useEffect, useRef, useState } from "react";
import { CalendarHeart, Check, ChevronLeft, ChevronRight, Megaphone, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { toast } from "sonner";
import type { ElementType } from "react";

type Slide = {
  id: string;
  eyebrow: string;
  icon: ElementType;
  title: string;
  body: string;
  cta: string;
  ctaToast?: string;
  sponsored?: boolean;
  /** Third-party slide: stays visually neutral, never brand-accented. */
  neutral?: boolean;
  /** Tailwind classes for the slide's tinted surface — distinct feel, shared shape. */
  surface: string;
  accent: string;
};

const slides: Slide[] = [
  {
    id: "mixer",
    eyebrow: "Event",
    icon: CalendarHeart,
    title: "You're Invited! Fall Agent Mixer",
    body: "September 10 · 5:00 PM · Austin Central Office",
    cta: "RSVP Today",
    surface: "bg-brand-soft",
    accent: "text-brand",
  },
  {
    id: "policy",
    eyebrow: "Policy Update",
    icon: ShieldCheck,
    title: "New Policy Updates",
    body: "Compensation policy updates effective Sept 1.",
    cta: "Learn More",
    ctaToast: "This would open the updated compensation policy",
    surface: "bg-brand-soft/70",
    accent: "text-brand",
  },
  {
    id: "toolkit",
    eyebrow: "Program",
    icon: Sparkles,
    title: "New Agent Marketing Toolkit Available",
    body: "Templates, flyers, and social content ready to use.",
    cta: "Explore Toolkit",
    ctaToast: "This would open the Marketing Toolkit",
    surface: "bg-brand-soft/50",
    accent: "text-brand",
  },
  {
    id: "lender",
    eyebrow: "Affiliated Business",
    icon: Wallet,
    title: "Preferred Mortgage Partner: Lone Star Home Lending",
    body: "Special financing resources available for your clients.",
    cta: "Learn More",
    ctaToast: "This would open Lone Star Home Lending partner resources",
    sponsored: true,
    surface: "bg-secondary",
    accent: "text-muted-foreground",
    neutral: true,
  },
  {
    id: "conference",
    eyebrow: "Announcement",
    icon: Megaphone,
    title: "2026 Annual Sales Conference",
    body: "Registration Now Open",
    cta: "Register",
    ctaToast: "This would open conference registration",
    surface: "bg-brand-soft",
    accent: "text-brand",
  },
];

export function BannerCarousel({
  mixerGoing = false,
  onMixerRsvp,
}: {
  mixerGoing?: boolean;
  onMixerRsvp?: () => void;
}) {
  const [index, setIndex] = useState(0);
  const paused = useRef(false);

  useEffect(() => {
    const t = setInterval(() => {
      if (!paused.current) setIndex((i) => (i + 1) % slides.length);
    }, 6000);
    return () => clearInterval(t);
  }, []);

  const slide = slides[index]!;
  const Icon = slide.icon;
  const isMixer = slide.id === "mixer";

  return (
    <section
      aria-label="Brokerage announcements"
      className="relative overflow-hidden rounded-2xl border border-border"
      onMouseEnter={() => (paused.current = true)}
      onMouseLeave={() => (paused.current = false)}
    >
      <div className={`flex min-h-[132px] items-center gap-4 px-12 py-5 transition-colors ${slide.surface}`}>
        <span className={`hidden size-11 shrink-0 items-center justify-center rounded-xl bg-card sm:flex ${slide.accent}`}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`text-[10px] font-bold uppercase tracking-wide ${slide.accent}`}>
              {slide.eyebrow}
            </span>
            {slide.sponsored ? (
              <span className="rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Sponsored by Brokerage Partner
              </span>
            ) : null}
          </div>
          <h2 className="mt-0.5 text-base font-bold leading-tight tracking-tight text-foreground sm:text-lg">
            {slide.title}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{slide.body}</p>
        </div>
        <div className="shrink-0">
          {isMixer ? (
            <button
              type="button"
              onClick={() => {
                if (mixerGoing) return;
                onMixerRsvp?.();
                toast.success("RSVP confirmed for Fall Agent Mixer.");
              }}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors active:scale-[0.98] ${
                mixerGoing
                  ? "bg-card text-brand"
                  : "bg-brand text-brand-foreground hover:bg-brand/90"
              }`}
            >
              {mixerGoing ? (
                <span className="inline-flex items-center gap-1">
                  <Check className="size-4" /> You're Going
                </span>
              ) : (
                "RSVP Today"
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => toast(slide.ctaToast!)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors active:scale-[0.98] ${
                slide.neutral
                  ? "border border-border bg-card text-foreground hover:bg-secondary"
                  : "bg-brand text-brand-foreground hover:bg-brand/90"
              }`}
            >
              {slide.cta}
            </button>
          )}
        </div>
      </div>

      <button
        type="button"
        aria-label="Previous slide"
        onClick={() => setIndex((i) => (i - 1 + slides.length) % slides.length)}
        className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full border border-border bg-card p-1.5 text-foreground shadow-sm transition-colors hover:bg-secondary active:bg-secondary/80"
      >
        <ChevronLeft className="size-4" />
      </button>
      <button
        type="button"
        aria-label="Next slide"
        onClick={() => setIndex((i) => (i + 1) % slides.length)}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full border border-border bg-card p-1.5 text-foreground shadow-sm transition-colors hover:bg-secondary"
      >
        <ChevronRight className="size-4" />
      </button>

      <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1.5">
        {slides.map((s, i) => (
          <button
            key={s.id}
            type="button"
            aria-label={`Go to slide ${i + 1}`}
            aria-current={i === index}
            onClick={() => setIndex(i)}
            className={`h-1.5 rounded-full transition-all ${
              i === index ? "w-5 bg-primary" : "w-1.5 bg-foreground/25 hover:bg-foreground/40"
            }`}
          />
        ))}
      </div>
    </section>
  );
}
