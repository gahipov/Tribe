import { Check } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { presentPaywall } from "@/lib/revenueCat";
import { useAuth } from "@/lib/AuthContext";
import { Capacitor } from "@capacitor/core";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import SunScene from "@/components/SunScene";

const PERKS = ["Body weight trends", "Progress photos"];

function UpgradeModal({ open, onClose }) {
  const { refreshPremium } = useAuth();
  const [loading, setLoading] = useState(false);

  const handleUpgrade = async () => {
    setLoading(true);
    try {
      const result = await presentPaywall();
      if (result?.webFallback) {
        toast.info("Open the app on your phone to subscribe.");
        setLoading(false);
        return;
      }
      if (result?.result === 'ERROR') {
        toast.error("Could not open subscription. Check your connection and try again.");
        setLoading(false);
        return;
      }
      // Always refresh premium after paywall closes — covers all result codes
      const nowPremium = await refreshPremium();
      if (result?.result === 'PURCHASED' || result?.result === 'RESTORED' || nowPremium) {
        toast.success("Welcome to Tribe Pro");
        onClose();
      }
    } catch {
      toast.error("Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="pt-0 [&>div:first-child]:hidden">
        <div className="relative -mx-5 h-44 flex-shrink-0 overflow-hidden rounded-t-[28px] bg-primary">
          <SunScene progress={0.3} sunX={195} className="absolute inset-0" />
        </div>
        <DialogHeader className="pr-0">
          <DialogTitle className="text-[34px]">Tribe Pro</DialogTitle>
          <p className="text-base text-muted-foreground">Watch your body change, week by week.</p>
        </DialogHeader>
        <ul className="divide-y divide-char/10 border-y border-char/10">
          {PERKS.map((perk) => (
            <li key={perk} className="flex items-center gap-3 py-3.5 text-base font-semibold">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sun text-char"><Check className="h-4 w-4" strokeWidth={3} /></span>{perk}
            </li>
          ))}
        </ul>
        <Button size="lg" onClick={handleUpgrade} disabled={loading}>{loading ? "Opening" : "Get Tribe Pro"}</Button>
        <p className="-mt-1 text-center text-[13px] leading-relaxed text-muted-foreground">
          Cancel anytime with {Capacitor.getPlatform() === "android" ? "Google" : "Apple"}.<br />
          <a href="https://doc-hosting.flycricket.io/tribe-privacy-policy/7e096891-025c-41fc-8151-f9a99d5c962f/privacy" target="_blank" rel="noopener noreferrer" className="underline">Privacy policy</a>
          {" and "}
          <a href="https://doc-hosting.flycricket.io/tribe-terms-of-use/62be134f-66f3-4e9c-9ccf-3e5070a1cf81/terms" target="_blank" rel="noopener noreferrer" className="underline">terms of use</a>
        </p>
      </DialogContent>
    </Dialog>
  );
}

export function ProBadge({ className }) {
  return <span className={cn("inline-flex h-6 flex-shrink-0 items-center rounded-full bg-sun px-2.5 text-xs font-bold text-char", className)}>Pro</span>;
}

export function useUpgradeModal() {
  const [open, setOpen] = useState(false);
  return { openUpgrade: () => setOpen(true), upgradeModal: <UpgradeModal open={open} onClose={() => setOpen(false)} /> };
}
