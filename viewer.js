const title = document.getElementById("title");
const notes = document.getElementById("notes");
const status = document.getElementById("status");

const headings = new Set(["Summary", "Decisions", "Action items", "Transcript", "সারাংশ", "সিদ্ধান্ত", "করণীয়", "ট্রান্সক্রিপ্ট"]);
const actionHeadings = new Set(["Action items", "করণীয়"]);
const stateLabels = new Set(["Open", "In progress", "Completed", "বাকি", "চলছে", "সম্পন্ন"]);
function displayViewerDate(date, language, time = false) {
  const formatter = new Intl.DateTimeFormat(language, { day: "2-digit", month: "short", year: "numeric" });
  const parts = formatter.formatToParts(date);
  const read = (kind) => parts.find(({ type }) => type === kind).value;
  const label = [read("day"), read("month"), read("year")].join(" ");
  return time ? label + " · " + new Intl.DateTimeFormat(language, { hour: "numeric", minute: "2-digit", hourCycle: "h12" })
    .formatToParts(date).map(({ type, value }) => type === "dayPeriod" ? value.toUpperCase() : value.replace(/\s/gu, " ")).join("") : label;
}

function viewerDeadline(value, language) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value + "T00:00:00Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return value;
  return displayViewerDate(new Date(value + "T12:00:00"), language);
}

function actionDetails(text) {
  const fields = text.split(" | ");
  const readField = (index) => /^(Owner|দায়িত্বে|Deadline|Date range|সময়সীমা):\s*(.*)$/u.exec(fields[index] ?? "");
  if (stateLabels.has(fields.at(-1)) && readField(fields.length - 2)) fields.pop();
  let owner = "", deadline = "";
  while (fields.length > 1) {
    const field = readField(fields.length - 1);
    if (!field) break;
    const [, label, value] = field;
    const visible = ["Not specified", "উল্লেখ নেই"].includes(value) ? "" : value;
    if (label === "Owner" || label === "দায়িত্বে") owner = visible;
    else deadline = viewerDeadline(visible, label === "সময়সীমা" ? "bn-BD" : "en-GB");
    fields.pop();
  }
  return [fields.join(" | "), owner, deadline];
}

function renderActions(text, heading) {
  const entries = text.split(/(?:^|\n)• /).filter((value) => value.trim()).map((value) => actionDetails(value.trim()));
  const labels = heading === "করণীয়" ? ["করণীয়", "দায়িত্বে", "সময়সীমা"] : ["Action", "Owner", "Deadline"];
  const table = document.createElement("table");
  table.className = "shared-actions";
  table.setAttribute("role", "table");
  table.setAttribute("aria-label", heading);
  const headings = table.createTHead().insertRow();
  for (const label of labels) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = label;
    headings.append(th);
  }
  const rows = table.createTBody();
  for (const entry of entries) {
    const row = rows.insertRow();
    for (const [index, value] of entry.entries()) {
      const cell = row.insertCell();
      cell.classList.toggle("action-field-empty", !value);
      if (index && value) {
        const label = document.createElement("span");
        label.className = "action-mobile-label";
        label.textContent = labels[index];
        label.setAttribute("aria-hidden", "true");
        cell.append(label);
      }
      cell.append(value);
    }
  }
  return table;
}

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
    if (actionHeadings.has(heading) && text.startsWith("• ")) {
      block.append(renderActions(text, heading));
    } else {
      const body = document.createElement("p");
      body.className = "note-body";
      body.textContent = text;
      block.append(body);
    }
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
  expires.textContent = "Available until " + displayViewerDate(new Date(share.expires_at), "en-GB", true);
  expires.hidden = false;
  renderNotes(share.content ?? "", share.title);
  notes.hidden = !notes.childElementCount;
  status.textContent = notes.hidden ? "No notes were shared." : "";
} catch {
  status.textContent = "This link is unavailable. It may have expired or been revoked.";
}
