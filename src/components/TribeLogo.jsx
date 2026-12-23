import { BOLT, LOGO, WORD } from "@/lib/logo";
import { cn } from "@/lib/utils";

// The logo. Size it with a text-* class. The word takes the text colour; the bolt is
// red on light backgrounds and needs boltClassName="text-sun" to show up on the sunrise.
export function TribeLogo({ className, boltClassName = "text-primary", style }) {
  return (
    <span role="img" aria-label="Tribe" style={style} className={cn("inline-flex leading-none", className)}>
      <svg viewBox={`${LOGO.left} ${LOGO.top} ${LOGO.width} ${LOGO.height}`} className="h-[0.95em] w-auto" aria-hidden="true">
        <path d={WORD} fill="currentColor" fillRule="evenodd" />
        <path d={BOLT} fill="currentColor" className={boltClassName} />
      </svg>
    </span>
  );
}
