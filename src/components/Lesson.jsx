import { DialogHeader, DialogTitle } from "@/components/ui/dialog";

// One lesson, shown inside a sheet
export default function Lesson({ lesson, children }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>{lesson.title}</DialogTitle>
        {lesson.minutes > 0 && <p className="text-sm font-medium text-muted-foreground">{lesson.minutes} min</p>}
      </DialogHeader>
      {lesson.video
        ? <video key={lesson.id} src={lesson.video} poster={lesson.poster} controls playsInline preload="metadata" className="aspect-video w-full rounded-3xl bg-char object-contain" />
        : lesson.poster && <img src={lesson.poster} alt="" className="aspect-video w-full rounded-3xl object-cover" />}
      {lesson.text && <p className="whitespace-pre-line text-base">{lesson.text}</p>}
      {children}
    </>
  );
}
