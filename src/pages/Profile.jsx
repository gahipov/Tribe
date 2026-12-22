import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Camera, ChevronRight, Loader2, Scale, Settings } from "lucide-react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { supabase } from "@/api/supabaseClient";
import { useWorkouts } from "@/hooks/useTribeData";
import { useAuth } from "@/lib/AuthContext";
import { restorePurchases, isNative } from "@/lib/revenueCat";
import { DEFAULT_PROTEIN_GOAL, localDate } from "@/lib/nutrition";
import { WEEKLY_MINIMUM, weekStreak, workoutsThisWeek } from "@/lib/workouts";
import { cn } from "@/lib/utils";
import { ProBadge, useUpgradeModal } from "@/components/PremiumGate";
import { Avatar, Card, Confirm, IconButton, Loading, Screen, ScreenHeader, Section } from "@/components/Screen";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const PRIVACY = "https://doc-hosting.flycricket.io/tribe-privacy-policy/7e096891-025c-41fc-8151-f9a99d5c962f/privacy";
const TERMS = "https://doc-hosting.flycricket.io/tribe-terms-of-use/62be134f-66f3-4e9c-9ccf-3e5070a1cf81/terms";
const SUPPORT = "https://tribesupportpage.carrd.co/";
const row = "flex min-h-14 w-full items-center justify-between gap-3 px-4 text-left text-base font-semibold active:bg-secondary";

const shortDate = (d, pattern = "d MMM") => format(new Date(`${d}T12:00:00`), pattern);

function Row({ children, detail, className, ...props }) {
  return <button className={cn(row, className)} {...props}>{children}<span className="flex items-center gap-1 text-[15px] font-medium text-muted-foreground">{detail}<ChevronRight className="h-5 w-5" /></span></button>;
}

function RowLink({ href, children }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className={row}>{children}<ChevronRight className="h-5 w-5 text-muted-foreground" /></a>;
}

