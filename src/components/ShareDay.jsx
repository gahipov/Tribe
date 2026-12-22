import { useEffect, useMemo, useState } from "react";
import { Check, ImagePlus, Loader2, Share2, Sunrise } from "lucide-react";
import { toast } from "sonner";
import { useMeals, useWorkouts } from "@/hooks/useTribeData";
import { useAuth } from "@/lib/AuthContext";
import { drawDayCard } from "@/lib/dayCard";
import { useDayLog } from "@/lib/dayLog";
import { dayWins } from "@/lib/dayWins";
import { tap } from "@/lib/haptics";
import { mediaMessage, preparePhoto } from "@/lib/media";
import { localDate } from "@/lib/nutrition";
import { shareImage } from "@/lib/shareImage";
import { usePost } from "@/lib/usePost";
import { cn } from "@/lib/utils";
import PhotoInput from "@/components/PhotoInput";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

const STORY = 1920;
const place = "flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-secondary text-sm font-semibold transition active:scale-95";

function Editor({ wins, lockedIn, share, onClose }) {
  const { user } = useAuth();
  const { postMedia } = usePost();
  const [hidden, setHidden] = useState([]);
  const [photo, setPhoto] = useState(null);
  const [caption, setCaption] = useState("");
  const [card, setCard] = useState(null); // { post, story, preview }
  const [failed, setFailed] = useState(false);

  const shown = useMemo(() => wins.filter((w) => !hidden.includes(w.id)), [wins, hidden]);
  const headline = lockedIn && shown.some((w) => w.habits) ? "Locked in" : "Today's wins";

  // Both pictures are ready before a tap, because phones only open the share menu straight after one
  useEffect(() => {
    let current = true;
    const card = { wins: shown, headline, date: new Date(), name: user?.full_name, share, photo };
    (async () => {
      try {
        const post = await drawDayCard(card);
        const story = await drawDayCard({ ...card, height: STORY });
        if (current) { setCard({ post, story, preview: URL.createObjectURL(post) }); setFailed(false); }
      } catch {
        if (current) setFailed(true);
      }
    })();
    return () => { current = false; };
  }, [shown, headline, share, photo, user?.full_name]);

  useEffect(() => () => { if (card) URL.revokeObjectURL(card.preview); }, [card]);

  const pickPhoto = async (picked) => {
    try {
      const small = URL.createObjectURL(await preparePhoto(picked, STORY));
      const image = new Image();
      image.src = small;
      await image.decode();
      URL.revokeObjectURL(small);
      setPhoto(image);
    } catch (error) {
      toast.error(mediaMessage(error));
    }
  };

  const toggle = (id) => {
    tap();
    setHidden((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : shown.length > 1 ? [...ids, id] : ids));
  };

  const post = () => { if (postMedia(card.post, caption)) onClose(); };
  const send = async () => {
    try {
      if (await shareImage(card.story) === "saved") toast.success("Picture saved");
    } catch {
      toast.error("Couldn't open sharing. Try again.");
    }
  };

  return (
    <>
      <DialogHeader><DialogTitle>Share your day</DialogTitle></DialogHeader>
      <div className="mx-auto flex aspect-[4/5] w-full max-w-[300px] items-center justify-center overflow-hidden rounded-3xl bg-char text-bone">
        {card ? <img src={card.preview} alt={`Your day: ${shown.map((w) => `${w.title}, ${w.detail}`).join("; ")}`} className="h-full w-full object-cover" />
          : failed ? <p className="px-6 text-center text-[15px]">Couldn't make the picture. Close this and try again.</p>
            : <Loader2 className="h-6 w-6 animate-spin" />}
      </div>
      <div className="flex gap-2">
        <PhotoInput label="Use your own photo" onFile={pickPhoto} className={place}><ImagePlus className="h-5 w-5" />{photo ? "Change photo" : "Use your photo"}</PhotoInput>
        {photo && <button className={place} onClick={() => setPhoto(null)}><Sunrise className="h-5 w-5" />Use the sunrise</button>}
      </div>
      {wins.length > 1 && (
        <div role="group" aria-label="What to show" className="flex flex-wrap gap-2">
          {wins.map((w) => {
            const on = !hidden.includes(w.id);
            return (
              <button key={w.id} role="checkbox" aria-checked={on} onClick={() => toggle(w.id)} className={cn("flex h-11 max-w-full items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition active:scale-95", on ? "bg-char text-bone" : "bg-secondary text-muted-foreground")}>
                {on && <Check className="h-4 w-4 flex-shrink-0" strokeWidth={3} />}<span className="truncate">{w.title}</span>
              </button>
            );
          })}
        </div>
      )}
      <Textarea aria-label="Caption" placeholder="Add a caption (optional)" value={caption} onChange={(e) => setCaption(e.target.value)} className="min-h-[60px]" />
      <div className="grid gap-2">
        <Button size="lg" disabled={!card} onClick={post}>Post to the tribe</Button>
        <Button size="lg" variant="secondary" disabled={!card} onClick={send}><Share2 />Instagram and other apps</Button>
      </div>
    </>
  );
}

// A button that turns today into one picture. Not there until something went well.
// `day` is today's checklist, if the screen already has it.
export default function ShareDay({ day, variant, className, onPosted }) {
  const { user } = useAuth();
  const { data: meals = [] } = useMeals();
  const { data: workouts = [] } = useWorkouts();
  const [log] = useDayLog(user?.id);
  const [open, setOpen] = useState(false);
  const date = localDate();
  const today = day || log[date];
  const summary = useMemo(
    () => dayWins({ date, workouts, meals, day: today, proteinGoal: user?.protein_goal || undefined }),
    [date, workouts, meals, today, user?.protein_goal],
  );
  if (!summary.wins.length) return null;

  return (
    <>
      <Button size="lg" variant={variant || (summary.lockedIn ? "sun" : "secondary")} className={className} onClick={() => setOpen(true)}><Share2 />Share your day</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>{open && <Editor {...summary} onClose={() => { setOpen(false); onPosted?.(); }} />}</DialogContent>
      </Dialog>
    </>
  );
}
