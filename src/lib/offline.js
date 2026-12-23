// Keeps the app working without internet. Your own rows are copied to the phone each
// time they load, and everything you save goes into a queue on the phone first, then
// to the database as soon as it can be reached.
import { useMemo, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { supabase } from "@/api/supabaseClient";
import { notify } from "@/lib/notify";
import { localDate } from "@/lib/nutrition";
import { queryClientInstance } from "@/lib/query-client";

const QUEUE_KEY = "tribe_outbox";
const COPY_PREFIX = "tribe_copy_";
const WAIT_MS = 6000; // how long a save waits for the database before carrying on without it
const REQUEST_MS = 20000;
const RETRY_MS = 30000;

const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const write = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
};

// ---- Copies of loaded rows

export const loadCopy = (userId, table) => read(`${COPY_PREFIX}${userId}_${table}`, undefined);
export const saveCopy = (userId, table, rows) => write(`${COPY_PREFIX}${userId}_${table}`, rows);

export function clearCopies() {
  Object.keys(localStorage).filter((key) => key.startsWith(COPY_PREFIX)).forEach((key) => localStorage.removeItem(key));
}

// ---- The queue of changes: { key, userId, table, type, id, row, at, tried, failed }

let queue = read(QUEUE_KEY, []);
let offline = navigator.onLine === false;
let snapshot = { queue, offline };
const listeners = new Set();

function publish() {
  snapshot = { queue, offline };
  listeners.forEach((listener) => listener());
}
function setQueue(next) {
  queue = next;
  const stored = write(QUEUE_KEY, queue);
  publish();
  return stored;
}
export function setOffline(value) {
  if (offline === value) return;
  offline = value;
  publish();
}
const patch = (key, changes) => setQueue(queue.map((op) => (op.key === key ? { ...op, ...changes } : op)));
const drop = (key) => setQueue(queue.filter((op) => op.key !== key));

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useOffline = () => useSyncExternalStore(subscribe, () => snapshot);

// What the rows look like once a change has gone through
function applyChange(rows, { type, id, row, at }) {
  if (type === "delete") return rows.filter((r) => r.id !== id);
  if (type === "update") return rows.map((r) => (r.id === id ? { ...r, ...row } : r));
  if (type === "upsert") { // one row a day
    const same = rows.find((r) => r.date === row.date);
    return [{ id, created_at: at, ...same, ...row }, ...rows.filter((r) => r !== same)];
  }
  return rows.some((r) => r.id === id) ? rows : [{ created_at: at, ...row, id }, ...rows];
}

// Loaded rows with the changes still waiting on this phone laid over them
export function useWithPending(rows, userId, table, order) {
  const { queue: waiting } = useOffline();
  return useMemo(() => {
    const changes = waiting.filter((op) => op.table === table && op.userId === userId);
    if (!changes.length) return rows;
    return changes.reduce(applyChange, rows || []).sort((a, b) => String(b[order] ?? "").localeCompare(String(a[order] ?? "")));
  }, [rows, waiting, userId, table, order]);
}

export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

// ---- Sending

const ALREADY_SAVED = "23505"; // an earlier try got through, but its answer was lost
const OWN_IDS_ONLY = ["22P02", "428C9"]; // the table makes its own ids

async function request(build) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_MS);
  try {
    return await build().abortSignal(controller.signal);
  } catch (error) {
    return { error, status: 0 };
  } finally {
    clearTimeout(timer);
  }
}

async function send(op) {
  const { type, id, row, userId } = op;
  const table = () => supabase.from(op.table);
  if (type === "update") return request(() => table().update(row).eq("id", id));
  if (type === "delete") return request(() => table().delete().eq("id", id));
  if (type === "upsert") return request(() => table().upsert({ ...row, user_id: userId }, { onConflict: "user_id,date" }));

  const result = await request(() => table().insert({ ...row, id, user_id: userId }));
  if (op.tried && result.error?.code === ALREADY_SAVED) return { error: null };
  if (!OWN_IDS_ONLY.includes(result.error?.code)) return result;

  const again = await request(() => table().insert({ ...row, user_id: userId }).select("id"));
  const realId = again.data?.[0]?.id;
  // Later changes to this row were queued under the id made here
  if (!again.error && realId != null) setQueue(queue.map((q) => (q.id === id ? { ...q, id: realId } : q)));
  return again;
}

// No answer, a server problem or an expired sign-in: worth another try later
const isTemporary = ({ error, status }) => !!error && (!status || status >= 500 || [401, 408, 429].includes(status));

const waiting = new Map(); // op key -> { resolve, reject } of the save that is watching it
const settle = (key, error) => {
  const watcher = waiting.get(key);
  waiting.delete(key);
  if (error) watcher?.reject(error);
  else watcher?.resolve();
  return !!watcher;
};
const carryOnWithout = () => [...waiting.keys()].forEach((key) => settle(key));

let sending = false;

export async function sync() {
  if (sending || !queue.some((op) => !op.failed)) return;
  sending = true;
  try {
    // Signed out, the database would quietly ignore changes instead of refusing them
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const userId = session.user.id;
    for (;;) {
      const stuck = new Set(queue.filter((op) => op.failed).map((op) => op.id));
      const op = queue.find((q) => q.userId === userId && !q.failed && !stuck.has(q.id));
      if (!op) break;
      patch(op.key, { tried: true }); // the app could close before the answer comes
      const result = await send(op);
      if (isTemporary(result)) {
        if (!result.status) setOffline(true);
        return;
      }
      setOffline(false);
      if (result.error) {
        // Whoever pressed save hears about it. If they have moved on, keep it for another try.
        if (settle(op.key, result.error)) drop(op.key);
        else patch(op.key, { failed: true });
        continue;
      }
      const sent = queue.find((q) => q.key === op.key) || op;
      queryClientInstance.setQueryData([op.table], (rows) => rows && applyChange(rows, sent));
      drop(op.key);
      settle(op.key);
      queryClientInstance.invalidateQueries({ queryKey: [op.table] });
      if (op.table === "workouts" && op.type === "insert" && op.row.date === localDate()) notify("trained", op.row.date);
    }
  } finally {
    sending = false;
    carryOnWithout();
  }
}

export function retryFailed() {
  setQueue(queue.map((op) => ({ ...op, failed: false })));
  sync();
}

// Saves one change: { table, userId, type: "insert" | "update" | "delete" | "upsert", id, row }.
// Resolves once it is safe, in the database or on this phone. Rejects if the database refuses it.
export async function saveRow({ table, userId, type, id = newId(), row }) {
  const unsent = queue.find((op) => op.id === id && op.type === "insert" && (op.failed || !op.tried));
  if (type === "delete" && unsent && !sending) { // it never left the phone
    setQueue(queue.filter((op) => op.id !== id));
    return;
  }
  const key = newId();
  const op = { key, userId, table, type, id, row, at: new Date().toISOString() };
  const done = new Promise((resolve, reject) => waiting.set(key, { resolve, reject }));
  if (!setQueue([...queue, op])) toast.error("This phone is out of space. Keep the app open until you're back online.");
  sync();
  if (navigator.onLine === false) settle(key);
  const timer = setTimeout(() => settle(key), WAIT_MS);
  try {
    await done;
  } finally {
    clearTimeout(timer);
  }
}

window.addEventListener("online", () => { setOffline(false); sync(); });
window.addEventListener("offline", () => setOffline(true));
document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
setInterval(() => {
  if (!queue.length) setOffline(navigator.onLine === false);
  sync();
}, RETRY_MS);
