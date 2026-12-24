let googleTasksBridge = "";

function configureTaskBridge(value) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && url.hostname.endsWith(".onrender.com")
        && !url.username && !url.password && !url.port && url.pathname === "/" && !url.search && !url.hash) {
      googleTasksBridge = url.origin;
    }
  } catch { /* The browser-based flow is available without a Render origin. */ }
}

function openTaskBridge(item) {
  const share = location.hash.slice(1);
  const target = new URL("/google-tasks/bridge", googleTasksBridge);
  target.searchParams.set("return", "/s/" + share);
  target.hash = new URLSearchParams({ title: item.text.trim().slice(0, 1024), day: item.day ?? "" });
  location.assign(target.href);
  // Navigation completes the action on Render, where the recipient confirms the save.
  throw new Error("Opening Google Tasks confirmation…");
}

import { addSharedGoogleTask, configureGoogleTasks, googleTasksEnabled } from "./google-tasks.js";
import { classifyFollowUp, followUpControls } from "./follow-ups.js";
const title = document.getElementById("title");
const notes = document.getElementById("notes");
const status = document.getElementById("status");

const sectionTypes = new Map([
  ["Summary", "summary"], ["সারাংশ", "summary"],
  ["Brief summary", "brief"], ["বিষয়ভিত্তিক সারাংশ", "brief"],
  ["Decisions", "decisions"], ["সিদ্ধান্ত", "decisions"],
  ["Action items", "actions"], ["করণীয়", "actions"],
  ["Transcript", "transcript"], ["ট্রান্সক্রিপ্ট", "transcript"],
]);
const sectionOrder = ["summary", "brief", "actions", "decisions", "transcript"];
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

const bnFollowUp = {
  "Task": "করণীয়", "Calendar event": "ক্যালেন্ডার ইভেন্ট", "Add to Google Calendar": "Google Calendar-এ যোগ করুন",
  "Join meeting": "মিটিংয়ে যোগ দিন", "Copy for Google Tasks": "Google Tasks-এর জন্য কপি করুন", "Open Google Tasks": "Google Tasks খুলুন",
  "Opening Google Tasks confirmation…": "Google Tasks নিশ্চিতকরণ খুলছে…",
  "Add to Google Tasks": "Google Tasks-এ যোগ করুন", "Copy task": "করণীয় কপি করুন",
  "Added to Google Tasks.": "Google Tasks-এ যোগ হয়েছে।", "Adding to Google Tasks…": "Google Tasks-এ যোগ হচ্ছে…",
  "Google Tasks permission was not granted.": "Google Tasks-এর অনুমতি দেওয়া হয়নি।",
  "Google sign-in is loading. Try again in a moment.": "Google সাইন-ইন লোড হচ্ছে। একটু পর আবার চেষ্টা করুন।",
  "Google sign-in was closed or blocked. Open this page in Chrome or Safari and try again.": "Google সাইন-ইন বন্ধ হয়েছে। Chrome বা Safari-তে লিংক খুলে আবার চেষ্টা করুন।",
  "Google Tasks could not confirm the save.": "Google Tasks সেভ নিশ্চিত করতে পারেনি।",
  "Finish the other Google Tasks request first.": "আগের Google Tasks অনুরোধটি আগে শেষ করুন।",
  "Deadline": "সময়সীমা", "Task copied. Paste it in Google Tasks.": "করণীয় কপি হয়েছে। Google Tasks-এ পেস্ট করুন।",
  "Clipboard unavailable. Select and copy the task text.": "ক্লিপবোর্ড পাওয়া যায়নি। করণীয়টি সিলেক্ট করে কপি করুন।",
};
const followUpLabels = (bangla) => (text) => bangla ? bnFollowUp[text] ?? text : text;

