import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { celebrate, tap } from "@/lib/haptics";
import { buyPlan, getPlans, isNative, restorePurchases, storeName } from "@/lib/revenueCat";
import { useAuth } from "@/lib/AuthContext";
import { COURSES } from "@/lib/courses";
import { READY_MADE_PLANS } from "@/lib/plans";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import Sky from "@/components/Sky";

const PRIVACY = "https://doc-hosting.flycricket.io/tribe-privacy-policy/7e096891-025c-41fc-8151-f9a99d5c962f/privacy";
const TERMS = "https://doc-hosting.flycricket.io/tribe-terms-of-use/62be134f-66f3-4e9c-9ccf-3e5070a1cf81/terms";

// What Pro unlocks. Courses and programmes are named once the app has some.
const HAS_COURSES = COURSES.some((c) => !c.free);
const HAS_PROGRAMMES = READY_MADE_PLANS.some((p) => p.pro);
const PERKS = [
  HAS_COURSES && "Every course and lesson",
  HAS_PROGRAMMES && "Gur's training programmes",
  "Your body weight, week by week",
  "Progress photos, side by side",
].filter(Boolean);
const PITCH = HAS_COURSES || HAS_PROGRAMMES ? "Train and eat the way Gur does." : "Watch your body change, week by week.";

const priceOf = (plan) => (plan.period ? `${plan.price} ${/^\d/.test(plan.period) ? "every" : "a"} ${plan.period}` : `${plan.price}, once`);

function PlanChoice({ plan, chosen, onChoose }) {
  return (
    <button role="radio" aria-checked={chosen} onClick={onChoose} className={cn("flex w-full items-center gap-3 rounded-[20px] border-2 px-4 py-3.5 text-left transition active:scale-[0.98]", chosen ? "border-primary" : "border-char/10")}>
      <span className={cn("flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border-2", chosen ? "border-primary bg-primary text-bone" : "border-char/20")}>{chosen && <Check className="h-3.5 w-3.5" strokeWidth={3.5} />}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold leading-tight tabular-nums">{priceOf(plan)}</span>
        {plan.perMonth && <span className="mt-0.5 block text-sm tabular-nums text-muted-foreground">{plan.perMonth} a month</span>}
      </span>
      {plan.trial && <span className="flex-shrink-0 text-sm font-semibold text-primary">{plan.trial} free</span>}
    </button>
  );
}

function Offer({ onBought }) {
  const { refreshPremium } = useAuth();
  const [chosenId, setChosenId] = useState(null);
  const [busy, setBusy] = useState(null); // "buy" or "restore"
  const { data: plans, isPending, isError, refetch } = useQuery({ queryKey: ["pro-plans"], queryFn: getPlans, enabled: isNative(), networkMode: "always", retry: 1, staleTime: 5 * 60 * 1000 });
  const plan = plans?.find((p) => p.id === chosenId) || plans?.[0];

  const run = (name, action) => async () => {
    setBusy(name);
    try {
      await action();
    } catch {
      toast.error(`Can't reach ${storeName()} right now. Try again.`);
    } finally {
      setBusy(null);
    }
  };
  const done = async () => { await refreshPremium(); onBought(); };

  const buy = run("buy", async () => {
    const result = await buyPlan(plan);
    if (result === "bought") await done();
    if (result === "waiting") toast.info("Waiting for approval. Pro turns on once the payment is approved.");
    if (result === "failed") toast.error("The payment didn't go through. Try again.");
  });
  const restore = run("restore", async () => {
    if (await restorePurchases()) await done();
    else toast.info(`No subscription found on this ${storeName()} account.`);
  });

  return (
    <>
      <DialogHeader className="pr-0">
        <DialogTitle className="text-[30px]">Tribe Pro</DialogTitle>
        <p className="text-base text-muted-foreground">{PITCH}</p>
      </DialogHeader>
      <ul className="space-y-3">
        {PERKS.map((perk) => (
          <li key={perk} className="flex items-center gap-3 text-base font-medium"><Check className="h-5 w-5 flex-shrink-0 text-primary" strokeWidth={2.5} />{perk}</li>
        ))}
      </ul>

      {!isNative() ? <p className="rounded-2xl bg-secondary px-4 py-3.5 text-[15px] font-medium">Open Tribe on your phone to get Pro.</p>
        : isPending ? <div role="status" aria-label="Getting the price" className="flex h-[124px] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        : isError ? (
          <div className="rounded-2xl bg-secondary p-4 text-center">
            <p className="text-[15px] font-medium">Can&apos;t get the price from {storeName()} right now.</p>
            <Button variant="outline" size="sm" className="mt-3 bg-card" onClick={() => refetch()}>Try again</Button>
          </div>
        ) : (
          <>
            {plans.length > 1 && (
              <div role="radiogroup" aria-label="How to pay" className="space-y-2.5">
                {plans.map((p) => <PlanChoice key={p.id} plan={p} chosen={p === plan} onChoose={() => { tap(); setChosenId(p.id); }} />)}
              </div>
            )}
            <div className="text-center">
              <Button size="lg" className="w-full" onClick={buy} disabled={!!busy}>{busy === "buy" && <Loader2 className="animate-spin" />}{plan.trial ? "Start free trial" : "Get Tribe Pro"}</Button>
              <p className="mt-3 text-[15px] font-semibold tabular-nums">{plan.trial ? `${plan.trial} free, then ${priceOf(plan)}` : priceOf(plan)}</p>
              {plan.period && <p className="mt-0.5 text-[13px] text-muted-foreground">Renews by itself. Cancel anytime with {storeName()}.</p>}
            </div>
          </>
        )}

      <p className="flex justify-center gap-5 text-[13px] text-muted-foreground">
        {isNative() && <button onClick={restore} disabled={!!busy} className="-my-3 py-3 underline">{busy === "restore" ? "Restoring" : "Restore purchase"}</button>}
        <a href={TERMS} target="_blank" rel="noopener noreferrer" className="-my-3 py-3 underline">Terms</a>
        <a href={PRIVACY} target="_blank" rel="noopener noreferrer" className="-my-3 py-3 underline">Privacy</a>
      </p>
    </>
  );
}

// The sun comes all the way up once Pro is on
function UpgradeSheet({ onClose }) {
  const [bought, setBought] = useState(false);
  return (
    <>
      <div className="relative -mx-5 h-44 flex-shrink-0 overflow-hidden rounded-t-[26px]">
        <Sky progress={bought ? 1 : 0.4} sunX={0.5} className="absolute inset-0" />
      </div>
      {bought ? (
        <>
          <DialogHeader className="pr-0">
            <DialogTitle className="text-[30px]">You&apos;re Pro</DialogTitle>
            <p className="text-base text-muted-foreground">Everything is unlocked.</p>
          </DialogHeader>
          <Button size="lg" onClick={onClose}>Let&apos;s go</Button>
        </>
      ) : <Offer onBought={() => { celebrate(); setBought(true); }} />}
    </>
  );
}

export function ProBadge({ className }) {
  return <span className={cn("inline-flex h-6 flex-shrink-0 items-center rounded-full bg-sun px-2.5 text-xs font-bold text-char", className)}>Pro</span>;
}

export function useUpgradeModal() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return {
    openUpgrade: () => setOpen(true),
    upgradeModal: (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="pt-0 [&>div:first-child]:hidden"><UpgradeSheet onClose={close} /></DialogContent>
      </Dialog>
    ),
  };
}
