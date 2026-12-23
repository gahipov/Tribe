import { useLightStatusBar } from "@/hooks/useStatusBar";
import Sky from "@/components/Sky";
import { TribeLogo } from "@/components/TribeLogo";

export function FormError({ children }) {
  return children ? <p role="alert" className="mb-4 rounded-2xl bg-primary/10 px-4 py-3 text-[15px] font-medium text-primary">{children}</p> : null;
}

// Sunrise on top, a sheet with the form below
export default function AuthLayout({ title, subtitle, footer, children }) {
  useLightStatusBar("#8f1c16");
  return (
    <div className="flex min-h-dvh flex-col bg-sea">
      <div className="relative min-h-[300px] flex-1 overflow-hidden bg-primary text-bone">
        <Sky progress={0.12} sunX={0.5} horizon={0.24} className="absolute inset-0" />
        <div className="relative px-5 text-center" style={{ paddingTop: "calc(env(safe-area-inset-top) + 1.25rem)" }}>
          <TribeLogo className="text-[72px]" boltClassName="text-sun" />
          <p className="mt-2 text-lg font-bold">Getting in shape is actually fun.</p>
        </div>
      </div>
      <div className="relative -mt-7 rounded-t-[26px] bg-background px-5 pt-7" style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>
        <div className="mx-auto max-w-md">
          <h1 className="font-title text-[28px] leading-[1.15]">{title}</h1>
          {subtitle && <p className="mt-1 text-base text-muted-foreground">{subtitle}</p>}
          <div className="mt-6">{children}</div>
          {footer && <p className="mt-5 text-center text-[15px] text-muted-foreground">{footer}</p>}
        </div>
      </div>
    </div>
  );
}
