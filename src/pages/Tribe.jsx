import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { format } from "date-fns";
import { CalendarDays, Check, Loader2, MapPin, MessageCircle, Plus, Search, UserPlus, Users, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/api/supabaseClient";
import { newId } from "@/lib/offline";
import { useAuth } from "@/lib/AuthContext";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { Avatar, Card, Confirm, EmptyState, IconButton, Loading, Screen, ScreenHeader, Section, Segments } from "@/components/Screen";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import CreatePostDialog from "@/components/CreatePostDialog";
import Feed from "@/components/Feed";
import InviteDialog from "@/components/InviteDialog";
import TribeChat from "@/components/TribeChat";

const TABS = [{ id: "feed", label: "Feed" }, { id: "people", label: "People" }, { id: "groups", label: "Groups" }, { id: "events", label: "Events" }];
const SHARING = "Once you connect, you each see when the other trains or finishes their checklist.";
const FIRST_MESSAGE = "Hey! Let's hit the gym together.";
// No emails: a request is sent to a person by id
const REQUEST_FIELDS = "id, from_user_id, to_user_id, status, message";

function PersonRow({ person, note, children }) {
  const place = [person.distance != null && distanceLabel(person.distance), person.city, person.gym_name].filter(Boolean).join(" · ");
  return (
    <div className="flex items-center gap-3 p-4">
      <Avatar src={person.profile_image} name={person.full_name} className="h-12 w-12 text-lg" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-bold">{person.full_name || "Tribe member"}</p>
        <p className="truncate text-sm text-muted-foreground">{note || place || person.fitness_interests?.slice(0, 3).join(", ")}</p>
      </div>
      <div className="flex flex-shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R=6371, dLat=((lat2-lat1)*Math.PI)/180, dLon=((lon2-lon1)*Math.PI)/180;
  const a=Math.sin(dLat/2)**2+Math.cos((lat1*Math.PI)/180)*Math.cos((lat2*Math.PI)/180)*Math.sin(dLon/2)**2;
  return R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}
function distanceLabel(km) { if(km<1) return Math.round(km*1000)+" m away"; if(km<10) return km.toFixed(1)+" km away"; return Math.round(km)+" km away"; }
const RADIUS_OPTIONS=[5,15,50,999], RADIUS_LABELS=["5 km","15 km","50 km","Any"];

export default function Tribe() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab");
  const tab = TABS.some(t => t.id === asked) ? asked : "feed";
  const setTab = (id) => setParams({ tab: id }, { replace: true });
  const [inviting, setInviting] = useState(false);
  const [search, setSearch] = useState("");
  const [sentRequests, setSentRequests] = useState(new Set());
  const [myLocation, setMyLocation] = useState(null);
  const [locLoading, setLocLoading] = useState(false);
  const [radiusKm, setRadiusKm] = useState(999);
  const [tribeForm, setTribeForm] = useState({ name: "", description: "", gym_name: "" });
  const [tribeDialogOpen, setTribeDialogOpen] = useState(false);
  const [joinedTribes, setJoinedTribes] = useState(new Set());
  const [selectedTribe, setSelectedTribe] = useState(null);
  const [eventDialogOpen, setEventDialogOpen] = useState(false);
  const [eventForm, setEventForm] = useState({ title: "", description: "", gym_name: "", event_date: "", event_time: "" });
  const [rsvpedEvents, setRsvpedEvents] = useState(new Set());
  const [connectPending, setConnectPending] = useState(null);
  const [connectMessage, setConnectMessage] = useState(FIRST_MESSAGE);
  const [deleteEvent, setDeleteEvent] = useState(null);
  const [inviteBuddy, setInviteBuddy] = useState(null);
  const queryClient = useQueryClient();

  useEffect(() => { if (user?.lat && user?.lng) setMyLocation({ lat: user.lat, lng: user.lng }); }, [user]);

  const shareLocation = async () => {
    setLocLoading(true);
    try {
      const { Geolocation } = await import('@capacitor/geolocation');
      const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 10000 });
      const { latitude: lat, longitude: lng } = pos.coords;
      setMyLocation({ lat, lng });
      await supabase.from('profiles').update({ lat, lng }).eq('id', user.id);
      toast.success("Location on");
    } catch {
      toast.error("Couldn't get location. Please allow location access.");
    } finally {
      setLocLoading(false);
    }
  };

  const { data: profiles = [], isLoading } = useQuery({
    queryKey: ["profiles"],
    queryFn: async () => { const { data, error } = await supabase.rpc('people', {}, { get: true }); if (error) throw error; return data || []; },
  });

  const { data: existingRequests = [] } = useQuery({
    queryKey: ["buddy-requests"],
    queryFn: async () => { const { data } = await supabase.from('buddy_requests').select(REQUEST_FIELDS).eq('from_user_id', user.id); return data || []; },
    enabled: !!user,
  });

  const { data: incomingRequests = [] } = useQuery({
    queryKey: ["incoming-buddy-requests"],
    queryFn: async () => {
      const { data: reqs } = await supabase.from('buddy_requests').select(REQUEST_FIELDS).eq('to_user_id', user.id).eq('status', 'pending');
      if (!reqs?.length) return [];
      const senderIds = reqs.map(r => r.from_user_id);
      const { data: senderProfiles } = await supabase.from('profiles').select('id, full_name, profile_image, gym_name').in('id', senderIds);
      const profileMap = Object.fromEntries((senderProfiles || []).map(p => [p.id, p]));
      return reqs.map(r => ({ ...r, profiles: profileMap[r.from_user_id] || null }));
    },
    enabled: !!user,
  });

  const acceptRequestMutation = useMutation({
    mutationFn: async ({ id }) => {
      const { error } = await supabase.from('buddy_requests').update({ status: 'accepted' }).eq('id', id).eq('to_user_id', user.id);
      if (error) throw error;
    },
    onError: () => toast.error("Couldn't accept that. Try again."),
    onSuccess: (_, { from_user_id }) => {
      notify("accepted", from_user_id);
      queryClient.invalidateQueries({ queryKey: ["crew"] });
      queryClient.invalidateQueries({ queryKey: ["incoming-buddy-requests"] });
      queryClient.invalidateQueries({ queryKey: ["accepted-buddies"] });
      toast.success("They're in your tribe");
    },
  });

  const declineRequestMutation = useMutation({
    mutationFn: async (id) => {
      await supabase.from('buddy_requests').update({ status: 'declined' }).eq('id', id).eq('to_user_id', user.id);
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["incoming-buddy-requests"] }); toast.success("Request declined"); },
  });

  const { data: buddyIds = [] } = useQuery({
    queryKey: ["accepted-buddies"],
    queryFn: async () => {
      const [{ data: sent }, { data: received }] = await Promise.all([
        supabase.from('buddy_requests').select('to_user_id').eq('from_user_id', user.id).eq('status', 'accepted'),
        supabase.from('buddy_requests').select('from_user_id').eq('to_user_id', user.id).eq('status', 'accepted'),
      ]);
      return [...(sent || []).map(r => r.to_user_id), ...(received || []).map(r => r.from_user_id)];
    },
    enabled: !!user,
  });
  const acceptedBuddies = profiles.filter(p => buddyIds.includes(p.id));

  useEffect(() => { if (existingRequests.length > 0) setSentRequests(new Set(existingRequests.map(r => r.to_user_id))); }, [existingRequests]);

  const connectMutation = useMutation({
    mutationFn: async ({ profile, message }) => {
      const { error } = await supabase.from('buddy_requests').insert({
        from_user_id: user.id,
        to_user_id: profile.id,
        to_user_name: profile.full_name || "Tribe member",
        status: "pending",
        message,
      });
      if (error) throw error;
    },
    onError: () => toast.error("Couldn't send that. Try again."),
    onSuccess: (_, { profile }) => {
      setSentRequests(prev => new Set([...prev, profile.id]));
      notify("request", profile.id);
      queryClient.invalidateQueries({ queryKey: ["buddy-requests"] });
      setConnectPending(null);
      setConnectMessage(FIRST_MESSAGE);
      toast.success("Request sent");
    },
  });

  const usersWithDistance = profiles.filter(p => p.id !== user?.id)
    .map(p => ({ ...p, distance: (myLocation && p.lat && p.lng) ? haversineKm(myLocation.lat, myLocation.lng, p.lat, p.lng) : null }))
    .filter(p => { if (myLocation && p.lat && p.lng && p.distance > radiusKm) return false; if (!search) return true; const q=search.toLowerCase(); return p.full_name?.toLowerCase().includes(q)||p.city?.toLowerCase().includes(q)||p.gym_name?.toLowerCase().includes(q)||p.fitness_interests?.some(i=>i.toLowerCase().includes(q)); })
    .sort((a,b) => { if(a.distance!==null&&b.distance!==null) return a.distance-b.distance; if(a.distance!==null) return -1; if(b.distance!==null) return 1; return 0; });

  const listedAbove = new Set([...acceptedBuddies.map(b => b.id), ...incomingRequests.map(r => r.from_user_id)]);
  const others = usersWithDistance.filter(p => !listedAbove.has(p.id));

  // Tribes
  const { data: tribes = [], isLoading: tribesLoading } = useQuery({
    queryKey: ["tribes"],
    queryFn: async () => { const { data } = await supabase.from("tribes").select("*").order("member_count", { ascending: false }); return data || []; },
  });
  const { data: myMemberships = [] } = useQuery({
    queryKey: ["tribe-members-me"],
    queryFn: async () => { const { data } = await supabase.from("tribe_members").select("tribe_id").eq("user_id", user.id); return data || []; },
    enabled: !!user,
  });
  useEffect(() => { if (myMemberships.length) setJoinedTribes(new Set(myMemberships.map(m => m.tribe_id))); }, [myMemberships]);

  const createTribeMutation = useMutation({
    mutationFn: async () => {
      const { data: tribe, error } = await supabase.from("tribes").insert({ name: tribeForm.name, description: tribeForm.description, gym_name: tribeForm.gym_name, creator_id: user.id }).select().single();
      if (error) throw error;
      await supabase.from("tribe_members").insert({ tribe_id: tribe.id, user_id: user.id });
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["tribes"] }); queryClient.invalidateQueries({ queryKey: ["tribe-members-me"] }); toast.success("Group started"); setTribeForm({ name: "", description: "", gym_name: "" }); setTribeDialogOpen(false); },
    onError: () => toast.error("Couldn't start that group. Try again."),
  });

  const joinTribeMutation = useMutation({
    mutationFn: async (tribeId) => {
      const { error } = await supabase.from("tribe_members").insert({ tribe_id: tribeId, user_id: user.id });
      if (error) throw error;
      // member_count updated by DB trigger
    },
    onSuccess: (_, tribeId) => { setJoinedTribes(prev => new Set([...prev, tribeId])); queryClient.invalidateQueries({ queryKey: ["tribes"] }); toast.success("You're in"); },
    onError: () => toast.error("Couldn't join. Try again."),
  });

  const leaveTribeMutation = useMutation({
    mutationFn: async (tribeId) => {
      await supabase.from("tribe_members").delete().eq("tribe_id", tribeId).eq("user_id", user.id);
      // member_count updated by DB trigger
    },
    onSuccess: (_, tribeId) => { setJoinedTribes(prev => { const n=new Set(prev); n.delete(tribeId); return n; }); queryClient.invalidateQueries({ queryKey: ["tribes"] }); toast.success("You left the group"); },
    onError: () => toast.error("Couldn't leave. Try again."),
  });

  // Events
  const { data: events = [], isLoading: eventsLoading } = useQuery({
    queryKey: ["workout_events"],
    queryFn: async () => {
      const { data } = await supabase.from("workout_events").select("*, workout_event_rsvps(user_id, user_name, user_image)").gte("event_date", new Date().toISOString()).order("event_date", { ascending: true });
      return data || [];
    },
  });

  const { data: myRsvps = [] } = useQuery({
    queryKey: ["my_rsvps"],
    queryFn: async () => { const { data } = await supabase.from("workout_event_rsvps").select("event_id").eq("user_id", user.id); return data || []; },
    enabled: !!user,
  });
  useEffect(() => { if (myRsvps.length) setRsvpedEvents(new Set(myRsvps.map(r => r.event_id))); }, [myRsvps]);

  const createEventMutation = useMutation({
    mutationFn: async () => {
      const event_date = new Date(`${eventForm.event_date}T${eventForm.event_time || "09:00"}`).toISOString();
      const id = newId();
      const { error } = await supabase.from("workout_events").insert({ id, ...(inviteBuddy && { invited_user_id: inviteBuddy.id }), title: eventForm.title, description: eventForm.description, gym_name: eventForm.gym_name, event_date, creator_id: user.id, creator_name: user.full_name || "Tribe member", creator_image: user.profile_image || "" });
      if (error) throw error;
      return id;
    },
    onSuccess: (id) => {
      if (inviteBuddy) notify("event", id);
      queryClient.invalidateQueries({ queryKey: ["workout_events"] });
      toast.success(inviteBuddy ? `${inviteBuddy.full_name || "Your friend"} is invited. Only the two of you see it.` : "Event created");
      setEventForm({ title: "", description: "", gym_name: "", event_date: "", event_time: "" });
      setEventDialogOpen(false);
      setInviteBuddy(null);
    },
    onError: () => toast.error("Couldn't create that event. Try again."),
  });

  const rsvpMutation = useMutation({
    mutationFn: async (eventId) => {
      const { error } = await supabase.from("workout_event_rsvps").insert({ event_id: eventId, user_id: user.id, user_name: user.full_name || "Tribe member", user_image: user.profile_image || "" });
      if (error) throw error;
    },
    onSuccess: (_, eventId) => { setRsvpedEvents(prev => new Set([...prev, eventId])); queryClient.invalidateQueries({ queryKey: ["workout_events"] }); toast.success("You're in"); },
  });

  const cancelRsvpMutation = useMutation({
    mutationFn: async (eventId) => {
      await supabase.from("workout_event_rsvps").delete().eq("event_id", eventId).eq("user_id", user.id);
    },
    onSuccess: (_, eventId) => { setRsvpedEvents(prev => { const n = new Set(prev); n.delete(eventId); return n; }); queryClient.invalidateQueries({ queryKey: ["workout_events"] }); toast.success("You're out of this one"); },
  });

  const deleteEventMutation = useMutation({
    mutationFn: async (eventId) => { await supabase.from("workout_events").delete().eq("id", eventId); },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["workout_events"] }); toast.success("Event deleted"); },
  });

  const openInvite = (buddy) => {
    setInviteBuddy(buddy);
    setEventForm(f => ({ ...f, title: `Workout with ${buddy.full_name || "a friend"}`, gym_name: buddy.gym_name || "" }));
    setEventDialogOpen(true);
  };

  // "Plan a workout together", from someone's face on Today
  const planWith = params.get("plan");
  useEffect(() => {
    const buddy = planWith && profiles.find(p => p.id === planWith);
    if (!buddy) return;
    openInvite(buddy);
    setParams({ tab: "events" }, { replace: true });
  }, [planWith, profiles]);

  return (
    <Screen>
      <ScreenHeader title="Tribe">
        {tab === "feed" && <CreatePostDialog />}
        {tab === "people" && <Button size="sm" onClick={() => setInviting(true)}><UserPlus />Invite</Button>}
        {tab === "groups" && <Button size="sm" onClick={() => setTribeDialogOpen(true)}><Plus />New group</Button>}
        {tab === "events" && <Button size="sm" onClick={() => { setInviteBuddy(null); setEventDialogOpen(true); }}><Plus />New event</Button>}
      </ScreenHeader>
      <Segments items={TABS.map(t => (t.id === "people" ? { ...t, badge: incomingRequests.length } : t))} value={tab} onChange={setTab} />

      {tab === "feed" && <Feed />}

      {tab === "people" && (
        <>
          {incomingRequests.length > 0 && (
            <Section title="Wants to train with you" className="mb-8 mt-0">
              <p className="-mt-2 mb-3 text-[15px] text-muted-foreground">{SHARING}</p>
              <Card className="divide-y divide-char/10">
                {incomingRequests.map(req => (
                  <PersonRow key={req.id} person={req.profiles || {}} note={req.message}>
                    <IconButton label="Decline" className="bg-secondary" onClick={() => declineRequestMutation.mutate(req.id)}><X /></IconButton>
                    <IconButton label="Accept" className="bg-primary text-bone active:bg-primary" onClick={() => acceptRequestMutation.mutate(req)}><Check /></IconButton>
                  </PersonRow>
                ))}
              </Card>
            </Section>
          )}
          {acceptedBuddies.length > 0 && (
            <Section title="Your tribe" className="mb-8 mt-0">
              <Card className="divide-y divide-char/10">
                {acceptedBuddies.map(buddy => (
                  <PersonRow key={buddy.id} person={buddy}><Button size="sm" variant="secondary" onClick={() => openInvite(buddy)}>Plan</Button></PersonRow>
                ))}
              </Card>
            </Section>
          )}

          <Section title="Find people" className="mt-0">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Search people" placeholder="Name, city or gym" value={search} onChange={e => setSearch(e.target.value)} className="rounded-full bg-card pl-12" />
            </div>
            {myLocation ? (
              <div className="mt-3 grid grid-cols-4 gap-1 rounded-full bg-secondary p-1">
                {RADIUS_OPTIONS.map((r, i) => (
                  <button key={r} aria-pressed={radiusKm === r} onClick={() => setRadiusKm(r)} className={cn("h-9 rounded-full text-sm font-semibold transition-colors", radiusKm === r ? "bg-char text-bone" : "text-muted-foreground")}>{RADIUS_LABELS[i]}</button>
                ))}
              </div>
            ) : (
              <div className="mt-3 flex items-center gap-3 rounded-3xl bg-sea p-4 text-bone">
                <MapPin className="h-6 w-6 flex-shrink-0 text-sun" />
                <p className="flex-1 text-[15px] font-semibold leading-snug">See who trains near you</p>
                <Button size="sm" variant="sun" onClick={shareLocation} disabled={locLoading}>{locLoading ? <Loader2 className="animate-spin" /> : "Use location"}</Button>
              </div>
            )}
            <div className="mt-3">
              {isLoading ? <Loading /> : others.length === 0 ? (
                <EmptyState icon={Users} title="No one here yet" text={myLocation && radiusKm < 999 ? "Try a wider area." : search ? "Try another name or city." : "New people show up here as they join."} />
              ) : (
                <Card className="divide-y divide-char/10">
                  {others.map(p => (
                    <PersonRow key={p.id} person={p}>
                      {sentRequests.has(p.id)
                        ? <span className="px-2 text-sm font-semibold text-muted-foreground">Sent</span>
                        : <Button size="sm" variant="secondary" onClick={() => { setConnectMessage(FIRST_MESSAGE); setConnectPending(p); }}>Connect</Button>}
                    </PersonRow>
                  ))}
                </Card>
              )}
            </div>
          </Section>
        </>
      )}

      {tab === "groups" && (tribesLoading ? <Loading /> : tribes.length === 0 ? (
        <EmptyState icon={Users} title="No groups yet" text="Start one for your gym, your city or your surf spot.">
          <Button onClick={() => setTribeDialogOpen(true)}><Plus />Start a group</Button>
        </EmptyState>
      ) : (
        <div className="space-y-3">
          {tribes.map(tribe => {
            const isCreator = tribe.creator_id === user?.id;
            const isMember = isCreator || joinedTribes.has(tribe.id);
            return (
              <Card key={tribe.id} className="p-5">
                <h2 className="font-title text-[21px] leading-tight">{tribe.name}</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">{[`${tribe.member_count || 1} ${(tribe.member_count || 1) === 1 ? "member" : "members"}`, tribe.gym_name].filter(Boolean).join(" · ")}</p>
                {tribe.description && <p className="mt-2 text-[15px]">{tribe.description}</p>}
                <div className="mt-4 flex items-center gap-2">
                  {isMember
                    ? <Button size="sm" className="bg-sea text-bone" onClick={() => setSelectedTribe(tribe)}><MessageCircle />Open chat</Button>
                    : <Button size="sm" onClick={() => joinTribeMutation.mutate(tribe.id)}>Join group</Button>}
                  {isMember && !isCreator && <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => leaveTribeMutation.mutate(tribe.id)}>Leave</Button>}
                </div>
              </Card>
            );
          })}
        </div>
      ))}

      {tab === "events" && (eventsLoading ? <Loading /> : events.length === 0 ? (
        <EmptyState icon={CalendarDays} title="Nothing planned" text="A lift, a hike, a morning surf. Get people out.">
          <Button onClick={() => { setInviteBuddy(null); setEventDialogOpen(true); }}><Plus />Plan something</Button>
        </EmptyState>
      ) : (
        <div className="space-y-3">
          {events.map(event => {
            const isGoing = rsvpedEvents.has(event.id);
            const isCreator = event.creator_id === user?.id;
            const date = new Date(event.event_date);
            const rsvps = event.workout_event_rsvps || [];
            return (
              <Card key={event.id} className="p-4">
                <div className="flex gap-4">
                  <div className="flex h-16 w-14 flex-shrink-0 flex-col items-center justify-center rounded-2xl bg-sun text-char">
                    <span className="font-title text-[22px] leading-none">{format(date, "d")}</span>
                    <span className="mt-1 text-xs font-bold">{format(date, "MMM")}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-bold leading-tight">{event.title}</h2>
                    <p className="mt-0.5 text-sm text-muted-foreground">{[format(date, "EEEE, HH:mm"), event.gym_name].filter(Boolean).join(" · ")}</p>
                    {event.description && <p className="mt-2 text-[15px]">{event.description}</p>}
                  </div>
                  {isCreator && <IconButton label="Delete event" className="-mr-2 -mt-2 text-muted-foreground" onClick={() => setDeleteEvent(event)}><X /></IconButton>}
                </div>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="flex -space-x-2">{rsvps.slice(0, 4).map(r => <Avatar key={r.user_id} src={r.user_image} name={r.user_name} className="h-8 w-8 border-2 border-card text-xs" />)}</div>
                    <span className="text-sm font-medium text-muted-foreground">{rsvps.length ? `${rsvps.length} going` : event.invited_user_id ? (isCreator ? "Waiting for their answer" : `${event.creator_name} invited you`) : `By ${isCreator ? "you" : event.creator_name}`}</span>
                  </div>
                  {!isCreator && (isGoing
                    ? <Button size="sm" variant="secondary" onClick={() => cancelRsvpMutation.mutate(event.id)}><Check />Going</Button>
                    : <Button size="sm" onClick={() => rsvpMutation.mutate(event.id)}>I'm in</Button>)}
                </div>
              </Card>
            );
          })}
        </div>
      ))}

      <InviteDialog open={inviting} onOpenChange={setInviting} />
      <TribeChat tribe={selectedTribe} open={!!selectedTribe} onClose={() => setSelectedTribe(null)} />
      <Confirm open={!!deleteEvent} onClose={() => setDeleteEvent(null)} title="Delete this event?" text="Everyone who is going loses it too." onConfirm={() => { deleteEventMutation.mutate(deleteEvent.id); setDeleteEvent(null); }} />

      <Dialog open={tribeDialogOpen} onOpenChange={setTribeDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New group</DialogTitle></DialogHeader>
          <div><Label htmlFor="g-name">Name</Label><Input id="g-name" value={tribeForm.name} onChange={e => setTribeForm(f => ({ ...f, name: e.target.value }))} placeholder="Morning crew" /></div>
          <div><Label htmlFor="g-about">What is it about? (optional)</Label><Textarea id="g-about" value={tribeForm.description} onChange={e => setTribeForm(f => ({ ...f, description: e.target.value }))} /></div>
          <div><Label htmlFor="g-gym">Gym or place (optional)</Label><Input id="g-gym" value={tribeForm.gym_name} onChange={e => setTribeForm(f => ({ ...f, gym_name: e.target.value }))} /></div>
          <Button size="lg" onClick={() => createTribeMutation.mutate()} disabled={!tribeForm.name.trim() || createTribeMutation.isPending}>{createTribeMutation.isPending && <Loader2 className="animate-spin" />}Start group</Button>
        </DialogContent>
      </Dialog>

      <Dialog open={eventDialogOpen} onOpenChange={open => { setEventDialogOpen(open); if (!open) setInviteBuddy(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{inviteBuddy ? `Train with ${inviteBuddy.full_name || "a friend"}` : "New event"}</DialogTitle></DialogHeader>
          <div><Label htmlFor="e-title">What are you doing?</Label><Input id="e-title" value={eventForm.title} onChange={e => setEventForm(f => ({ ...f, title: e.target.value }))} placeholder="Back and biceps" /></div>
          <div className="grid grid-cols-[1fr_8rem] gap-3">
            <div className="min-w-0"><Label htmlFor="e-date">Date</Label><Input id="e-date" type="date" value={eventForm.event_date} onChange={e => setEventForm(f => ({ ...f, event_date: e.target.value }))} /></div>
            <div className="min-w-0"><Label htmlFor="e-time">Time</Label><Input id="e-time" type="time" value={eventForm.event_time} onChange={e => setEventForm(f => ({ ...f, event_time: e.target.value }))} /></div>
          </div>
          <div><Label htmlFor="e-place">Where? (optional)</Label><Input id="e-place" value={eventForm.gym_name} onChange={e => setEventForm(f => ({ ...f, gym_name: e.target.value }))} /></div>
          <div><Label htmlFor="e-about">Details (optional)</Label><Textarea id="e-about" value={eventForm.description} onChange={e => setEventForm(f => ({ ...f, description: e.target.value }))} /></div>
          <Button size="lg" onClick={() => createEventMutation.mutate()} disabled={!eventForm.title.trim() || !eventForm.event_date || createEventMutation.isPending}>{createEventMutation.isPending && <Loader2 className="animate-spin" />}Create event</Button>
        </DialogContent>
      </Dialog>

      <Dialog open={!!connectPending} onOpenChange={open => { if (!open) setConnectPending(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Connect with {connectPending?.full_name || "a tribe member"}</DialogTitle></DialogHeader>
          <p className="text-[15px] text-muted-foreground">{SHARING}</p>
          <Textarea aria-label="Your message" value={connectMessage} onChange={e => setConnectMessage(e.target.value)} rows={3} maxLength={200} />
          <Button size="lg" disabled={!connectMessage.trim() || connectMutation.isPending} onClick={() => connectMutation.mutate({ profile: connectPending, message: connectMessage.trim() })}>{connectMutation.isPending && <Loader2 className="animate-spin" />}Send request</Button>
        </DialogContent>
      </Dialog>
    </Screen>
  );
}
