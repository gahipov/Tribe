import { useState, useEffect, useRef } from "react";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Send, MessageCircle, Dumbbell } from "lucide-react";
import { Avatar, EmptyState, IconButton, Loading } from "@/components/Screen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import moment from "moment";

const MEETUP_TEMPLATES = [
  "Anyone down to train together this week?",
  "Meeting at the gym tomorrow morning. Who's in?",
  "Looking for a spotter for heavy bench day. Anyone available?",
  "Let's plan a group session this weekend!",
];

export default function TribeChat({ tribe, open, onClose }) {
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [showTemplates, setShowTemplates] = useState(false);
  const queryClient = useQueryClient();
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  const { data: messages = [], isLoading } = useQuery({
    queryKey: ["tribe-messages", tribe?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tribe_messages")
        .select("*")
        .eq("tribe_id", tribe.id)
        .order("created_at", { ascending: true })
        .limit(100);
      if (error) throw error;
      return data || [];
    },
    enabled: open && !!tribe?.id,
    refetchInterval: open ? 5000 : false,
  });

  const { data: members = [] } = useQuery({
    queryKey: ["tribe-members", tribe?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("tribe_members")
        .select("user_id, profiles(full_name, profile_image)")
        .eq("tribe_id", tribe.id);
      return data || [];
    },
    enabled: open && !!tribe?.id,
  });

  useEffect(() => {
    if (open) setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
  }, [messages.length, open]);

  const sendMutation = useMutation({
    mutationFn: async (content) => {
      const { error } = await supabase.from("tribe_messages").insert({
        tribe_id: tribe.id,
        user_id: user.id,
        author_name: user.full_name || "Tribe member",
        author_image: user.profile_image || "",
        content,
      });
      if (error) throw error;
    },
    onMutate: async (content) => {
      await queryClient.cancelQueries({ queryKey: ["tribe-messages", tribe.id] });
      const previous = queryClient.getQueryData(["tribe-messages", tribe.id]);
      const optimistic = {
        id: "temp-" + Date.now(),
        tribe_id: tribe.id,
        user_id: user.id,
        author_name: user.full_name || "Tribe member",
        author_image: user.profile_image || "",
        content,
        created_at: new Date().toISOString(),
      };
      queryClient.setQueryData(["tribe-messages", tribe.id], (old) => [...(old || []), optimistic]);
      return { previous };
    },
    onError: (_err, _content, context) => {
      if (context?.previous) queryClient.setQueryData(["tribe-messages", tribe.id], context.previous);
      toast.error("Couldn't send that. Try again.");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["tribe-messages", tribe.id] });
    },
  });

  const send = (content) => {
    const msg = content?.trim() || text.trim();
    if (!msg || sendMutation.isPending) return;
    sendMutation.mutate(msg);
    setText("");
    setShowTemplates(false);
  };

  if (!open || !tribe) return null;

  return (
    <div role="dialog" aria-label={tribe.name} className="fixed inset-0 z-[60] flex animate-in flex-col bg-background duration-300 slide-in-from-right" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      <header className="flex flex-shrink-0 items-center gap-2 border-b border-char/10 bg-card px-2 py-2">
        <IconButton label="Back" onClick={onClose}><ChevronLeft className="!h-6 !w-6" /></IconButton>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold">{tribe.name}</p>
          <p className="truncate text-[13px] text-muted-foreground">{[`${tribe.member_count || 1} ${(tribe.member_count || 1) === 1 ? "member" : "members"}`, tribe.gym_name].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex -space-x-2 pr-2">
          {members.slice(0, 4).map((m) => <Avatar key={m.user_id} src={m.profiles?.profile_image} name={m.profiles?.full_name} className="h-8 w-8 border-2 border-card text-xs" />)}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-5">
        {isLoading ? <Loading /> : messages.length === 0 ? (
          <EmptyState icon={MessageCircle} title="Quiet in here" text="Send the first message and get a session going." />
        ) : (
          <ul className="space-y-3">
            {messages.map((msg) => {
              const isMe = msg.user_id === user?.id;
              return (
                <li key={msg.id} className={cn("flex items-end gap-2", isMe && "flex-row-reverse")}>
                  {!isMe && <Avatar src={msg.author_image} name={msg.author_name} className="mb-5 h-8 w-8 text-xs" />}
                  <div className={cn("flex max-w-[78%] flex-col", isMe && "items-end")}>
                    {!isMe && <p className="mb-1 ml-1 text-[13px] font-semibold text-muted-foreground">{msg.author_name}</p>}
                    <p className={cn("break-words rounded-3xl px-4 py-2.5 text-base leading-snug", isMe ? "rounded-br-lg bg-sea text-bone" : "rounded-bl-lg bg-card")}>{msg.content}</p>
                    <p className="mx-1 mt-1 text-xs text-muted-foreground">{moment(msg.created_at).fromNow()}</p>
                  </div>
                </li>
              );
            })}
            <li ref={bottomRef} />
          </ul>
        )}
      </div>

      {showTemplates && (
        <div className="flex flex-shrink-0 flex-col gap-2 border-t border-char/10 bg-card p-3">
          <p className="px-1 text-[13px] font-medium text-muted-foreground">Tap one to send it</p>
          {MEETUP_TEMPLATES.map((t) => <button key={t} onClick={() => send(t)} className="rounded-2xl bg-secondary px-4 py-3 text-left text-[15px] font-medium active:bg-sun">{t}</button>)}
        </div>
      )}

      <div className="flex flex-shrink-0 items-center gap-2 border-t border-char/10 bg-card p-3">
        <IconButton label="Ready-made messages" aria-pressed={showTemplates} className={cn("bg-secondary", showTemplates && "bg-sun")} onClick={() => setShowTemplates((s) => !s)}><Dumbbell /></IconButton>
        <Input ref={inputRef} aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} placeholder="Message" className="h-11 rounded-full" />
        <Button size="icon" aria-label="Send" className="flex-shrink-0" onClick={() => send()} disabled={!text.trim() || sendMutation.isPending}><Send /></Button>
      </div>
    </div>
  );
}
