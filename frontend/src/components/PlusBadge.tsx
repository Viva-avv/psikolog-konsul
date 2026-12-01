/** The "Plus" label on extra options. A label only: it never opens anything by itself. */
export function PlusBadge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full bg-[#e6ddf7] px-2 py-0.5 text-[11px] leading-4 font-extrabold tracking-wide text-[#4b3a78] ${className}`}
    >
      Plus
    </span>
  );
}
