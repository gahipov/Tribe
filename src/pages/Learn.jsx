import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, Play } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { COURSES, useLessonsDone } from "@/lib/courses";
import { tap } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import Lesson from "@/components/Lesson";
import { Screen, ScreenHeader, Section } from "@/components/Screen";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function Learn() {
  const { user } = useAuth();
  const [done, mark] = useLessonsDone(user?.id);
  const [open, setOpen] = useState(null); // { course, lesson }

  const isDone = (lesson) => done.includes(lesson.id);
  const all = COURSES.flatMap((course) => course.lessons.map((lesson) => ({ course, lesson })));
  const next = all.find(({ lesson }) => !isDone(lesson));
  const { course, lesson } = open || {};
  const following = lesson && course.lessons[course.lessons.indexOf(lesson) + 1];

  const finish = () => {
    tap();
    mark(lesson.id, true);
    setOpen({ course, lesson: following || null });
  };

  return (
    <Screen>
      <ScreenHeader title="Learn" />

      {next && (
        <button onClick={() => setOpen(next)} className="flex w-full items-center gap-4 rounded-[28px] bg-sun p-5 text-left text-char transition active:scale-[0.98]">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{done.length ? "Keep going" : "Start here"} · {next.course.title}</span>
            <span className="mt-1 block font-display text-[28px] uppercase leading-[1.1]">{next.lesson.title}</span>
          </span>
          <span className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-full bg-char text-bone"><Play className="h-6 w-6 fill-current" /></span>
        </button>
      )}

      <Section title="Courses">
        <div className="space-y-3">
          {COURSES.map((c) => {
            const finished = c.lessons.filter(isDone).length;
            return (
              <button key={c.id} onClick={() => setOpen({ course: c, lesson: null })} className={cn("block w-full rounded-[28px] p-5 text-left transition active:scale-[0.98]", c.color)}>
                <span className="flex items-start justify-between gap-3">
                  <span className="font-display text-[32px] uppercase leading-[1.05]">{c.title}</span>
                  <ChevronRight className="mt-1 h-6 w-6 flex-shrink-0" />
                </span>
                <span className="mt-1 block text-[15px] opacity-85">{c.about}</span>
                <span className="mt-5 block h-1.5 overflow-hidden rounded-full bg-white/20">
                  <span className="block h-full rounded-full bg-sun transition-all duration-500" style={{ width: `${(finished / c.lessons.length) * 100}%` }} />
                </span>
                <span className="mt-2 block text-sm font-semibold">{finished} of {c.lessons.length} lessons done</span>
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
                    <button onClick={() => setOpen({ course, lesson: l })} className="flex w-full items-center gap-3 py-3.5 text-left">
                      <span className={cn("flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold", isDone(l) ? "bg-leaf text-bone" : "bg-secondary")}>
                        {isDone(l) ? <Check className="h-4 w-4" strokeWidth={3} aria-label="Done" /> : i + 1}
                      </span>
                      <span className="min-w-0 flex-1 text-base font-semibold">{l.title}</span>
                      {l.minutes > 0 && <span className="flex-shrink-0 text-sm text-muted-foreground">{l.minutes} min</span>}
                    </button>
                  </li>
                ))}
              </ol>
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
    </Screen>
  );
}
