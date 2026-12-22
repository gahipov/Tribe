import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { StatusBar, Style } from "@capacitor/status-bar";
import { TribeLogo } from "@/components/TribeLogo";

export default function AuthLayout({ title, subtitle, footer, children }) {
  // Light status bar text on the red background, dark text again once signed in
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    return () => { StatusBar.setStyle({ style: Style.Light }).catch(() => {}); };
  }, []);

  return (
    <div
      className="min-h-dvh flex items-center justify-center bg-primary px-4"
      style={{ paddingTop: "max(1.5rem, env(safe-area-inset-top))", paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}
    >
      <div className="w-full max-w-md">
        <div className="text-center mb-6 text-primary-foreground">
          <TribeLogo className="text-7xl" dotClassName="bg-sun" />
          <p className="font-display text-xl mt-2">Locked in is more fun.</p>
        </div>
        <div className="bg-card rounded-2xl p-6">
          <h1 className="font-display uppercase text-3xl leading-tight">{title}</h1>
          {subtitle && <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>}
          <div className="mt-6">{children}</div>
          {footer && <p className="text-center text-sm text-muted-foreground mt-6">{footer}</p>}
        </div>
      </div>
    </div>
  );
}
