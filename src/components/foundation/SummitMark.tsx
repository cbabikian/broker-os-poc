/** Summit Realty Group tenant logo mark — a simple summit monogram, distinct
 *  from the neutral Foundation wordmark in the top bar. */
export function SummitMark({ className = "size-[18px]" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-md bg-brand text-brand-foreground ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-[70%]"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 19 L9.5 7 L13 13 L15.5 9 L21 19 Z" />
      </svg>
    </span>
  );
}
