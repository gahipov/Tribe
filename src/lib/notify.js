import { supabase } from "@/api/supabaseClient";

// Tells people's phones about something you just did. The server checks that it really
// happened and who should hear about it. A missed notification never gets in the way.
//   trained: the day · request, accepted: the other person's id · event: the event's id
export const notify = (kind, ref) => supabase.functions.invoke("notify", { body: { kind, ref } }).catch(() => {});
