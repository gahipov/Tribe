import { Loader2, Repeat2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const APP_LINK = "https://apps.apple.com/app/id6775563561";

export default function ShareSheet({ post, open, onClose }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [sharing, setSharing] = useState(false);

  const handleShareToTribe = async () => {
    if (sharing) return;
    setSharing(true);
    const { error } = await supabase.from("posts").insert({
      post_type: "repost",
      original_post_id: post.id,
      content: post.content,
      media_url: post.media_url,
      media_type: post.media_type,
      user_id: user.id,
      author_name: user.full_name || "Tribe member",
      author_image: user.profile_image || "",
    });
    setSharing(false);
    if (error) { toast.error("Couldn't share that. Try again."); return; }
    queryClient.invalidateQueries({ queryKey: ["posts"] });
    toast.success("Shared with the tribe");
    onClose();
  };

  // Posts have no web page of their own, so the link goes to the app
  const handleNativeShare = async () => {
    try {
      await navigator.share({ title: "Tribe", text: post.content || `${post.author_name || "Someone"} is locked in on Tribe.`, url: APP_LINK });
      onClose();
    } catch { /* closed without sharing: stay on the sheet */ }
  };

  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Share</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <Button size="lg" onClick={handleShareToTribe} disabled={sharing}>{sharing ? <Loader2 className="animate-spin" /> : <Repeat2 />}Repost to the tribe</Button>
          {canShare && <Button size="lg" variant="secondary" onClick={handleNativeShare}><Share2 />Share outside the app</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
