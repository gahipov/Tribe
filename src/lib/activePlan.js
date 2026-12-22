// The plan someone is following, and which day comes next. Kept on this phone.
const keyFor = (userId) => `tribe_active_plan_${userId}`;

export function loadActivePlan(userId) {
  try {
    const active = JSON.parse(localStorage.getItem(keyFor(userId)));
    return active?.plan?.days?.length ? active : null;
  } catch {
    return null;
  }
}

export function saveActivePlan(userId, plan, next = 0) {
  if (!plan?.days?.length) return;
  const { id, name, description, days } = plan;
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify({ plan: { id, name, description, days }, next: next % days.length }));
  } catch { /* the plan can still be started from the list */ }
}

export function clearActivePlan(userId) {
  try {
    localStorage.removeItem(keyFor(userId));
  } catch { /* nothing to clear */ }
}

export const dayIndex = (plan, day) =>
  plan?.days?.findIndex((d) => d.day === day.day && d.focus === day.focus) ?? -1;
