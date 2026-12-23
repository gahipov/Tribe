// Invite links. The page behind the link opens the app with the code, or sends people to
// the App Store first. The code waits on the phone until they are signed in.
import { Share } from "@capacitor/share";
import { supabase } from "@/api/supabaseClient";
import { isNative } from "@/lib/media";

const PAGE = "https://tribe.gurhoter.com/join/#";
const WAITING_KEY = "tribe_invite";
const CODE = /^[A-Z2-9]{8}$/;

export const cleanCode = (text = "") => text.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const isCode = (text) => CODE.test(text);

// com.tribe.fitness://join/ABCD2345
export function codeFromUrl(url = "") {
  const code = cleanCode(url.match(/^com\.tribe\.\w+:\/\/join\/(\w+)/)?.[1]);
  return isCode(code) ? code : null;
}

export const waitingCode = () => localStorage.getItem(WAITING_KEY);
export function keepCode(code) {
  localStorage.setItem(WAITING_KEY, code);
  window.dispatchEvent(new Event("tribe-invite"));
}
export const dropCode = () => localStorage.removeItem(WAITING_KEY);

export async function loadInvite() {
  const { data, error } = await supabase.rpc("my_invite_code");
  if (error || !data) throw error || new Error("No code");
  return { code: data, url: PAGE + data };
}

// Gives "shared", "copied", or null if the person closed the menu
export async function shareInvite({ url }) {
  const message = { text: "Train with me on Tribe. We'll see when the other one trains.", url };
  try {
    if (isNative) { await Share.share(message); return "shared"; }
    if (navigator.share) { await navigator.share(message); return "shared"; }
  } catch (error) {
    if (error?.name === "AbortError" || /cancel/i.test(error?.message || "")) return null;
    throw error;
  }
  await navigator.clipboard.writeText(url);
  return "copied";
}
