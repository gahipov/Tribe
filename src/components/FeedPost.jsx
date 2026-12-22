import { Heart, MessageCircle, Share2, MapPin, Play, Trash2, Flag, UserX, MoreHorizontal, Volume2, VolumeX } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import moment from "moment";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { tap } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { Avatar, Confirm, IconButton } from "@/components/Screen";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import WorkoutPlanCard from "@/components/WorkoutPlanCard";

// Videos start silent, so scrolling the feed never stops the music you train to.
// Turning the sound on counts for the videos after it too.
let soundOn = false;

const REPORT_REASONS = ["Spam", "Inappropriate content", "Harassment", "Misinformation", "Other"];

function MenuRow({ icon: Icon, className, children, ...props }) {
  return (
    <button className={cn("flex h-14 w-full items-center gap-3 px-4 text-left text-base font-semibold active:bg-secondary", className)} {...props}>
      {Icon && <Icon className="h-5 w-5" />}{children}
    </button>
  );
}

export default function FeedPost({ post, onOpenComments, onOpenShare, onBlock }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isOwner = user?.id === post.user_id;
  const [liked, setLiked] = useState(() => !!post.post_likes?.some((l) => l.user_id === user?.id));
  const [likesCount, setLikesCount] = useState(post.likes_count || 0);
  const [sheet, setSheet] = useState(null); // "menu" | "report"
  const [confirming, setConfirming] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [showHeart, setShowHeart] = useState(false);
  const [near, setNear] = useState(false);
  const [muted, setMuted] = useState(!soundOn);
  const videoRef = useRef(null);
  const lastTapRef = useRef(0);
  const heartTimerRef = useRef(null);
  const singleTapTimer = useRef(null);

  // Videos only load when they are about to be seen, and let go once they are far away
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: "800px 0px" });
    observer.observe(video);
    return () => observer.disconnect();
  }, [post.media_url]);

  // They play while most of them is on screen
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !near) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setMuted(!soundOn);
        video.muted = !soundOn;
        video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      } else {
        video.pause();
        setPlaying(false);
      }
    }, { threshold: 0.6 });
    observer.observe(video);
    return () => { observer.disconnect(); setPlaying(false); };
  }, [near]);

  useEffect(() => () => {
    clearTimeout(heartTimerRef.current);
    clearTimeout(singleTapTimer.current);
  }, []);

  const handleLike = async () => {
    tap();
    const newLiked = !liked;
    setLiked(newLiked);
    setLikesCount((c) => (newLiked ? c + 1 : c - 1));
    try {
      const { data, error } = await supabase.rpc("toggle_like", { p_post_id: post.id });
      if (error) throw error;
      if (data?.likes_count != null) setLikesCount(data.likes_count);
    } catch {
      // rollback
      setLiked(!newLiked);
      setLikesCount((c) => (newLiked ? c - 1 : c + 1));
    }
  };

  // One tap plays or pauses a video, two taps like the post
  const handleTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      // double-tap
      clearTimeout(singleTapTimer.current);
      lastTapRef.current = 0;
      if (!liked) handleLike();
      setShowHeart(true);
      const t = setTimeout(() => setShowHeart(false), 900);
      heartTimerRef.current = t;
    } else {
      // single-tap: schedule play toggle after 300ms
      singleTapTimer.current = setTimeout(() => {
        if (!videoRef.current) return;
        if (videoRef.current.paused) {
          videoRef.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
        } else {
          videoRef.current.pause();
          setPlaying(false);
        }
      }, 300);
      lastTapRef.current = now;
    }
  };

  const toggleSound = (e) => {
    e.stopPropagation();
    soundOn = muted;
    setMuted(!soundOn);
  };

  const submitReport = async (reason) => {
    setSheet(null);
    try { await supabase.from('reports').insert({ reporter_id: user?.id, post_id: post.id, reported_user_id: post.user_id, reason }); } catch { /* best effort */ }
    toast.success("Thanks. We'll look at this post.");
  };

  const handleBlock = async () => {
    setSheet(null);
    try { await supabase.from('blocked_users').insert({ user_id: user?.id, blocked_user_id: post.user_id }); } catch { /* best effort */ }
    toast.success("Blocked. You won't see their posts.");
    onBlock?.(post.user_id);
  };

  const handleDelete = async () => {
    setConfirming(false);
    const { error } = await supabase.from("posts").delete().eq("id", post.id);
    if (error) { toast.error("Couldn't delete that post. Try again."); return; }
    toast.success("Post deleted");
    const path = post.media_url?.split("/object/public/media/")[1];
    if (path) supabase.storage.from("media").remove([decodeURIComponent(path)]).catch(() => {}); // best effort
    queryClient.invalidateQueries({ queryKey: ["posts"] });
  };

  const isPlan = post.post_type === "workout_plan" && post.plan_data;

  return (
    <article className="overflow-hidden rounded-[24px] bg-card shadow-card">
      <header className="flex items-center gap-3 py-3 pl-4 pr-2">
        <Avatar src={post.author_image} name={post.author_name} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold">{post.author_name || "Tribe member"}</p>
          <p className="flex items-center gap-1 truncate text-[13px] text-muted-foreground">
            {moment(post.created_at).fromNow()}
            {post.location && <><MapPin className="ml-1 h-3.5 w-3.5" />{post.location}</>}
          </p>
        </div>
        <IconButton label="Post options" className="text-muted-foreground" onClick={() => setSheet("menu")}><MoreHorizontal /></IconButton>
      </header>

      {isPlan ? <WorkoutPlanCard plan={post.plan_data} /> : post.media_url ? (
        <div className="relative aspect-[4/5] bg-char" onClick={handleTap}>
          {post.media_type === "video"
            ? <video ref={videoRef} src={near ? `${post.media_url}#t=0.001` : undefined} className="h-full w-full object-cover" loop muted={muted} playsInline preload="metadata" />
            : <img src={post.media_url} alt="" loading="lazy" className="h-full w-full object-cover" />}
          {post.media_type === "video" && !playing && (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-char/50 text-bone"><Play className="h-7 w-7 translate-x-0.5 fill-current" /></span>
            </span>
          )}
          {post.media_type === "video" && (
            <button aria-label={muted ? "Turn sound on" : "Turn sound off"} onClick={toggleSound} className="absolute bottom-2 right-2 flex h-11 w-11 items-center justify-center">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-char/50 text-bone">{muted ? <VolumeX className="h-[18px] w-[18px]" /> : <Volume2 className="h-[18px] w-[18px]" />}</span>
            </button>
          )}
          {showHeart && <Heart className="pointer-events-none absolute inset-0 m-auto h-24 w-24 animate-in fill-bone text-bone zoom-in-50 fade-in" />}
        </div>
      ) : (
        <p onClick={handleTap} className="whitespace-pre-line break-words px-4 pb-1 text-[19px] font-medium leading-snug">{post.content}</p>
      )}

      <div className="flex items-center gap-1 px-2 py-1.5 text-[15px] font-semibold tabular-nums">
        <button onClick={handleLike} aria-pressed={liked} aria-label="Like" className="flex h-11 min-w-11 items-center gap-1.5 rounded-full px-2.5 active:bg-secondary">
          <Heart className={cn("h-6 w-6 transition-transform", liked && "scale-110 fill-primary text-primary")} />{likesCount > 0 && likesCount}
        </button>
        <button onClick={onOpenComments} aria-label="Comments" className="flex h-11 min-w-11 items-center gap-1.5 rounded-full px-2.5 active:bg-secondary">
          <MessageCircle className="h-6 w-6" />{post.comments_count > 0 && post.comments_count}
        </button>
        <button onClick={onOpenShare} aria-label="Share" className="ml-auto flex h-11 w-11 items-center justify-center rounded-full active:bg-secondary"><Share2 className="h-[22px] w-[22px]" /></button>
      </div>

      {(post.media_url && post.content || post.exercise_tags?.length > 0) && (
        <div className="px-4 pb-4 text-[15px] leading-snug">
          {post.media_url && post.content && <p className="whitespace-pre-line break-words"><span className="font-bold">{post.author_name}</span> {post.content}</p>}
          {post.exercise_tags?.length > 0 && <p className="mt-1 font-medium text-sea">{post.exercise_tags.map((t) => `#${t}`).join(" ")}</p>}
        </div>
      )}

      <Dialog open={!!sheet} onOpenChange={(o) => { if (!o) setSheet(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{sheet === "report" ? "What's wrong with it?" : "Post options"}</DialogTitle></DialogHeader>
          <div className="divide-y divide-char/10 overflow-hidden rounded-3xl bg-background">
            {sheet === "report" ? REPORT_REASONS.map((r) => <MenuRow key={r} onClick={() => submitReport(r)}>{r}</MenuRow>)
              : isOwner ? <MenuRow icon={Trash2} className="text-primary" onClick={() => { setSheet(null); setConfirming(true); }}>Delete post</MenuRow>
              : (
                <>
                  <MenuRow icon={Flag} onClick={() => setSheet("report")}>Report post</MenuRow>
                  <MenuRow icon={UserX} className="text-primary" onClick={handleBlock}>Block {post.author_name || "this person"}</MenuRow>
                </>
              )}
          </div>
        </DialogContent>
      </Dialog>
      <Confirm open={confirming} onClose={() => setConfirming(false)} title="Delete this post?" text="You can't undo this." onConfirm={handleDelete} />
    </article>
  );
}
