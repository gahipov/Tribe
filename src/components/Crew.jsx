import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, Check, ChevronRight, Plus, Sun, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/api/supabaseClient";
import { useCrew } from "@/hooks/useCrew";
import { askForPush, pushStatus, startPush } from "@/lib/push";
import { cn } from "@/lib/utils";
import { Avatar, IconButton, Section } from "@/components/Screen";
import InviteDialog from "@/components/InviteDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const ASKED_KEY = "tribe_push_asked";
const firstName = (p) => (p.full_name || "Member").trim().split(" ")[0];
const status = (p) => (p.trained ? "Trained" : p.locked_in ? "Locked in" : p.week_days ? `${p.week_days} this week` : "Not yet");

function Face({ person, onClick }) {
  const done = person.trained || person.locked_in;
  return (
    <button onClick={onClick} aria-label={`${person.full_name || "Tribe member"}: ${status(person)}`} className="flex w-[72px] flex-shrink-0 flex-col items-center transition active:scale-95">
      <span className="relative">
        <Avatar src={person.profile_image} name={person.full_name} className={cn("h-14 w-14 text-xl ring-[3px] ring-offset-2 ring-offset-card", done ? "ring-sun" : "ring-secondary")} />
        {done && (
          <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-card bg-sun text-char">
            {person.trained ? <Check className="h-3.5 w-3.5" strokeWidth={3.5} /> : <Sun className="h-3.5 w-3.5" strokeWidth={2.5} />}
          </span>
        )}
      </span>
      <span className="mt-2.5 w-full truncate text-center text-sm font-semibold leading-tight">{firstName(person)}</span>
      <span className="mt-0.5 w-full truncate text-center text-xs text-muted-foreground">{status(person)}</span>
    </button>
  );
}

// Asked once someone is there to hear about, not when the app first opens
function PushCard() {
  const navigate = useNavigate();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!localStorage.getItem(ASKED_KEY)) pushStatus().then((s) => setShow(s === "prompt"), () => {});
  }, []);
  if (!show) return null;

  const close = () => { localStorage.setItem(ASKED_KEY, "1"); setShow(false); };
  const turnOn = async () => {
    close();
    try {
      if (await askForPush()) { await startPush(navigate); toast.success("Notifications are on"); }
    } catch {
      toast.error("Couldn't turn on notifications. Try again in your iPhone's settings.");
    }
  };
  return (
    <div className="flex items-center gap-3 border-t border-char/[0.07] py-2 pl-4 pr-2">
      <Bell className="h-5 w-5 flex-shrink-0" strokeWidth={1.8} />
      <p className="flex-1 text-sm font-medium leading-snug">Hear it when your tribe trains</p>
      <Button size="sm" variant="secondary" onClick={turnOn}>Turn on</Button>
      <IconButton label="Not now" className="-ml-2 text-muted-foreground" onClick={close}><X /></IconButton>
    </div>
  );
}

function PersonDialog({ person, onClose }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [removing, setRemoving] = useState(false);
  useEffect(() => { setRemoving(false); }, [person?.id]);

  const remove = async () => {
    const { error } = await supabase.rpc("leave_crew", { p_user: person.id });
    if (error) { toast.error("Couldn't remove them. Try again."); return; }
    for (const key of ["crew", "accepted-buddies", "buddy-requests"]) queryClient.invalidateQueries({ queryKey: [key] });
    onClose();
  };

  return (
    <Dialog open={!!person} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        {person && (
          <>
            <DialogHeader className="items-center text-center">
              <Avatar src={person.profile_image} name={person.full_name} className="mb-2 h-20 w-20 text-3xl" />
              <DialogTitle>{person.full_name || "Tribe member"}</DialogTitle>
            </DialogHeader>
            <dl className="divide-y divide-char/10 rounded-3xl bg-background px-4 text-base">
              {[["Trained today", person.trained ? "Yes" : "Not yet"], ["Checklist today", person.locked_in ? "All done" : "Not yet"], ["This week", `${person.week_days} ${person.week_days === 1 ? "workout day" : "workout days"}`]].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 py-3.5"><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold">{value}</dd></div>
              ))}
            </dl>
            <Button size="lg" onClick={() => navigate(`/tribe?tab=people&plan=${person.id}`)}>Plan a workout together</Button>
            {removing
              ? <Button size="lg" variant="destructive" onClick={remove}>Yes, remove {firstName(person)}</Button>
              : <Button size="lg" variant="ghost" className="text-muted-foreground" onClick={() => setRemoving(true)}>Remove from your tribe</Button>}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function Crew() {
  const { data: people } = useCrew();
  const [open, setOpen] = useState(null);
  const [inviting, setInviting] = useState(false);
  if (!people) return null; // still loading, or never loaded and offline

  const trained = people.filter((p) => p.trained).length;
  return (
    <>
      {people.length === 0 ? (
        <button onClick={() => setInviting(true)} className="mt-3 flex w-full items-center gap-4 rounded-[24px] bg-card p-4 text-left shadow-card transition active:scale-[0.98]">
          <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-sun text-char"><UserPlus className="h-5 w-5" /></span>
          <span className="flex-1">
            <span className="block text-base font-semibold leading-tight">Train with a friend</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">See when the other one trains</span>
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </button>
      ) : (
        <Section title="Your tribe" className="mt-5" action={<span className="text-sm font-medium tabular-nums text-muted-foreground">{trained} of {people.length} trained today</span>}>
          <div className="overflow-hidden rounded-[24px] bg-card shadow-card">
            <div className="flex gap-1 overflow-x-auto px-3 pb-4 pt-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {people.map((p) => <Face key={p.id} person={p} onClick={() => setOpen(p)} />)}
              <button onClick={() => setInviting(true)} className="flex w-[72px] flex-shrink-0 flex-col items-center transition active:scale-95">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary"><Plus className="h-6 w-6" /></span>
                <span className="mt-2.5 text-sm font-semibold leading-tight">Invite</span>
              </button>
            </div>
            <PushCard />
          </div>
        </Section>
      )}
      <PersonDialog person={open} onClose={() => setOpen(null)} />
      <InviteDialog open={inviting} onOpenChange={setInviting} />
    </>
  );
}
