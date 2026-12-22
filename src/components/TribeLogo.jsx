import { cn } from "@/lib/utils";

// The TRIBE wordmark with its sun dot. Size it with a text-* class.
export function TribeLogo({ className, dotClassName = "bg-primary" }) {
  return (
    <span role="img" aria-label="Tribe" className={cn("inline-flex items-baseline font-display leading-none", className)}>
      TRIBE
      <span className={cn("ml-[0.05em] h-[0.2em] w-[0.2em] rounded-full", dotClassName)} />
    </span>
  );
}

export function PageTitle({ children, className }) {
  return (
    <h1 className={cn("font-display text-2xl leading-none uppercase", className)}>
      {children}<span className="text-primary">.</span>
    </h1>
  );
}
