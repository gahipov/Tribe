import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/api/supabaseClient";
import { cleanCode, codeFromUrl, dropCode, isCode, keepCode, loadInvite, shareInvite, waitingCode } from "@/lib/invites";
import { isNative } from "@/lib/media";
import { notify } from "@/lib/notify";
import { startPush } from "@/lib/push";
import { useAuth } from "@/lib/AuthContext";
import { Avatar } from "@/components/Screen";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Send your own link, or type in the code of someone else's
export default function InviteDialog({ open, onOpenChange }) {
  const [invite, setInvite] = useState(null);
  const [failed, setFailed] = useState(false);
  const [code, setCode] = useState("");

  // Ready before the tap, because phones only open the share menu straight after one
  useEffect(() => {
    if (!open || invite) return;
    setFailed(false);
    loadInvite().then(setInvite, () => setFailed(true));
  }, [open, invite]);

  const share = async () => {
    try {
      if (await shareInvite(invite) === "copied") toast.success("Link copied");
    } catch {
      toast.error("Couldn't open sharing. Try again.");
    }
  };
  const useCode = (e) => {
    e.preventDefault();
    onOpenChange(false);
    setCode("");
    keepCode(cleanCode(code));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Train with a friend</DialogTitle>
          <DialogDescription className="text-[15px]">You each see when the other trains or finishes their checklist. Never weight, food or progress photos.</DialogDescription>
        </DialogHeader>
        <Button size="lg" disabled={!invite} onClick={share}>{invite || failed ? <Share2 /> : <Loader2 className="animate-spin" />}Send your invite link</Button>
        {invite && <p className="text-center text-sm text-muted-foreground">Or give them your code: <span className="font-bold tracking-wider text-foreground">{invite.code}</span></p>}
        {failed && <p className="text-center text-sm text-muted-foreground">Can't make your link right now. Check your internet and try again.</p>}
        <form onSubmit={useCode} className="border-t border-char/10 pt-4">
          <Label htmlFor="invite-code">Did a friend give you a code?</Label>
          <div className="flex gap-2">
            <Input id="invite-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Their code" autoCapitalize="characters" autoCorrect="off" autoComplete="off" maxLength={12} className="min-w-0 flex-1 uppercase placeholder:normal-case" />
            <Button type="submit" variant="secondary" className="h-[52px]" disabled={!isCode(cleanCode(code))}>Add</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Lives above every screen: catches invite links and notifications, and asks before adding anyone
export function InviteCatcher() {
  const { user, onboardingDone } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [invite, setInvite] = useState(null); // { code, full_name, profile_image }
  const [busy, setBusy] = useState(false);
  const ready = !!user?.id && onboardingDone;

  useEffect(() => {
    if (!isNative) return;
    const listener = import("@capacitor/app").then(({ App }) => App.addListener("appUrlOpen", ({ url }) => {
      const code = codeFromUrl(url);
      if (code) keepCode(code);
    }));
    return () => { listener.then((l) => l.remove(), () => {}); };
  }, []);

  useEffect(() => { if (ready) startPush(navigate).catch(() => {}); }, [ready, user?.id, navigate]);

  useEffect(() => {
    if (!ready) return;
    const look = async () => {
      const code = waitingCode();
      if (!code) return;
      const { data, error } = await supabase.rpc("invite_from", { p_code: code });
      if (error) { toast.error("Couldn't open that invite. Try again when you're online."); return; }
      dropCode();
      const person = data?.[0];
      if (!person) toast.error("That invite doesn't work. Ask your friend for a new one.");
      else if (person.already) toast.info(`${person.full_name || "Your friend"} is already in your tribe.`);
      else setInvite({ ...person, code });
    };
    look();
    window.addEventListener("tribe-invite", look);
    return () => window.removeEventListener("tribe-invite", look);
  }, [ready]);

  const name = invite?.full_name || "your friend";
  const accept = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc("accept_invite", { p_code: invite.code });
    setBusy(false);
    if (error || !data) { toast.error("Couldn't add them. Try again."); return; }
    notify("accepted", data);
    for (const key of ["crew", "accepted-buddies", "incoming-buddy-requests", "buddy-requests"]) queryClient.invalidateQueries({ queryKey: [key] });
    setInvite(null);
    toast.success(`${name} is in your tribe`);
    navigate("/");
  };

  return (
    <Dialog open={!!invite} onOpenChange={(o) => { if (!o) setInvite(null); }}>
      <DialogContent>
        <DialogHeader className="items-center text-center">
          <Avatar src={invite?.profile_image} name={invite?.full_name} className="mb-2 h-20 w-20 text-3xl" />
          <DialogTitle>Train with {name}?</DialogTitle>
          <DialogDescription className="text-[15px]">You&apos;ll each see when the other trains or finishes their checklist. Never weight, food or progress photos.</DialogDescription>
        </DialogHeader>
        <Button size="lg" disabled={busy} onClick={accept}>{busy && <Loader2 className="animate-spin" />}Add to my tribe</Button>
        <Button size="lg" variant="ghost" onClick={() => setInvite(null)}>Not now</Button>
      </DialogContent>
    </Dialog>
  );
}
