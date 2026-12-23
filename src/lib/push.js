// Notifications on iPhone. Android needs a Firebase project first.
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { supabase } from "@/api/supabaseClient";
import { queryClientInstance } from "@/lib/query-client";

const TOKEN_KEY = "tribe_push_token";
export const canPush = Capacitor.getPlatform() === "ios";

// "granted", "denied", or "prompt" when the person hasn't been asked yet
export async function pushStatus() {
  if (!canPush) return "unavailable";
  const { receive } = await PushNotifications.checkPermissions();
  return receive === "prompt-with-rationale" ? "prompt" : receive;
}

let listening = false;

// Sends this phone's address to the database, and opens the right screen from a notification
export async function startPush(openPath) {
  if (await pushStatus() !== "granted") return;
  if (!listening) {
    listening = true;
    await PushNotifications.addListener("registration", async ({ value }) => {
      localStorage.setItem(TOKEN_KEY, value);
      await supabase.rpc("save_device", { p_token: value });
    });
    await PushNotifications.addListener("pushNotificationReceived", () => refreshCrew());
    await PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => {
      refreshCrew();
      const path = notification.data?.path;
      if (typeof path === "string" && path.startsWith("/")) openPath(path);
    });
  }
  await PushNotifications.register();
}

export async function askForPush() {
  const { receive } = await PushNotifications.requestPermissions();
  return receive === "granted";
}

// Before signing out, so the next person on this phone doesn't get your notifications
export async function stopPush() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return;
  localStorage.removeItem(TOKEN_KEY);
  try { await supabase.rpc("remove_device", { p_token: token }); } catch { /* offline: signing in again moves it */ }
}

function refreshCrew() {
  for (const key of ["crew", "incoming-buddy-requests", "accepted-buddies", "workout_events"]) queryClientInstance.invalidateQueries({ queryKey: [key] });
}
