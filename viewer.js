const title = document.getElementById("title");
const notes = document.getElementById("notes");
const status = document.getElementById("status");

const headings = new Set(["Summary", "Decisions", "Action items", "Transcript", "সারাংশ", "সিদ্ধান্ত", "করণীয়", "ট্রান্সক্রিপ্ট"]);
function renderNotes(content, meetingTitle) {
  const sections = [];
  let section = { heading: "", lines: [] };
  sections.push(section);
  const lines = content.replace(/\r\n/g, "\n").trim().split("\n");
  if (lines[0] === meetingTitle) lines.shift();
  lines.forEach((line, index) => {
    if (headings.has(line) && index > 0 && !lines[index - 1].trim()) {
      section = { heading: line, lines: [] };
      sections.push(section);
    } else {
      section.lines.push(line);
    }
  });

  for (const { heading, lines } of sections) {
    const text = lines.join("\n").trim();
    if (!heading && !text) continue;
    const block = document.createElement(heading ? "section" : "div");
    block.className = heading ? "note-section" : "note-meta";
    if (heading) {
      const label = document.createElement("h2");
      label.textContent = heading;
      block.append(label);
    }
    const body = document.createElement("p");
    body.className = "note-body";
    body.textContent = text;
    block.append(body);
    notes.append(block);
  }
}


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
  document.title = share.title + " · MeetingBrief";
  const expires = document.getElementById("expires");
  expires.dateTime = share.expires_at;
  expires.textContent = "Available until " + new Date(share.expires_at).toLocaleString(undefined, {
    dateStyle: "medium", timeStyle: "short",
  });
  expires.hidden = false;
  renderNotes(share.content ?? "", share.title);
  notes.hidden = !notes.childElementCount;
  status.textContent = notes.hidden ? "No notes were shared." : "";
} catch {
  status.textContent = "This link is unavailable. It may have expired or been revoked.";
}
