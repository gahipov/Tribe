// Sends iPhone notifications: someone in your tribe trained, asked, joined or invited you.
// Secrets it needs: APNS_KEY (the whole .p8 file), APNS_KEY_ID, APNS_TEAM_ID.
import { createClient } from "npm:@supabase/supabase-js@2";

const BUNDLE_ID = "com.tribe.fitness";
const KINDS = ["trained", "request", "accepted", "event"];
// App Store and TestFlight phones use the first. Phones that run the app from Xcode use the second.
const APPLE = ["https://api.push.apple.com", "https://api.sandbox.push.apple.com"];

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const answer = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const base64url = (data: ArrayBuffer | string) =>
  btoa(typeof data === "string" ? data : String.fromCharCode(...new Uint8Array(data)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// Apple wants a signed pass that is between 20 and 60 minutes old
let pass: { value: string; at: number } | null = null;
async function applePass() {
  if (pass && Date.now() - pass.at < 40 * 60_000) return pass.value;
  const pem = Deno.env.get("APNS_KEY")!.replace(/\\n/g, "\n").replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
  const key = await crypto.subtle.importKey(
    "pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"],
  );
  const head = base64url(JSON.stringify({ alg: "ES256", kid: Deno.env.get("APNS_KEY_ID") }));
  const claims = base64url(JSON.stringify({ iss: Deno.env.get("APNS_TEAM_ID"), iat: Math.floor(Date.now() / 1000) }));
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(`${head}.${claims}`));
  pass = { value: `${head}.${claims}.${base64url(signature)}`, at: Date.now() };
  return pass.value;
}

type Push = { token: string; title: string; body: string; path: string };

// Gives "sent", "gone" when the phone no longer has the app, or "failed"
async function send({ token, title, body, path }: Push) {
  for (const host of APPLE) {
    const response = await fetch(`${host}/3/device/${token}`, {
      method: "POST",
      headers: {
        authorization: `bearer ${await applePass()}`,
        "apns-topic": BUNDLE_ID,
        "apns-push-type": "alert",
        "apns-priority": "10",
        "apns-expiration": String(Math.floor(Date.now() / 1000) + 6 * 3600),
      },
      body: JSON.stringify({ aps: { alert: { title: title.replace("in your crew", "in your tribe"), body }, sound: "default" }, path }), // the database still says crew
    });
    if (response.ok) { await response.body?.cancel(); return "sent"; }
    const { reason } = await response.json().catch(() => ({}));
    if (response.status === 410) return "gone";
    if (!["BadDeviceToken", "BadEnvironmentKeyInToken"].includes(reason)) {
      console.error("Apple refused a notification:", response.status, reason);
      return "failed";
    }
  }
  return "gone"; // unknown to both
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const server = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer /i, "");
  const { data: { user } } = await server.auth.getUser(jwt);
  if (!user) return answer(401, { error: "Not signed in" });

  const { kind, ref } = await req.json().catch(() => ({}));
  if (!KINDS.includes(kind) || typeof ref !== "string" || ref.length > 40) return answer(400, { error: "Unknown notification" });
  if (!Deno.env.get("APNS_KEY")) return answer(200, { sent: 0 }); // not set up yet

  const { data: pushes, error } = await server.rpc("take_pushes", { p_from: user.id, p_kind: kind, p_ref: ref });
  if (error) {
    console.error("take_pushes:", error.message);
    return answer(400, { error: "Couldn't send that" });
  }

  const results = await Promise.all((pushes as Push[]).map(async (push) => ({
    token: push.token,
    result: await send(push).catch((e) => { console.error("Couldn't reach Apple:", e.message); return "failed"; }),
  })));
  const gone = results.filter((r) => r.result === "gone").map((r) => r.token);
  if (gone.length) await server.from("devices").delete().in("token", gone);
  return answer(200, { sent: results.filter((r) => r.result === "sent").length });
});
