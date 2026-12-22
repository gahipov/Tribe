import { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Flame, ChevronRight, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { proteinTarget } from "@/lib/nutrition";

const INTERESTS = ["Powerlifting","Bodybuilding","CrossFit","Running","Calisthenics","HIIT","Yoga","Swimming","Cycling","Basketball"];

const TOTAL_STEPS = 3;

export default function Onboarding({ onDone }) {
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

  const toggleInterest = (i) => setInterests(prev =>
    prev.includes(i) ? prev.filter(x => x !== i) : [...prev, i]
  );

  const weightKg = parseFloat(weight) || 0;
  const validWeight = weightKg >= 30 && weightKg <= 300;

  const finish = async () => {
    setSaving(true);
    const { error } = (await updateProfile({
      full_name: name.trim() || user?.email,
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
    toast.success(`Welcome to Tribe, ${name || "athlete"}! 🔥`);
    setSaving(false);
    onDone();
  };

  const steps = [
    // ── 0: Name ──
    <div key="name" className="space-y-6">
      <div className="text-center">
        <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
          <Flame className="h-8 w-8 text-primary" />
        </div>
        <h2 className="font-display text-2xl font-bold">Welcome to Tribe</h2>
        <p className="text-muted-foreground text-sm mt-1">Your fitness community starts here</p>
      </div>
      <div>
        <p className="text-sm font-medium mb-2">What should we call you?</p>
        <Input value={name} onChange={e => setName(e.target.value)} placeholder="Your name"
          className="bg-secondary border-border text-lg h-12" autoFocus />
      </div>
      <Button onClick={() => setStep(1)} className="w-full h-12 font-heading font-bold rounded-2xl">
        Let's Go <ChevronRight className="h-4 w-4 ml-1" />
      </Button>
    </div>,

    // ── 1: Protein target ──
    <div key="protein" className="space-y-5">
      <div>
        <h2 className="font-heading font-bold text-xl">One number to hit</h2>
        <p className="text-sm text-muted-foreground mt-1">No calorie counting. Eat real food and hit your protein.</p>
      </div>
      <div>
        <label htmlFor="weight" className="text-sm font-medium mb-2 block">What do you weigh?</label>
        <div className="relative">
          <Input id="weight" type="number" inputMode="decimal" placeholder="80" value={weight}
            onChange={e => e.target.value.length <= 5 && setWeight(e.target.value)}
            className="bg-secondary border-border pr-10 h-12 text-lg" />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">kg</span>
        </div>
      </div>
      {validWeight && (
        <div className="bg-secondary rounded-2xl p-5 text-center">
          <p className="font-heading font-bold text-4xl text-primary">{proteinTarget(weightKg)}g</p>
          <p className="text-sm text-muted-foreground mt-1">protein a day</p>
        </div>
      )}
      <Button onClick={() => setStep(2)} disabled={!validWeight} className="w-full h-12 font-heading font-bold rounded-2xl">
        Next <ChevronRight className="h-4 w-4 ml-1" />
      </Button>
    </div>,

    // ── 2: Interests ──
    <div key="interests" className="space-y-5">
      <div>
        <h2 className="font-heading font-bold text-xl">What do you train?</h2>
        <p className="text-sm text-muted-foreground mt-1">Pick all that apply — helps find your tribe</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {INTERESTS.map(i => (
          <button key={i} onClick={() => toggleInterest(i)}
            className={cn("px-3 py-1.5 rounded-full text-sm font-heading font-medium border transition-all",
              interests.includes(i) ? "bg-primary text-primary-foreground border-primary" : "bg-secondary border-border text-foreground")}>
            {interests.includes(i) && <Check className="h-3 w-3 inline mr-1" />}{i}
          </button>
        ))}
      </div>
      <Button onClick={finish} disabled={saving} className="w-full h-12 font-heading font-bold rounded-2xl">
        {saving ? "Setting up…" : "Start Training 🔥"}
      </Button>
    </div>,
  ];

  return (
    <div className="fixed inset-0 z-[80] bg-background flex flex-col items-center justify-center p-6">
      <div className="flex gap-2 mb-8">
        {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
          <div key={i} className={cn("h-1.5 rounded-full transition-all duration-300",
            i === step ? "w-8 bg-primary" : i < step ? "w-4 bg-primary/50" : "w-4 bg-secondary")} />
        ))}
      </div>
      <div className="w-full max-w-sm overflow-y-auto max-h-[80dvh]">
        {steps[step]}
      </div>
    </div>
  );
}
