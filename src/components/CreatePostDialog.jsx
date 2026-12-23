import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, Image, Loader2, Plus, Video, X } from "lucide-react";
import { toast } from "sonner";
import { chooseMedia, isAndroid, isNative, isVideo, MAX_VIDEO_SECONDS, mediaMessage, prepareMedia, recordVideo, takePhoto } from "@/lib/media";
import { newId } from "@/lib/offline";
import { usePost } from "@/lib/usePost";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

const SOURCES = [
  { label: "Photo", icon: Camera, accept: "image/*", open: takePhoto },
  { label: "Video", icon: Video, accept: "video/*", open: recordVideo },
  { label: "Library", icon: Image, accept: "image/*,video/*", open: isNative && !isAndroid ? chooseMedia : undefined, library: true },
];

const tile = "flex h-[84px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl bg-secondary text-sm font-semibold transition active:scale-95";

// In the app these open the phone's own camera and library. In a browser, a file input does.
function Source({ label, icon: Icon, accept, open, library, onFile }) {
  const inside = <><Icon className="h-6 w-6" strokeWidth={1.8} />{label}</>;
  const shoot = async () => {
    try {
      const file = await open();
      if (file) onFile(file);
    } catch (error) {
      toast.error(mediaMessage(error));
    }
  };
  if (open && isNative) return <button type="button" className={tile} onClick={shoot}>{inside}</button>;
  return (
    <label className={tile}>
      {inside}
      <input type="file" accept={accept} capture={library ? undefined : "environment"} aria-label={label} className="sr-only" onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) onFile(file);
      }} />
    </label>
  );
}

export default function CreatePostDialog() {
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState("");
  const [media, setMedia] = useState(null); // { file, video, preview }
  const [busy, setBusy] = useState(null); // "reading" | "posting"
  const queryClient = useQueryClient();
  const { savePost, postMedia } = usePost();

  useEffect(() => () => { if (media) URL.revokeObjectURL(media.preview); }, [media]);

  const addFile = async (picked) => {
    setBusy("reading");
    try {
      const file = await prepareMedia(picked);
      setMedia({ file, video: isVideo(file), preview: URL.createObjectURL(file) });
    } catch (error) {
      toast.error(mediaMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const reset = () => {
    setOpen(false);
    setContent("");
    setMedia(null);
  };

  const postText = async () => {
    setBusy("posting");
    try {
      await savePost({ id: newId(), content: content.trim() });
      queryClient.invalidateQueries({ queryKey: ["posts"] });
      toast.success("Posted");
      reset();
    } catch {
      toast.error("Couldn't post that. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const handlePost = () => {
    if (!media) return postText();
    if (postMedia(media.file, content)) reset();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus />Post</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Share with the tribe</DialogTitle></DialogHeader>
        <Textarea aria-label="Your post" placeholder="What did you do today?" value={content} onChange={(e) => setContent(e.target.value)} className="min-h-[120px]" />
        {media ? (
          <div className="relative overflow-hidden rounded-3xl bg-char">
            {media.video
              ? <video src={`${media.preview}#t=0.001`} className="max-h-80 w-full object-contain" controls playsInline preload="metadata" />
              : <img src={media.preview} alt="Your photo" className="max-h-80 w-full object-contain" />}
            <button onClick={() => setMedia(null)} aria-label="Remove" className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-char/70 text-bone"><X className="h-5 w-5" /></button>
          </div>
        ) : busy === "reading" ? (
          <div role="status" className="flex h-[84px] items-center justify-center gap-2.5 rounded-2xl bg-secondary text-[15px] font-medium"><Loader2 className="h-5 w-5 animate-spin" />Getting it ready</div>
        ) : (
          <div>
            <div className="grid grid-cols-3 gap-2">
              {SOURCES.map((source) => <Source key={source.label} {...source} onFile={addFile} />)}
            </div>
            <p className="mt-2 text-[13px] text-muted-foreground">Videos up to {MAX_VIDEO_SECONDS} seconds.</p>
          </div>
        )}
        <Button size="lg" onClick={handlePost} disabled={!!busy || (!content.trim() && !media)}>{busy === "posting" && <Loader2 className="animate-spin" />}Post</Button>
      </DialogContent>
    </Dialog>
  );
}