export default function Profile() {
  const { user, logout, deleteAccount, updateProfile, isPremium, refreshPremiumRC } = useAuth();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ full_name: "", bio: "", city: "", gym_name: "", fitness_interests: "" });
  const [goals, setGoals] = useState({ protein_goal: DEFAULT_PROTEIN_GOAL });
  const [weightInput, setWeightInput] = useState("");
  const [weightPhoto, setWeightPhoto] = useState(null); // { file, previewUrl }
  const queryClient = useQueryClient();
  const { openUpgrade, upgradeModal } = useUpgradeModal();

  useEffect(() => {
    if (user) {
      setForm({ full_name: user.full_name||"", bio: user.bio||"", city: user.city||"", gym_name: user.gym_name||"", fitness_interests: (user.fitness_interests||[]).join(", ") });
      setGoals({ protein_goal: user.protein_goal || DEFAULT_PROTEIN_GOAL });
    }
  }, [user]);

  const { data: workouts = [] } = useWorkouts();
  const { data: posts = [] } = useQuery({ queryKey: ["my-posts"], queryFn: async () => { const { data } = await supabase.from('posts').select('*').eq('user_id', user.id).order('created_at', { ascending: false }); return data || []; }, enabled: !!user });
  const { data: myTribes = [] } = useQuery({ queryKey: ["my-tribes"], queryFn: async () => { const { data } = await supabase.from('tribe_members').select('tribe_id, tribes(name)').eq('user_id', user.id); return data || []; }, enabled: !!user });
  const { data: bodyMeasurements = [] } = useQuery({ queryKey: ["body-measurements"], queryFn: async () => { const { data } = await supabase.from('body_measurements').select('*').eq('user_id', user.id).order('date', { ascending: false }).limit(60); return data || []; }, enabled: !!user && isPremium });
  const { data: blockedUsers = [], refetch: refetchBlocked } = useQuery({
    queryKey: ["blocked-users"],
    queryFn: async () => {
      const { data: blocks } = await supabase.from('blocked_users').select('blocked_user_id').eq('user_id', user.id);
      if (!blocks?.length) return [];
      const ids = blocks.map(b => b.blocked_user_id);
      const { data: profiles } = await supabase.from('profiles').select('id, full_name, profile_image').in('id', ids);
      return blocks.map(b => ({ ...b, profile: profiles?.find(p => p.id === b.blocked_user_id) }));
    },
    enabled: !!user,
  });

  const handleUnblock = async (blockedUserId) => {
    await supabase.from('blocked_users').delete().eq('user_id', user.id).eq('blocked_user_id', blockedUserId);
    refetchBlocked();
    queryClient.invalidateQueries({ queryKey: ["blocked-ids"] });
    toast.success("Unblocked");
  };

  const logWeightMutation = useMutation({
    mutationFn: async ({ kg, photoFile }) => {
      const today = localDate();
      let photo_url = null;
      if (photoFile) {
        try {
          const ext = photoFile.name.split(".").pop();
          const path = `weight/${user.id}/${today}.${ext}`;
          const { error: upErr } = await supabase.storage.from("body-photos").upload(path, photoFile, { upsert: true });
          if (!upErr) {
            const { data } = supabase.storage.from("body-photos").getPublicUrl(path);
            photo_url = data.publicUrl;
          }
        } catch { /* photo upload failed — log weight anyway */ }
      }
      const { error } = await supabase.from('body_measurements').upsert({ user_id: user.id, date: today, weight_kg: kg, photo_url }, { onConflict: 'user_id,date' });
      if (error) throw error;
      return { date: today, weight_kg: kg, photo_url };
    },
    onMutate: async ({ kg }) => {
      await queryClient.cancelQueries({ queryKey: ["body-measurements"] });
      const prev = queryClient.getQueryData(["body-measurements"]);
      const today = localDate();
      queryClient.setQueryData(["body-measurements"], (old = []) => {
        const filtered = old.filter(m => m.date !== today);
        return [{ user_id: user.id, date: today, weight_kg: kg }, ...filtered];
      });
      setWeightInput("");
      setWeightPhoto(null);
      toast.success("Weight logged");
      return { prev };
    },
    onError: (_err, _kg, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(["body-measurements"], ctx.prev);
      toast.error("Couldn't log that. Try again.");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["body-measurements"] }),
  });

  const ADMINS = ["gahipov@gmail.com"];
  const isAdmin = ADMINS.includes(user?.email);

  const grantPro = async (email) => {
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/grant-pro`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${session?.access_token}`,
      },
      body: JSON.stringify({ targetEmail: email }),
    });
    const result = await res.json();
    if (!res.ok) toast.error("Failed: " + result.error);
    else toast.success(`Pro granted to ${email}`);
  };

  const save = async (updates, close) => {
    setSaving(true);
    const { error } = (await updateProfile(updates)) || {};
    setSaving(false);
    if (error) { toast.error("Couldn't save that. Try again."); return; }
    toast.success("Saved");
    close();
  };

  const handleSave = () => save({
    full_name: form.full_name, bio: form.bio, city: form.city, gym_name: form.gym_name,
    fitness_interests: form.fitness_interests.split(",").map(s => s.trim()).filter(Boolean),
  }, () => setEditOpen(false));

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
      toast.success("Account deleted");
    } catch {
      toast.error("Couldn't delete your account. Try again or contact support.");
      setDeleting(false);
    }
  };

  const handleRestore = async () => {
    if (!isNative()) {
      toast.info("Open the app on your phone to restore purchases.");
      return false;
    }
    // restorePurchases contacts Apple/Google and returns RC entitlement result only
    const isNowPremium = await restorePurchases();
    // refreshPremiumRC uses RC result only — no DB fallback that could give false pro
    await refreshPremiumRC();
    if (isNowPremium) toast.success("Purchases restored");
    else toast.info("No active subscription found.");
    return isNowPremium;
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const ext = file.name.split('.').pop();
    const path = user.id + '/avatar.' + ext;
    const { error } = await supabase.storage.from('media').upload(path, file, { upsert: true });
    if (error) { toast.error("Couldn't upload that photo. Try again."); return; }
    const { data: { publicUrl } } = supabase.storage.from('media').getPublicUrl(path);
    await updateProfile({ profile_image: publicUrl });
    toast.success("Photo updated");
  };

  if (!user) return <Loading />;

  const name = user.full_name || "Tribe member";
  const place = [user.city, user.gym_name].filter(Boolean).join(" · ");
  const streak = weekStreak(workouts);
  const thisWeek = workoutsThisWeek(workouts);
  const measured = bodyMeasurements.filter(m => m.weight_kg > 0);
  const weightData = [...measured].reverse().map(m => ({ date: shortDate(m.date), weight: Number(m.weight_kg) }));
  const latest = measured[0]?.weight_kg;
  const change = measured.length > 1 ? Math.round((latest - measured[measured.length - 1].weight_kg) * 10) / 10 : null;
  const photos = bodyMeasurements.filter(m => m.photo_url);
  const mediaPosts = posts.filter(p => p.media_url);
  const go = (open) => () => { setSettingsOpen(false); open(true); };

  return (
    <Screen>
      <ScreenHeader title="Me"><IconButton label="Settings" className="bg-secondary" onClick={() => setSettingsOpen(true)}><Settings /></IconButton></ScreenHeader>

      <div className="flex items-center gap-4">
        <label className="relative flex-shrink-0 cursor-pointer">
          <Avatar src={user.profile_image} name={name} className="h-20 w-20 text-3xl" />
          <span className="absolute -bottom-0.5 -right-0.5 flex h-8 w-8 items-center justify-center rounded-full border-[3px] border-background bg-char text-bone"><Camera className="h-3.5 w-3.5" /></span>
          <input type="file" accept="image/*" aria-label="Change your photo" className="sr-only" onChange={handleImageUpload} />
        </label>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-xl font-bold leading-tight"><span className="truncate">{name}</span>{isPremium && <ProBadge />}</h2>
          {place && <p className="truncate text-[15px] text-muted-foreground">{place}</p>}
          <button onClick={() => setEditOpen(true)} className="-my-1 py-2 text-sm font-semibold text-primary">Edit profile</button>
        </div>
      </div>
      {user.bio && <p className="mt-4 text-[15px]">{user.bio}</p>}
      {user.fitness_interests?.length > 0 && (
        <p className="mt-1 text-[15px] text-muted-foreground">Into {user.fitness_interests.join(", ")}</p>
      )}

      <div className="mt-6 rounded-[28px] bg-char p-5 text-bone">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="font-display text-[64px] leading-[0.95] tabular-nums text-sun">{streak}</p>
            <p className="mt-2 text-lg font-bold">{streak === 1 ? "week" : "weeks"} in a row</p>
          </div>
          <div className="text-right">
            <div className="flex justify-end gap-1.5" aria-hidden="true">
              {Array.from({ length: Math.max(WEEKLY_MINIMUM, thisWeek) }, (_, i) => <span key={i} className={cn("h-5 w-5 rounded-full", i < thisWeek ? "bg-sun" : "bg-white/15")} />)}
            </div>
            <p className="mt-2 text-[15px] text-bone/75">{thisWeek >= WEEKLY_MINIMUM ? `${thisWeek} days this week` : `${thisWeek} of ${WEEKLY_MINIMUM} days this week`}</p>
          </div>
        </div>
      </div>

      <Section title="Body">
        {!isPremium ? (
          <button onClick={openUpgrade} className="flex w-full items-center gap-4 rounded-3xl bg-card p-4 text-left transition active:scale-[0.98]">
            <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-sun text-char"><Scale className="h-6 w-6" /></span>
            <span className="flex-1">
              <span className="block text-base font-bold leading-tight">Body weight and progress photos</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">See your body change week by week</span>
            </span>
            <ProBadge />
          </button>
        ) : (
          <Card className="p-5">
            {latest ? (
              <div className="flex items-end justify-between">
                <p className="font-display text-[44px] leading-none tabular-nums">{latest} <span className="font-body text-lg font-semibold text-muted-foreground">kg</span></p>
                {change !== null && <p className="text-sm font-semibold text-muted-foreground">{change > 0 ? "+" : ""}{change} kg since {shortDate(measured[measured.length - 1].date)}</p>}
              </div>
            ) : <p className="text-[15px] text-muted-foreground">Log your weight in the morning, before you eat.</p>}
            {weightData.length > 1 && (
              <div className="-mx-1 mt-4">
                <ResponsiveContainer width="100%" height={150}>
                  <LineChart data={weightData} margin={{ top: 8, right: 10, left: 10, bottom: 0 }}>
                    <XAxis dataKey="date" tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={40} />
                    <YAxis hide domain={["dataMin - 1", "dataMax + 1"]} />
                    <Tooltip contentStyle={{ background: "#16120f", border: 0, borderRadius: 14, fontSize: 13, color: "#f4efe6" }} itemStyle={{ color: "#f4efe6" }} formatter={(v) => [`${v} kg`, "Weight"]} />
                    <Line type="monotone" dataKey="weight" stroke="#1f4e5f" strokeWidth={3} dot={{ r: 4, fill: "#1f4e5f", strokeWidth: 0 }} activeDot={{ r: 6 }} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
            {photos.length > 0 && (
              <div className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5">
                {photos.map(m => (
                  <figure key={m.date} className="w-24 flex-shrink-0">
                    <a href={m.photo_url} target="_blank" rel="noopener noreferrer"><img src={m.photo_url} alt={`Progress photo, ${shortDate(m.date)}`} loading="lazy" className="aspect-[3/4] w-full rounded-2xl object-cover" /></a>
                    <figcaption className="mt-1 text-[13px] font-medium text-muted-foreground">{shortDate(m.date)}</figcaption>
                  </figure>
                ))}
              </div>
            )}
            <div className="mt-5 flex gap-2">
              <Input aria-label="Today's weight in kilograms" value={weightInput} onChange={e => setWeightInput(e.target.value)} placeholder="Today's kg" type="number" inputMode="decimal" className="min-w-0 flex-1" />
              <label className={cn("relative flex h-[52px] w-[52px] flex-shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl", weightPhoto ? "" : "bg-secondary")}>
                {weightPhoto ? <img src={weightPhoto.previewUrl} alt="Your new progress photo" className="h-full w-full object-cover" /> : <Camera className="h-5 w-5" />}
                <input type="file" accept="image/*" aria-label="Add a progress photo" className="sr-only" onChange={e => {
                  const f = e.target.files?.[0];
                  if (f) setWeightPhoto({ file: f, previewUrl: URL.createObjectURL(f) });
                  e.target.value = "";
                }} />
              </label>
              <Button className="h-[52px]" onClick={() => logWeightMutation.mutate({ kg: parseFloat(weightInput), photoFile: weightPhoto?.file })} disabled={!(parseFloat(weightInput) > 0) || logWeightMutation.isPending}>Log</Button>
            </div>
            {weightPhoto && <button onClick={() => setWeightPhoto(null)} className="mt-1 h-10 text-sm font-semibold text-primary">Remove photo</button>}
          </Card>
        )}
      </Section>

      {myTribes.length > 0 && (
        <Section title="Your groups">
          <Card className="divide-y divide-char/10">{myTribes.map(m => <p key={m.tribe_id} className="px-4 py-3.5 text-base font-semibold">{m.tribes?.name}</p>)}</Card>
        </Section>
      )}

      {mediaPosts.length > 0 && (
        <Section title="Your posts">
          <div className="grid grid-cols-3 gap-1.5 overflow-hidden rounded-3xl">
            {mediaPosts.map(p => (
              <div key={p.id} className="aspect-square bg-secondary">
                {p.media_type === "video" ? <video src={p.media_url} className="h-full w-full object-cover" preload="metadata" /> : <img src={p.media_url} alt="" loading="lazy" className="h-full w-full object-cover" />}
              </div>
            ))}
          </div>
        </Section>
      )}

      {upgradeModal}

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Settings</DialogTitle></DialogHeader>
          <Card className="flex-shrink-0 divide-y divide-char/10 bg-background">
            <Row onClick={go(setEditOpen)}>Edit profile</Row>
            <Row onClick={go(setGoalsOpen)} detail={`${user.protein_goal || DEFAULT_PROTEIN_GOAL} g`}>Protein target</Row>
          </Card>
          <Card className="flex-shrink-0 divide-y divide-char/10 bg-background">
            {isPremium ? <Row onClick={go(setManageOpen)}>Manage subscription</Row> : <Row onClick={() => { setSettingsOpen(false); openUpgrade(); }}>Tribe Pro</Row>}
            <Row onClick={handleRestore}>Restore purchases</Row>
          </Card>
          {blockedUsers.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold">Blocked people</h3>
              <Card className="divide-y divide-char/10 bg-background">
                {blockedUsers.map(b => (
                  <div key={b.blocked_user_id} className="flex items-center gap-3 px-4 py-2.5">
                    <Avatar src={b.profile?.profile_image} name={b.profile?.full_name} className="h-9 w-9 text-sm" />
                    <span className="flex-1 truncate text-base font-semibold">{b.profile?.full_name || "Tribe member"}</span>
                    <Button size="sm" variant="secondary" onClick={() => handleUnblock(b.blocked_user_id)}>Unblock</Button>
                  </div>
                ))}
              </Card>
            </div>
          )}
          <Card className="flex-shrink-0 divide-y divide-char/10 bg-background">
            <RowLink href={SUPPORT}>Contact support</RowLink>
            <RowLink href={PRIVACY}>Privacy policy</RowLink>
            <RowLink href={TERMS}>Terms of use</RowLink>
          </Card>
          {isAdmin && (
            <form className="flex items-end gap-2" onSubmit={e => { e.preventDefault(); if (adminEmail.trim()) grantPro(adminEmail.trim()); }}>
              <div className="min-w-0 flex-1"><Label htmlFor="admin-email">Admin: give someone Pro</Label><Input id="admin-email" type="email" value={adminEmail} onChange={e => setAdminEmail(e.target.value)} placeholder="Their email" /></div>
              <Button type="submit" className="h-[52px]">Give Pro</Button>
            </form>
          )}
          <Button variant="secondary" onClick={logout}>Log out</Button>
          <button onClick={go(setDeleteOpen)} className="-my-2 h-11 text-sm font-semibold text-primary">Delete account</button>
        </DialogContent>
      </Dialog>

      <Dialog open={manageOpen && isPremium} onOpenChange={setManageOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Tribe Pro is on</DialogTitle></DialogHeader>
          <p className="text-[15px] text-muted-foreground">Change or cancel it in your phone's subscription settings. If you cancel, you keep Pro until the end of the period you paid for.</p>
          <Button size="lg" variant="secondary" onClick={async () => {
            setManageOpen(false);
            const { Browser } = await import("@capacitor/browser");
            const { Capacitor } = await import("@capacitor/core");
            await Browser.open({ url: Capacitor.getPlatform() === "android" ? "https://play.google.com/store/account/subscriptions" : "https://apps.apple.com/account/subscriptions" });
          }}>Open subscription settings</Button>
        </DialogContent>
      </Dialog>

      <Dialog open={goalsOpen} onOpenChange={setGoalsOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Protein target</DialogTitle></DialogHeader>
          <div><Label htmlFor="protein-goal">Grams a day</Label><Input id="protein-goal" type="number" inputMode="numeric" value={goals.protein_goal || ""} onChange={e => setGoals({ protein_goal: parseInt(e.target.value) || 0 })} /></div>
          <Button size="lg" onClick={() => save(goals, () => setGoalsOpen(false))} disabled={saving || !goals.protein_goal}>{saving && <Loader2 className="animate-spin" />}Save</Button>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit profile</DialogTitle></DialogHeader>
          <div><Label htmlFor="p-name">Name</Label><Input id="p-name" value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} /></div>
          <div><Label htmlFor="p-bio">About you</Label><Textarea id="p-bio" value={form.bio} onChange={e => setForm({ ...form, bio: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="p-city">City</Label><Input id="p-city" value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} /></div>
            <div><Label htmlFor="p-gym">Gym</Label><Input id="p-gym" value={form.gym_name} onChange={e => setForm({ ...form, gym_name: e.target.value })} /></div>
          </div>
          <div><Label htmlFor="p-into">What you're into, separated by commas</Label><Input id="p-into" value={form.fitness_interests} onChange={e => setForm({ ...form, fitness_interests: e.target.value })} placeholder="Lifting, surfing, hiking" /></div>
          <Button size="lg" onClick={handleSave} disabled={saving}>{saving && <Loader2 className="animate-spin" />}Save</Button>
        </DialogContent>
      </Dialog>

      <Confirm
        open={deleteOpen}
        onClose={() => { if (!deleting) setDeleteOpen(false); }}
        title="Delete your account?"
        text="This deletes your account, workouts, meals, posts, groups and progress photos for good. You can't undo it."
        action={deleting ? "Deleting" : "Delete"}
        onConfirm={(e) => { e.preventDefault(); if (!deleting) handleDeleteAccount(); }}
      />
    </Screen>
  );
}
