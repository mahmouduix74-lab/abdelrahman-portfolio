"use strict";
const $ = (id) => document.getElementById(id);
let data = window.CONTENT;
let sha = null; // version of content.js loaded from GitHub
let dirty = false;

const say = (text) => ($("status").textContent = text);
const change = () => { dirty = true; say("في تعديلات لسه ما اتنشرتش."); };
addEventListener("beforeunload", (e) => dirty && e.preventDefault());

const store = {
  get: (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};
$("repo").value = store.get("repo");
$("token").value = store.get("token");

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
function field(obj, key, label, tag = "input") {
  return el(tag, { value: obj[key] ?? "", placeholder: label, ariaLabel: label, oninput: (e) => { obj[key] = e.target.value; change(); } });
}
function select(obj, key, options, after) {
  const node = el("select", {}, ...Object.entries(options).map(([value, text]) => el("option", { value, textContent: text })));
  node.value = obj[key];
  node.onchange = () => { obj[key] = node.value; change(); after?.(); };
  return node;
}
const button = (textContent, onclick) => el("button", { type: "button", textContent, onclick });
function move(list, i, by) {
  if (!list[i + by]) return;
  [list[i], list[i + by]] = [list[i + by], list[i]];
  change();
  render();
}

function videoRow(v, i) {
  const clip = data.timeline.find((c) => c.id === v.id);
  const tools = el("div", { className: "tools" },
    select(v, "track", data.tracks, () => { if (v.track === "reel") v.category ||= "other"; render(); }));
  if (v.track === "reel") tools.append(select(v, "category", data.categories));
  const check = el("input", { type: "checkbox", checked: !!clip });
  check.onchange = () => {
    if (check.checked) data.timeline.push({ id: v.id, seconds: 3 });
    else data.timeline = data.timeline.filter((c) => c.id !== v.id);
    change();
    render();
  };
  tools.append(el("label", {}, check, " في التايم لاين"));
  if (clip) tools.append(el("input", { type: "number", min: 1, value: clip.seconds, ariaLabel: "ثواني", oninput: (e) => { clip.seconds = Math.max(1, Number(e.target.value) || 1); change(); } }));
  tools.append(
    button("↑", () => move(data.videos, i, -1)),
    button("↓", () => move(data.videos, i, 1)),
    button("مسح", () => {
      if (!confirm(`تمسح "${v.title}"؟`)) return;
      data.videos.splice(i, 1);
      data.timeline = data.timeline.filter((c) => c.id !== v.id);
      change();
      render();
    }));
  return el("div", { className: "row" }, field(v, "title", "العنوان"), field(v, "note", "وصف قصير"), tools);
}

function render() {
  $("videos").replaceChildren(...data.videos.map(videoRow));
  $("reviews").replaceChildren(...data.reviews.map((r, i) => el("div", { className: "row" },
    field(r, "name", "اسم العميل"), field(r, "type", "نوع الشغل"), field(r, "comment", "الرأي", "textarea"),
    el("div", { className: "tools" },
      select(r, "stars", { 5: "★★★★★", 4: "★★★★", 3: "★★★", 2: "★★", 1: "★" }, () => (r.stars = Number(r.stars))),
      button("مسح", () => { if (confirm("تمسح الرأي؟")) { data.reviews.splice(i, 1); change(); render(); } })))));
}

$("add").onclick = () => {
  const id = $("link").value.trim().match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/|^)([\w-]{11})(?:[?&#\/]|$)/)?.[1];
  const title = $("title").value.trim();
  if (!id || !title) return say("اكتب لينك يوتيوب صحيح وعنوان.");
  if (data.videos.some((v) => v.id === id)) return say("الفيديو ده موجود قبل كده.");
  const track = $("link").value.includes("shorts/") ? "reel" : "youtube";
  data.videos.unshift({ id, track, category: "other", title, note: "مونتاج", cover: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` });
  $("link").value = $("title").value = "";
  change();
  render();
  say("اتضاف. اختار نوعه من القايمة وبعدين دوس نشر.");
};
$("addCat").onclick = () => {
  const name = $("cat").value.trim();
  if (!name) return;
  data.categories[`c${Date.now()}`] = name;
  $("cat").value = "";
  change();
  render();
};
$("addReview").onclick = () => { data.reviews.unshift({ name: "", type: "", stars: 5, comment: "" }); change(); render(); };

const fileText = () => `window.CONTENT = ${JSON.stringify({ ...data, reviews: data.reviews.filter((r) => r.name && r.comment) }, null, 2)};\n`;
const encode = (text) => btoa(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join(""));
const decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));

async function github(options = {}) {
  const repo = $("repo").value.trim().replace(/^https:\/\/github\.com\//, "").replace(/(\.git)?\/*$/, "");
  const res = await fetch(`https://api.github.com/repos/${repo}/contents/content.js`, {
    ...options,
    cache: "no-store",
    headers: { Authorization: `Bearer ${$("token").value.trim()}`, Accept: "application/vnd.github+json" },
  });
  if (!res.ok) throw new Error({ 401: "التوكن غلط أو انتهى", 403: "التوكن ملوش صلاحية كتابة", 404: "الريبو مش موجود أو التوكن مش شايفه", 409: "الملف اتغير من مكان تاني، اعمل ربط من جديد" }[res.status] || `خطأ ${res.status}`);
  return res.json();
}

$("connect").onclick = async () => {
  if (dirty && !confirm("التعديلات اللي ما اتنشرتش هتضيع، تكمل؟")) return;
  try {
    say("بحمّل…");
    const file = await github();
    const box = {};
    new Function("window", decode(file.content))(box);
    data = box.CONTENT;
    sha = file.sha;
    dirty = false;
    store.set("repo", $("repo").value.trim());
    store.set("token", $("token").value.trim());
    render();
    say("اتربط، ودي آخر نسخة من الموقع.");
  } catch (e) { say(e.message); }
};

$("publish").onclick = async () => {
  if (!sha) return say("اربط بـ GitHub الأول من فوق.");
  try {
    say("بنشر…");
    $("publish").disabled = true;
    const result = await github({ method: "PUT", body: JSON.stringify({ message: "Update content", content: encode(fileText()), sha }) });
    sha = result.content.sha;
    dirty = false;
    say("اتنشر. هيظهر على كل الأجهزة خلال دقيقة أو اتنين.");
  } catch (e) { say(e.message); } finally { $("publish").disabled = false; }
};

$("download").onclick = () => {
  el("a", { href: URL.createObjectURL(new Blob([fileText()], { type: "text/javascript" })), download: "content.js" }).click();
};

render();
