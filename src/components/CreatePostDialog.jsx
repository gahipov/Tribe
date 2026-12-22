import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, Image, Loader2, Plus, Video, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { fileEnding, isNative, isVideo, MAX_VIDEO_SECONDS, mediaMessage, prepareMedia, recordVideo, takePhoto } from "@/lib/media";
import { newId } from "@/lib/offline";
import { createTusUpload, getPublicUrl } from "@/lib/tusUpload";
import { useUpload } from "@/lib/uploadContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

const ALREADY_SAVED = "23505"; // an earlier try got through, but its answer was lost

const SOURCES = [
  { label: "Photo", icon: Camera, accept: "image/*", open: takePhoto },
  { label: "Video", icon: Video, accept: "video/*", open: recordVideo },
  { label: "Library", icon: Image, accept: "image/*,video/*" },
];

const tile = "flex h-[84px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl bg-secondary text-sm font-semibold transition active:scale-95";

// In the app, Photo and Video open the phone's own camera. In a browser, a file input does.
function Source({ label, icon: Icon, accept, open, onFile }) {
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
      <input type="file" accept={accept} capture={open ? "environment" : undefined} aria-label={label} className="sr-only" onChange={(e) => {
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
  const { user } = useAuth();
  const { status, startUpload, onUploadProgress, onSuccess, onError } = useUpload();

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

  const savePost = async (fields) => {
    const { error } = await supabase.from("posts").insert({
      content: content.trim(),
      media_url: null,
      media_type: null,
      user_id: user.id,
      author_name: user.full_name || "Tribe member",
      author_image: user.profile_image || "",
      ...fields,
    });
    if (error && error.code !== ALREADY_SAVED) throw error;
  };

  const postText = async () => {
    setBusy("posting");
    try {
      await savePost({ id: newId() });
      queryClient.invalidateQueries({ queryKey: ["posts"] });
      toast.success("Posted");
      reset();
    } catch {
      toast.error("Couldn't post that. Try again.");
    } finally {
      setBusy(null);
    }
  };

  // Uploads in the background, then adds the post. A retry carries on from where it stopped.
  const postMedia = () => {
    const { file, video } = media;
    const id = newId();
    const path = `${user.id}/${id}.${fileEnding(file)}`;
    let uploaded = false;
    const finish = async () => {
      uploaded = true;
      try {
        await savePost({ id, media_url: getPublicUrl(path), media_type: video ? "video" : "image" });
        onSuccess();
      } catch (error) {
        onError(error);
      }
    };
    const upload = createTusUpload(file, path, { onProgress: onUploadProgress, onSuccess: finish, onError });
    startUpload(() => (uploaded ? finish() : upload.start()));
    reset();
  };

  const handlePost = () => {
    if (!media) return postText();
    if (status === "uploading" || status === "error") return toast.info("Your last post is still uploading. Give it a moment.");
    return postMedia();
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
          <div role="status" aria-label="Opening your file" className="flex h-[84px] items-center justify-center rounded-2xl bg-secondary"><Loader2 className="h-6 w-6 animate-spin" /></div>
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
