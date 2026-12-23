import { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useLightStatusBar } from "@/hooks/useStatusBar";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import Sky from "@/components/Sky";
import { TribeLogo } from "@/components/TribeLogo";
import { proteinTarget } from "@/lib/nutrition";

const INTERESTS = ["Lifting", "Surfing", "Hiking", "Running", "Walking", "Skating", "Calisthenics", "Swimming", "Cycling", "Martial arts", "Basketball", "Yoga"];

// Saving the last step marks the profile as set up, and the app opens by itself
export default function Onboarding() {
  const { user, updateProfile } = useAuth();
  const queryClient = useQueryClient();
  const initialName =
    user?.full_name ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    "";
  const [step, setStep]               = useState(initialName ? 1 : 0);
  const [name, setName]               = useState(initialName);
  const [weight, setWeight]           = useState("");
  const [interests, setInterests]     = useState([]);
  const [saving, setSaving]           = useState(false);

  useLightStatusBar("#8f1c16");

  const toggleInterest = (i) => setInterests(prev =>
    prev.includes(i) ? prev.filter(x => x !== i) : [...prev, i]
  );

  const weightKg = parseFloat(weight) || 0;
  const validWeight = weightKg >= 30 && weightKg <= 300;

  const finish = async () => {
    setSaving(true);
    const { error } = (await updateProfile({
      full_name: name.trim(),
      weight_kg: weightKg,
      fitness_interests: interests,
      protein_goal: proteinTarget(weightKg),
      onboarding_done: true,
    })) || {};
    if (error) {
      toast.error("Couldn't save your profile. Try again.");
      setSaving(false);
      return;
    }
    queryClient.invalidateQueries({ queryKey: ["profile"] });
    toast.success(`Welcome to the Tribe, ${name.trim().split(" ")[0]}`);
  };

  const steps = [
    {
      title: "What's your name?",
      body: (
        <Input aria-label="Your name" value={name} onChange={e => setName(e.target.value)} placeholder="First name" className="h-16 bg-card text-xl" autoFocus />
      ),
      action: <Button size="lg" className="w-full" disabled={!name.trim()} onClick={() => setStep(1)}>Next</Button>,
    },
    {
      title: "One number to hit",
      text: "No calorie counting. Eat real food and hit your protein.",
      body: (
        <>
          <Label htmlFor="weight">What do you weigh?</Label>
          <div className="relative">
            <Input id="weight" type="number" inputMode="decimal" placeholder="80" value={weight} onChange={e => e.target.value.length <= 5 && setWeight(e.target.value)} className="h-16 bg-card pr-14 text-xl" />
            <span className="absolute right-5 top-1/2 -translate-y-1/2 text-base font-semibold text-muted-foreground">kg</span>
          </div>
          {validWeight && (
            <div className="mt-4 rounded-[24px] bg-embers p-6 text-center text-bone animate-in fade-in zoom-in-95">
              <p className="font-title text-[54px] leading-none tabular-nums text-sun">{proteinTarget(weightKg)} g</p>
              <p className="mt-2 text-base font-semibold">of protein a day</p>
            </div>
          )}
        </>
      ),
      action: <Button size="lg" className="w-full" disabled={!validWeight} onClick={() => setStep(2)}>Next</Button>,
    },
    {
      title: "What do you enjoy?",
      text: "Pick everything you like. It helps the right people find you.",
      body: (
        <div className="flex flex-wrap gap-2">
          {INTERESTS.map(i => (
            <button key={i} aria-pressed={interests.includes(i)} onClick={() => toggleInterest(i)}
              className={cn("h-12 rounded-full px-5 text-base font-semibold transition active:scale-95", interests.includes(i) ? "bg-sun text-char" : "bg-card")}>
              {i}
            </button>
          ))}
        </div>
      ),
      action: <Button size="lg" className="w-full" disabled={saving} onClick={finish}>{saving ? "Setting up" : "Lock in"}</Button>,
    },
  ];
  const { title, text, body, action } = steps[step];

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-background">
      <div className="relative h-[34dvh] flex-shrink-0 overflow-hidden bg-primary text-bone">
        <Sky progress={0.1 + step * 0.35} horizon={0.34} className="absolute inset-0" />
        <TribeLogo className="relative ml-5 text-3xl" boltClassName="text-sun" style={{ marginTop: "calc(env(safe-area-inset-top) + 1.25rem)" }} />
      </div>
      <div className="relative -mt-7 flex min-h-0 flex-1 flex-col rounded-t-[26px] bg-background">
        <div className="mx-auto w-full max-w-lg flex-1 overflow-y-auto px-5 pt-7">
          <div className="flex gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={step + 1}>
            {steps.map((_, i) => <span key={i} className={cn("h-1.5 w-8 rounded-full transition-colors", i <= step ? "bg-primary" : "bg-char/10")} />)}
          </div>
          <h1 className="mt-5 font-title text-[30px] leading-[1.15]">{title}</h1>
          {text && <p className="mt-1.5 text-base text-muted-foreground">{text}</p>}
          <div className="py-6">{body}</div>
        </div>
        <div className="mx-auto w-full max-w-lg px-5 pt-3" style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>{action}</div>
      </div>
    </div>
  );
}
