const title = document.getElementById("title");
const notes = document.getElementById("notes");
const status = document.getElementById("status");

try {
  const fragment = location.hash.slice(1);
  let { project, key, id } = Object.fromEntries(new URLSearchParams(fragment));
  if (/^[A-Za-z0-9_-]{22}$/.test(fragment)) {
    const bytes = atob(fragment.replaceAll("-", "+").replaceAll("_", "/") + "==");
    id = Array.from(bytes, (character) => character.charCodeAt(0).toString(16).padStart(2, "0"))
      .join("").replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5");
    const config = await fetch("viewer-config.json", { cache: "no-store" });
    if (!config.ok) throw new Error();
    ({ project, key } = await config.json());
  }
  if (!/^https:\/\/[a-z\d-]+\.supabase\.co$/.test(project ?? "") ||
      !/^(sb_publishable_[\w-]+|eyJ[\w-]+\.[\w-]+\.[\w-]+)$/.test(key ?? "") ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id ?? "")) throw new Error();
  const response = await fetch(project + "/rest/v1/rpc/mb_read_share", {
    method: "POST", credentials: "omit", referrerPolicy: "no-referrer",
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
    headers: { apikey: key, "Content-Type": "application/json" }, body: JSON.stringify({ p_id: id }),
  });
  if (!response.ok) throw new Error();
  const [share] = await response.json();
  if (!share) throw new Error();
  title.textContent = share.title;
  notes.textContent = share.content;
  notes.hidden = false;
  status.textContent = "Available until " + new Date(share.expires_at).toLocaleString();
} catch {
  status.textContent = "This link is unavailable. It may have expired or been revoked.";
}
