import { cn } from "@/lib/utils";

// The TRIBE wordmark with its sun dot. Size it with a text-* class.
export function TribeLogo({ className, dotClassName = "bg-primary", style }) {
  return (
    <span role="img" aria-label="Tribe" style={style} className={cn("inline-flex items-baseline font-display leading-none", className)}>
      TRIBE
      <span className={cn("ml-[0.05em] h-[0.2em] w-[0.2em] rounded-full", dotClassName)} />
    </span>
  );
}
