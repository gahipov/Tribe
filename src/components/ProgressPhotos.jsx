import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { differenceInCalendarDays, format, isSameYear } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { supabase } from "@/api/supabaseClient";

const asDate = (m) => new Date(`${m.date}T12:00:00`);
const dayLabel = (m) => format(asDate(m), isSameYear(asDate(m), new Date()) ? "d MMM" : "d MMM yyyy");

const DAY = 24 * 60 * 60;
const pathOf = (url) => { const m = url.match(/\/body-photos\/([^?]+)/); return m && decodeURIComponent(m[1]); };

// Progress photos are private: each one opens through a link made for its owner that stops working after a day
function usePrivatePhotos(photos) {
  const paths = photos.map((p) => pathOf(p.photo_url)).filter(Boolean);
  const { data: links = {} } = useQuery({
    queryKey: ["photo-links", ...photos.map((p) => p.photo_url)],
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("body-photos").createSignedUrls(paths, DAY);
      if (error) throw error;
      return Object.fromEntries(data.map((d) => [d.path, d.signedUrl]));
    },
    enabled: paths.length > 0,
    staleTime: (DAY / 2) * 1000,
    gcTime: (DAY / 2) * 1000,
    refetchInterval: (DAY / 2) * 1000,
  });
  return photos.map((p) => { const path = pathOf(p.photo_url); return path ? { ...p, photo_url: links[path] } : p; });
}

function gap(before, after) {
  const days = differenceInCalendarDays(asDate(after), asDate(before));
  const weeks = Math.round(days / 7);
  const time = days < 14 ? `${days} ${days === 1 ? "day" : "days"}` : `${weeks} weeks`;
  if (!before.weight_kg || !after.weight_kg) return time;
  const kg = Math.round((after.weight_kg - before.weight_kg) * 10) / 10;
  return `${time}, ${kg === 0 ? "same weight" : `${kg > 0 ? "+" : ""}${kg} kg`}`;
}

// Photos run from the oldest on the left to the newest on the right, like the weight chart.
// A long row opens at its newest end.
function PhotoRow({ className, children }) {
  const row = useRef(null);
  useEffect(() => { row.current.scrollLeft = row.current.scrollWidth; }, []);
  return <div ref={row} className={cn("-mx-5 flex gap-2 overflow-x-auto px-5", className)}>{children}</div>;
}

function Compare({ photos, start }) {
  const [pair, setPair] = useState(start); // the two dates, older on the left
  const [side, setSide] = useState(0);
  const shown = pair.map((date) => photos.find((p) => p.date === date));
  const [before, after] = shown;
  const pick = (date) => {
    const next = pair.map((d, i) => (i === side ? date : d)).sort();
    setPair(next);
    if (next[0] !== next[1]) setSide(next.indexOf(date));
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{before.date === after.date ? "Your progress" : gap(before, after)}</DialogTitle>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-2">
        {shown.map((p, i) => (
          <button key={i} aria-pressed={side === i} aria-label={`${i === 0 ? "Left" : "Right"} photo, ${dayLabel(p)}. Tap to change it.`} onClick={() => setSide(i)} className="text-left">
            <img src={p.photo_url} alt="" className={cn("aspect-[3/4] w-full rounded-3xl bg-secondary object-cover ring-offset-2 ring-offset-card", side === i && "ring-[3px] ring-primary")} />
            <span className="mt-2 block text-[15px] font-bold">{dayLabel(p)}</span>
            {p.weight_kg > 0 && <span className="block text-sm tabular-nums text-muted-foreground">{p.weight_kg} kg</span>}
          </button>
        ))}
      </div>
      <div>
        <p className="text-sm font-semibold">Pick the {side === 0 ? "left" : "right"} photo</p>
        <PhotoRow className="mt-2">
          {photos.map((p) => (
            <button key={p.date} aria-pressed={pair[side] === p.date} aria-label={dayLabel(p)} onClick={() => pick(p.date)} className="w-16 flex-shrink-0">
              <img src={p.photo_url} alt="" loading="lazy" className={cn("aspect-[3/4] w-full rounded-xl bg-secondary object-cover transition-opacity", pair[side] !== p.date && "opacity-50")} />
              <span className="mt-1 block text-center text-xs font-medium text-muted-foreground">{dayLabel(p)}</span>
            </button>
          ))}
        </PhotoRow>
      </div>
    </>
  );
}

// `photos` are body measurements that have a photo, oldest first
export default function ProgressPhotos({ photos: saved }) {
  const photos = usePrivatePhotos(saved);
  const [open, setOpen] = useState(null); // the two dates to start with
  if (!photos.length) return null;
  const oldest = photos[0].date;
  const newest = photos[photos.length - 1].date;
  const view = photos.find((p) => p.date === open?.[1]);

  return (
    <div className="mt-4">
      <PhotoRow>
        {photos.map((p) => (
          <button key={p.date} aria-label={`Open your photo from ${dayLabel(p)}`} onClick={() => setOpen([oldest, p.date === oldest ? newest : p.date])} className="w-24 flex-shrink-0 text-left transition active:scale-95">
            <img src={p.photo_url} alt="" loading="lazy" className="aspect-[3/4] w-full rounded-2xl bg-secondary object-cover" />
            <span className="mt-1 block text-[13px] font-medium text-muted-foreground">{dayLabel(p)}</span>
          </button>
        ))}
      </PhotoRow>
      {photos.length > 1 && <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => setOpen([oldest, newest])}>Compare first and latest</Button>}
      <Dialog open={!!open} onOpenChange={(o) => { if (!o) setOpen(null); }}>
        <DialogContent>
          {view && (photos.length > 1
            ? <Compare photos={photos} start={open} />
            : (
              <>
                <DialogHeader><DialogTitle>{dayLabel(view)}</DialogTitle></DialogHeader>
                <img src={view.photo_url} alt="Your progress photo" className="w-full rounded-3xl" />
                <p className="text-[15px] text-muted-foreground">Add another photo in a week or two to compare them side by side.</p>
              </>
            ))}
        </DialogContent>
      </Dialog>
    </div>
  );
}
