import { useState } from "react";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Send, MessageCircle } from "lucide-react";
import moment from "moment";
import { Avatar, EmptyState, Loading } from "@/components/Screen";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export default function CommentsDrawer({ post, open, onClose }) {
  const { user } = useAuth();
  const [text, setText] = useState("");
  const queryClient = useQueryClient();

  const { data: comments = [], isLoading } = useQuery({
    queryKey: ["comments", post?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("comments")
        .select("*")
        .eq("post_id", post.id)
        .order("created_at", { ascending: true });
      return data || [];
    },
    enabled: open && !!post?.id,
  });

  const addComment = useMutation({
    mutationFn: async (content) => {
      if (!user?.id) throw new Error("Not authenticated");
      if (!post?.id) throw new Error("Invalid post");
      const { error } = await supabase.from("comments").insert({
        post_id: post.id,
        user_id: user.id,
        author_name: user.full_name || "Tribe member",
        author_image: user.profile_image || "",
        content,
      });
      if (error) throw error;
    },
    onMutate: async (content) => {
      await queryClient.cancelQueries({ queryKey: ["comments", post.id] });
      const previous = queryClient.getQueryData(["comments", post.id]);
      const optimistic = {
        id: "temp-" + Date.now(),
        post_id: post.id,
        author_name: user.full_name || "Tribe member",
        author_image: user.profile_image || "",
        content,
        created_at: new Date().toISOString(),
      };
      queryClient.setQueryData(["comments", post.id], (old) => [
        ...(old || []),
        optimistic,
      ]);
      return { previous };
    },
    onError: (_err, _content, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["comments", post.id], context.previous);
      }
      toast.error("Couldn't post that comment. Try again.");
    },
    onSuccess: () => {
      setText("");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["comments", post.id] });
      queryClient.invalidateQueries({ queryKey: ["posts"] });
    },
  });

  const handleSubmit = () => {
    if (!text.trim()) return;
    if (!user) {
      toast.error("Please sign in to add a comment.");
      return;
    }
    if (addComment.isPending) return;
    addComment.mutate(text.trim());
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="h-[80dvh] overflow-hidden">
        <DialogHeader><DialogTitle>Comments</DialogTitle></DialogHeader>
        <div className="-mx-5 min-h-0 flex-1 !shrink overflow-y-auto px-5">
          {isLoading ? <Loading /> : comments.length === 0 ? (
            <EmptyState icon={MessageCircle} title="No comments yet" text="Say something good." />
          ) : (
            <ul className="space-y-5">
              {comments.map((c) => (
                <li key={c.id} className="flex gap-3">
                  <Avatar src={c.author_image} name={c.author_name} className="h-10 w-10" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] text-muted-foreground"><span className="font-bold text-foreground">{c.author_name}</span> · {moment(c.created_at).fromNow()}</p>
                    <p className="mt-0.5 break-words text-base leading-snug">{c.content}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Input aria-label="Add a comment" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleSubmit()} placeholder="Add a comment" className="rounded-full" />
          <Button size="icon" aria-label="Send" className="h-[52px] w-[52px] flex-shrink-0" onClick={handleSubmit} disabled={!text.trim()}><Send /></Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
