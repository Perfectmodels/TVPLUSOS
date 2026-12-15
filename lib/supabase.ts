import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Capture only the action before the SDK consumes and removes the URL fragment.
function incomingAction(){
  if(typeof window==="undefined")return "";
  const {pathname,hash,search}=window.location;
  if(pathname!=="/"&&pathname!=="/auth/callback")return "";
  const fragment=new URLSearchParams(hash.slice(1));
  const query=new URLSearchParams(search);
  if(fragment.has("error")||query.has("error")||query.has("error_code"))return "error";
  if(fragment.has("access_token")&&fragment.has("refresh_token"))return fragment.get("type")||"signin";
  return query.has("code")?"code":"";
}
export const authAction=incomingAction();
// Default email links land at Site URL. Keep the fragment in the browser.
const forward=typeof window!=="undefined"&&location.pathname==="/"&&!!authAction;
if(forward)window.location.replace("/auth/callback"+location.search+location.hash);
export const supabase = url && key && !forward ? createClient(url, key) : null;
