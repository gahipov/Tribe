import { useCallback, useEffect, useState } from "react";

// The course library. While it's empty, the app doesn't show the Learn tab.
//
// { id: "start", title: "Start here", about: "One line", color: "bg-primary text-bone", free: true, lessons: [
//   { id: "lateral-raise", title: "Lateral raise", minutes: 4, video: "https://…", poster: "https://…", text: "…",
//     exercise: "Lateral Raise" } ] }
//
// Courses belong to Tribe Pro unless they are marked `free`.
// `exercise` is optional. It puts the lesson one tap away during that exercise.
export const COURSES = [];

export const canWatch = (course, isPro) => isPro || !!course.free;

export const lessonFor = (exerciseName, isPro) => {
  const name = exerciseName?.trim().toLowerCase();
  return COURSES.filter((c) => canWatch(c, isPro)).flatMap((c) => c.lessons).find((l) => l.exercise?.toLowerCase() === name);
};

const keyFor = (userId) => `tribe_lessons_${userId}`;

function load(userId) {
  try {
    return JSON.parse(localStorage.getItem(keyFor(userId))) || [];
  } catch {
    return [];
  }
}

// Finished lessons, kept on this phone
export function useLessonsDone(userId) {
  const [done, setDone] = useState(() => (userId ? load(userId) : []));
  useEffect(() => { if (userId) setDone(load(userId)); }, [userId]);

  const mark = useCallback((id, finished) => {
    const next = [...load(userId).filter((x) => x !== id), ...(finished ? [id] : [])];
    try {
      localStorage.setItem(keyFor(userId), JSON.stringify(next));
    } catch { /* storage full or unavailable: it lasts until the app closes */ }
    setDone(next);
  }, [userId]);

  return [done, mark];
}