function renderActions(entries, heading, labels) {
  const list = document.createElement("ul");
  list.className = "shared-action-list";
  for (const [action, owner, deadline] of entries) {
    const row = document.createElement("li");
    const detail = document.createElement("div");
    const title = document.createElement("p");
    title.className = "shared-action-title";
    title.textContent = action;
    detail.append(title);
    const meta = document.createElement("dl");
    meta.className = "shared-action-meta";
    for (const [label, value] of [[labels[1], owner], [labels[2], deadline]]) {
      const field = document.createElement("div");
      const name = document.createElement("dt");
      name.textContent = label;
      const description = document.createElement("dd");
      description.textContent = value || "—";
      field.append(name, description);
      meta.append(field);
    }
    row.append(detail, meta, followUpControls(classifyFollowUp(action, deadline), followUpLabels(heading === "করণীয়"), googleTasksBridge ? openTaskBridge : googleTasksEnabled() ? addSharedGoogleTask : undefined));
    list.append(row);
  }
  const group = document.createElement("div");
  group.className = "shared-action-group";
  const header = document.createElement("div");
  header.className = "shared-action-header";
  header.setAttribute("aria-hidden", "true");
  const titleLabel = document.createElement("span");
  titleLabel.textContent = labels[0];
  const fields = document.createElement("div");
  fields.className = "shared-action-meta";
  for (const label of labels.slice(1)) {
    const field = document.createElement("span");
    field.textContent = label;
    fields.append(field);
  }
  header.append(titleLabel, fields);
  group.append(header, list);
  return group;
}

function groupSharedSummaries(full, brief) {
  const group = document.createElement("div");
  const tabs = document.createElement("div");
  tabs.className = "shared-summary-modes";
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", full.querySelector("h2").textContent);
  full.before(group);
  group.append(tabs, full, brief);
  const panels = [full, brief];
  const buttons = panels.map((panel, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.id = "shared-summary-tab-" + index;
    button.textContent = panel.querySelector("h2").textContent;
    button.setAttribute("role", "tab");
    panel.id = "shared-summary-panel-" + index;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", button.id);
    button.setAttribute("aria-controls", panel.id);
    button.addEventListener("click", () => select(index, true));
    tabs.append(button);
    return button;
  });

  let active;
  function select(index, animate = false) {
    if (active === index) return;
    active = index;
    panels.forEach((panel, position) => {
      const selected = position === index;
      panel.hidden = !selected;
      buttons[position].tabIndex = selected ? 0 : -1;
      buttons[position].setAttribute("aria-selected", String(selected));
    });
    if (animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      panels[index].animate([{ opacity: .62, transform: "translateY(3px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 190, easing: "ease-out" });
    }
  }

  tabs.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const index = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - active;
    select(index, true);
    buttons[index].focus();
  });
  select(0);
}

function renderNotes(content, meetingTitle) {
  const sections = [];
  let section = { heading: "", lines: [] };
  sections.push(section);
  const lines = content.replace(/\r\n/g, "\n").trim().split("\n");
  if (lines[0] === meetingTitle) lines.shift();
  lines.forEach((line, index) => {
    if (sectionTypes.has(line) && (index === 0 || !lines[index - 1].trim())) {
      section = { heading: line, lines: [] };
      sections.push(section);
    } else {
      section.lines.push(line);
    }
  });

  const copy = [meetingTitle];
  const metadata = sections.shift().lines.join("\n").trim();
  if (metadata) {
    const meta = document.getElementById("note-meta");
    meta.textContent = metadata;
    meta.hidden = false;
    copy.push(metadata);
  }
  sections.sort((a, b) => sectionOrder.indexOf(sectionTypes.get(a.heading)) - sectionOrder.indexOf(sectionTypes.get(b.heading)));
  let fullSummary, briefSummary;
  for (const { heading, lines } of sections) {
    const text = lines.join("\n").trim();
    if (!text) continue;
    const type = sectionTypes.get(heading);
    const block = document.createElement("section");
    block.className = "note-section note-" + type;
    const label = document.createElement("h2");
    label.textContent = heading;
    block.append(label);
    let copyText = text;
    if (type === "actions" && text.startsWith("• ")) {
      const entries = text.split(/(?:^|\n)• /).filter((value) => value.trim()).map((value) => actionDetails(value.trim()));
      const labels = heading === "করণীয়" ? ["করণীয়", "দায়িত্বে", "সময়সীমা"] : ["Action", "Owner", "Deadline"];
      block.append(renderActions(entries, heading, labels));
      copyText = entries.map(([action, owner, deadline]) => [
        "• " + action, owner && "  " + labels[1] + ": " + owner,
        deadline && "  " + labels[2] + ": " + deadline,
      ].filter(Boolean).join("\n")).join("\n");
    } else if ((type === "summary" || type === "decisions") && text.startsWith("• ")) {
      const list = document.createElement("ul");
      for (const item of text.slice(2).split("\n• ")) {
        const line = document.createElement("li");
        line.textContent = item;
        const event = classifyFollowUp(item, "", true);
        if (event) line.append(followUpControls(event, followUpLabels(/[\u0980-\u09ff]/u.test(heading))));
        list.append(line);
      }
      block.append(list);
    } else {
      const body = document.createElement("p");
      body.className = "note-body";
      body.textContent = text;
      block.append(body);
    }
    copy.push(heading + "\n" + copyText);
    if (type === "summary" || type === "brief") {
      if (type === "summary") fullSummary = block;
      else briefSummary = block;
      const body = block.lastElementChild;
      body.classList.add("summary-scroll");
      label.id = "shared-summary-heading-" + type;
      body.tabIndex = 0;
      body.setAttribute("aria-labelledby", label.id);
    }
    notes.append(block);
  }
  if (fullSummary && briefSummary) groupSharedSummaries(fullSummary, briefSummary);
  if (!sections.length && metadata) {
    // Plain-text snapshots without headings remain readable and copyable.
    const body = document.createElement("p");
    body.className = "note-section note-body";
    body.textContent = metadata;
    document.getElementById("note-meta").hidden = true;
    notes.append(body);
  }
  return copy.join("\n\n");
}


async function fetchShare() {
  const signal = AbortSignal.timeout(15000);
  const fragment = location.hash.slice(1);
  let { project, key, id } = Object.fromEntries(new URLSearchParams(fragment));
  if (/^[A-Za-z0-9_-]{22}$/.test(fragment)) {
    const bytes = atob(fragment.replaceAll("-", "+").replaceAll("_", "/") + "==");
    id = Array.from(bytes, (character) => character.charCodeAt(0).toString(16).padStart(2, "0"))
      .join("").replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5");
    const config = await fetch("viewer-config.json", { cache: "no-store", signal });
    if (!config.ok) throw new Error();
    const settings = await config.json();
    ({ project, key } = settings);
    configureTaskBridge(settings.googleTasksBridgeOrigin);
    if (!googleTasksBridge) configureGoogleTasks(settings.googleTasksClientId);
  }
  if (!/^https:\/\/[a-z\d-]+\.supabase\.co$/.test(project ?? "") ||
      !/^(sb_publishable_[\w-]+|eyJ[\w-]+\.[\w-]+\.[\w-]+)$/.test(key ?? "") ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id ?? "")) throw new Error();
  const response = await fetch(project + "/rest/v1/rpc/mb_read_share", {
    method: "POST", credentials: "omit", referrerPolicy: "no-referrer",
    cache: "no-store", redirect: "error", signal,
    headers: { apikey: key, "Content-Type": "application/json" }, body: JSON.stringify({ p_id: id }),
  });
  if (!response.ok) throw new Error();
  const [share] = await response.json();
  return share;
}

