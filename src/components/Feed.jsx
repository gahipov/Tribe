import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { EmptyState, Loading } from "@/components/Screen";
import FeedPost from "@/components/FeedPost";
import CommentsDrawer from "@/components/CommentsDrawer";
import ShareSheet from "@/components/ShareSheet";

export default function Feed() {
  const { user } = useAuth();
  const [commentPost, setCommentPost] = useState(null);
  const [sharePost, setSharePost] = useState(null);

  // Blocked people stay hidden, because the list lives in the database
  const { data: blocked = [], refetch: refetchBlocked } = useQuery({
    queryKey: ["blocked-ids"],
    queryFn: async () => {
      const { data } = await supabase.from("blocked_users").select("blocked_user_id").eq("user_id", user.id);
      return data || [];
    },
    enabled: !!user,
  });

  const { data: rawPosts = [], isLoading } = useQuery({
    queryKey: ["posts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("posts")
        .select("*, post_likes(user_id)")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data || [];
    },
  });

  const posts = useMemo(() => {
    const hidden = new Set(blocked.map((b) => b.blocked_user_id));
    return rawPosts.filter((p) => !hidden.has(p.user_id));
  }, [rawPosts, blocked]);

  if (isLoading) return <Loading />;
  if (!posts.length) return <EmptyState icon={MessageCircle} title="Be the first to post" text="A workout, a surf, a good steak. Show the tribe." />;

  return (
    <>
      <div className="space-y-4">
        {posts.map((post) => (
          <FeedPost key={post.id} post={post} onOpenComments={() => setCommentPost(post)} onOpenShare={() => setSharePost(post)} onBlock={refetchBlocked} />
        ))}
      </div>
      <CommentsDrawer post={commentPost} open={!!commentPost} onClose={() => setCommentPost(null)} />
      <ShareSheet post={sharePost} open={!!sharePost} onClose={() => setSharePost(null)} />
    </>
  );
}
