import { useState, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Plus, X, Image } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useUpload } from "@/lib/uploadContext";
import { createTusUpload, getPublicUrl } from "@/lib/tusUpload";

const MAX_VIDEO_DURATION = 30; // seconds
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

function checkVideoDuration(file) {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(video.src);
      resolve(video.duration);
    };
    video.onerror = () => reject(new Error("Could not read video metadata"));
    video.src = URL.createObjectURL(file);
  });
}

export default function CreatePostDialog() {
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState("");
  const [mediaFile, setMediaFile] = useState(null);
  const [mediaPreview, setMediaPreview] = useState(null);
  const [mediaType, setMediaType] = useState("image");
  const fileInputRef = useRef(null);
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { startUpload, onUploadProgress, onSuccess, onError } = useUpload();

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type.startsWith("video/")) {
      try {
        const duration = await checkVideoDuration(file);
        if (duration > MAX_VIDEO_DURATION) {
          toast.error("Videos must be 30 seconds or less.");
          if (fileInputRef.current) fileInputRef.current.value = "";
          return;
        }
      } catch {
        toast.error("Could not read video. Try another file.");
        return;
      }
      setMediaType("video");
    } else {
      setMediaType("image");
    }

    setMediaFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setMediaPreview(ev.target.result);
    reader.readAsDataURL(file);
  };

  const clearMedia = () => {
    setMediaFile(null);
    setMediaPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handlePost = async () => {
    if (!content && !mediaFile) return;

    if (mediaFile && mediaFile.size > MAX_FILE_SIZE) {
      toast.error("File is too large (max 50MB).");
      return;
    }

    const ext = mediaFile ? (mediaType === "video" ? mediaFile.name.split(".").pop() || "mp4" : mediaFile.name.split(".").pop()) : null;
    const objectPath = mediaFile ? `${user.id}/${Date.now()}.${ext}` : null;
    const media_url = objectPath ? getPublicUrl(objectPath) : null;

    // Close dialog immediately
    setOpen(false);
    setContent("");
    setMediaFile(null);
    setMediaPreview(null);

    if (!mediaFile) {
      // Text-only post — insert directly
      const { error } = await supabase.from("posts").insert({
        content,
        media_url: null,
        media_type: null,
        user_id: user.id,
        author_name: user.full_name || "Tribe member",
        author_image: user.profile_image || "",
      });
      if (error) toast.error("Couldn't post that. Try again.");
      else {
        queryClient.invalidateQueries({ queryKey: ["posts"] });
        toast.success("Posted");
      }
      return;
    }

    // Start background TUS upload — insert post row only after upload succeeds
    const { start } = createTusUpload(mediaFile, objectPath, {
      onProgress: onUploadProgress,
      onSuccess: async () => {
        const { error: insertError } = await supabase.from("posts").insert({
          content,
          media_url,
          media_type: mediaType,
          user_id: user.id,
          author_name: user.full_name || "Tribe member",
          author_image: user.profile_image || "",
        });
        if (insertError) {
          onError(new Error("Failed to save post"));
        } else {
          onSuccess();
        }
      },
      onError,
    });
    startUpload(start);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus />Post</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Share with the tribe</DialogTitle></DialogHeader>
        <Textarea aria-label="Your post" placeholder="What did you do today?" value={content} onChange={(e) => setContent(e.target.value)} className="min-h-[120px]" />
        {mediaPreview ? (
          <div className="relative overflow-hidden rounded-3xl">
            {mediaType === "video"
              ? <video src={mediaPreview} className="max-h-72 w-full object-cover" controls playsInline />
              : <img src={mediaPreview} alt="" className="max-h-72 w-full object-cover" />}
            <button onClick={clearMedia} aria-label="Remove" className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-char/70 text-bone"><X className="h-5 w-5" /></button>
          </div>
        ) : (
          <label className="flex h-24 cursor-pointer items-center justify-center gap-3 rounded-3xl border-[1.5px] border-dashed border-char/20 active:bg-secondary">
            <Image className="h-6 w-6 text-primary" />
            <span><span className="block text-[15px] font-semibold">Add a photo or video</span><span className="block text-[13px] text-muted-foreground">Videos up to 30 seconds</span></span>
            <input ref={fileInputRef} type="file" accept="image/*,video/*" className="hidden" onChange={handleFileChange} />
          </label>
        )}
        <Button size="lg" onClick={handlePost} disabled={!content.trim() && !mediaFile}>Post</Button>
      </DialogContent>
    </Dialog>
  );
}
