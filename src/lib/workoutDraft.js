// Keeps an in-progress workout on the device, so it survives the app being closed.
const keyFor = (userId) => `tribe_workout_draft_${userId}`;
const IDLE_LIMIT_MS = 60 * 60 * 1000;

export function loadWorkoutDraft(userId) {
  try {
    const draft = JSON.parse(localStorage.getItem(keyFor(userId)));
    return draft?.day?.exercises?.length ? draft : null;
  } catch {
    return null;
  }
}

export function saveWorkoutDraft(userId, draft) {
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify({ ...draft, savedAt: Date.now() }));
  } catch { /* storage full or unavailable: the workout still runs in memory */ }
}

export function clearWorkoutDraft(userId) {
  try {
    localStorage.removeItem(keyFor(userId));
  } catch { /* nothing to clear */ }
}

// Start time to resume with. After a long break, the time away is not counted.
export function resumeStartTime(draft, now = Date.now()) {
  if (!draft) return now;
  const idle = now - draft.savedAt;
  return idle > IDLE_LIMIT_MS ? draft.startTime + idle : draft.startTime;
}
