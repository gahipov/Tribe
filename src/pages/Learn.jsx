import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, Lock, Play } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { COURSES, canWatch, useLessonsDone } from "@/lib/courses";
import { tap } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { Bar } from "@/components/Motion";
import Lesson from "@/components/Lesson";
import { ProBadge, useUpgradeModal } from "@/components/PremiumGate";
import { Screen, ScreenHeader, Section } from "@/components/Screen";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function Learn() {
  const { user, isPremium } = useAuth();
  const { openUpgrade, upgradeModal } = useUpgradeModal();
  const [done, mark] = useLessonsDone(user?.id);
  const [open, setOpen] = useState(null); // { course, lesson }

  const isDone = (lesson) => done.includes(lesson.id);
  const locked = (c) => !canWatch(c, isPremium);
  const all = COURSES.filter((c) => !locked(c)).flatMap((course) => course.lessons.map((lesson) => ({ course, lesson })));
  const next = all.find(({ lesson }) => !isDone(lesson));
  const { course, lesson } = open || {};
  const following = lesson && course.lessons[course.lessons.indexOf(lesson) + 1];

  const openLesson = (l) => {
    if (!locked(course)) { setOpen({ course, lesson: l }); return; }
    setOpen(null);
    openUpgrade();
  };

  const finish = () => {
    tap();
    mark(lesson.id, true);
    setOpen({ course, lesson: following || null });
  };

  return (
    <Screen>
      <ScreenHeader title="Learn" />

      {next && (
        <button onClick={() => setOpen(next)} className="flex w-full items-center gap-4 rounded-[24px] bg-card p-5 text-left shadow-card transition active:scale-[0.98]">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-muted-foreground">{done.length ? "Keep going" : "Start here"} · {next.course.title}</span>
            <span className="mt-1 block font-title text-[23px] leading-[1.15]">{next.lesson.title}</span>
          </span>
          <span className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-full bg-primary text-bone"><Play className="h-6 w-6 fill-current" /></span>
        </button>
      )}

      <Section title="Courses">
        <div className="space-y-3">
          {COURSES.map((c) => {
            const finished = c.lessons.filter(isDone).length;
            return (
              <button key={c.id} onClick={() => setOpen({ course: c, lesson: null })} className={cn("course-cover block w-full rounded-[24px] p-5 text-left transition active:scale-[0.98]", c.color)}>
                <span className="flex items-start justify-between gap-3">
                  <span className="font-display text-[38px] uppercase leading-none">{c.title}</span>
                  {locked(c) ? <ProBadge className="mt-1" /> : <ChevronRight className="mt-1 h-6 w-6 flex-shrink-0" />}
                </span>
                <span className="mt-2 block text-[15px] opacity-85">{c.about}</span>
                {!locked(c) && <span className="mt-6 block"><Bar share={finished / c.lessons.length} className="bg-sun" trackClassName="bg-white/20" /></span>}
                <span className={cn("block text-sm font-semibold", locked(c) ? "mt-6" : "mt-2")}>{locked(c) ? `${c.lessons.length} lessons` : `${finished} of ${c.lessons.length} lessons done`}</span>
              </button>
            );
          })}
        </div>
      </Section>

      <Dialog open={!!open} onOpenChange={(o) => { if (!o) setOpen(null); }}>
        <DialogContent>
          {course && !lesson && (
            <>
              <DialogHeader>
                <DialogTitle>{course.title}</DialogTitle>
                <p className="text-[15px] text-muted-foreground">{course.about}</p>
              </DialogHeader>
              <ol className="divide-y divide-char/10 rounded-3xl bg-background px-4">
                {course.lessons.map((l, i) => (
                  <li key={l.id}>
                    <button onClick={() => openLesson(l)} className="flex w-full items-center gap-3 py-3.5 text-left">
                      <span className={cn("flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold", isDone(l) ? "bg-leaf text-bone" : "bg-secondary")}>
                        {isDone(l) ? <Check className="h-4 w-4" strokeWidth={3} aria-label="Done" /> : i + 1}
                      </span>
                      <span className="min-w-0 flex-1 text-base font-semibold">{l.title}</span>
                      {l.minutes > 0 && <span className="flex-shrink-0 text-sm text-muted-foreground">{l.minutes} min</span>}
                      {locked(course) && <Lock className="h-4 w-4 flex-shrink-0 text-muted-foreground" aria-label="Pro" />}
                    </button>
                  </li>
                ))}
              </ol>
              {locked(course) && <Button size="lg" onClick={() => openLesson()}>Get Tribe Pro</Button>}
            </>
          )}
          {lesson && (
            <Lesson lesson={lesson}>
              {isDone(lesson)
                ? <Button variant="secondary" size="lg" onClick={() => mark(lesson.id, false)}><Check />Done</Button>
                : <Button size="lg" onClick={finish}>{following ? "Done, next lesson" : "Done"}</Button>}
              <button onClick={() => setOpen({ course, lesson: null })} className="-my-2 flex h-11 items-center gap-1 self-center text-sm font-semibold text-muted-foreground"><ChevronLeft className="h-4 w-4" />All {course.title.toLowerCase()} lessons</button>
            </Lesson>
          )}
        </DialogContent>
      </Dialog>
      {upgradeModal}
    </Screen>
  );
}