try {
  const embedded = document.getElementById("shared-snapshot");
  if (embedded) configureGoogleTasks(document.querySelector('meta[name="google-tasks-client-id"]')?.content);
  const share = embedded ? JSON.parse(embedded.value) : await fetchShare();
  if (!share) {
    status.textContent = "This link is unavailable. It may have expired or been revoked.";
  } else {
    showShare(share);
  }
} catch {
  status.textContent = "Could not load the shared notes. Check the link or refresh to try again.";
} finally {
  document.getElementById("viewer-loading").hidden = true;
  document.getElementById("viewer-heading").hidden = false;
}

function showShare(share) {
  title.textContent = share.title;
  document.title = share.title + " · MeetingBrief";
  const expires = document.getElementById("expires");
  expires.dateTime = share.expires_at;
  expires.textContent = "Available until " + displayViewerDate(new Date(share.expires_at), "en-GB", true);
  expires.hidden = false;
  const copyText = renderNotes(share.content ?? "", share.title);
  notes.hidden = !notes.childElementCount;
  status.textContent = notes.hidden ? "No notes were shared." : "";
  if (!notes.hidden) {
    const copy = document.getElementById("copy-notes");
    const feedback = document.getElementById("copy-status");
    copy.hidden = false;
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(copyText);
        feedback.textContent = "Notes copied";
        copy.dataset.copied = "";
        copy.title = "Notes copied";
        copy.setAttribute("aria-label", "Notes copied");
      } catch {
        delete copy.dataset.copied;
        copy.title = "Copy notes";
        copy.setAttribute("aria-label", "Copy notes");
        feedback.textContent = "Could not copy. Select the notes to copy them manually.";
      }
    });
  }
}
