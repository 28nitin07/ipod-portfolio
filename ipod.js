(() => {
const P = window.PORTFOLIO, ALBUMS = window.MUSIC;
const $ = (s) => document.querySelector(s);
const screenEl = $("#screen"), wheel = $("#wheel"), halfEl = $("#half"), fullEl = $("#full");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const unit = () => $("#device").offsetWidth / getComputedStyle(document.documentElement).getPropertyValue("--W");

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in el && k !== "style" ? (el[k] = v) : el.setAttribute(k, v);
  el.append(...kids.flat().filter((k) => k != null));
  return el;
}

const TRACKS = ALBUMS.flatMap((a) => a.tracks.map((t, i) => Object.assign(t, { album: a, n: i + 1 })));

/* ── settings ─────────────────────────────────────────── */
const COLOURS = { Lime: "#a9cf38", Pink: "#f0499a", Yellow: "#fcc917", Blue: "#35b4e0", Orange: "#f5762f" };
const ALBUM_COLOURS = { // picked from each cover
  1878382378: "#6fbfe6", 1752550191: "#f0703c", 1591626228: "#1a2440", 6816114851: "#8aa3d2", 1400579173: "#f3b530",
};
const prefs = { backdrop: "Match Music", clicker: true, shuffle: false };
try { Object.assign(prefs, JSON.parse(localStorage.getItem("ipod") || "{}")); } catch {}
const save = () => { try { localStorage.setItem("ipod", JSON.stringify(prefs)); } catch {} };

function paint() {
  const t = player.track;
  const c = COLOURS[prefs.backdrop] || (t && ALBUM_COLOURS[t.album.id]) || COLOURS.Lime;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const root = document.documentElement.style;
  root.setProperty("--bg", c);
  root.setProperty("--ink", r * 0.3 + g * 0.59 + b * 0.11 < 90 ? "#fff" : "#000");
  $("meta[name=theme-color]").content = c;
}

/* ── the clicker ──────────────────────────────────────── */
let ac, tickBuf;
function click() {
  if (!prefs.clicker || !navigator.userActivation?.hasBeenActive && !ac) return;
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const n = Math.round(ac.sampleRate * 0.006);
    tickBuf = ac.createBuffer(1, n, ac.sampleRate);
    const d = tickBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.sin(i * 0.42) * Math.exp(-i / (n * 0.14));
  }
  if (ac.state === "suspended") ac.resume();
  const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = tickBuf; g.gain.value = 0.16;
  s.connect(g).connect(ac.destination); s.start();
}

/* ── music ────────────────────────────────────────────── */
const audio = new Audio();
audio.preload = "auto";
audio.volume = 0.7;
const canVolume = Math.abs(audio.volume - 0.7) < 0.01; // iOS ignores volume set from a page

const player = {
  queue: [], i: 0, track: null, error: "", healed: null,
  start(list, i, shuffled = prefs.shuffle) {
    const first = list[i];
    this.queue = shuffled ? [first, ...mix(list.filter((t) => t !== first))] : [...list];
    this.load(shuffled ? 0 : i);
  },
  load(i, autoplay = true) {
    const first = !this.track;
    this.i = (i + this.queue.length) % this.queue.length;
    const t = (this.track = this.queue[this.i]);
    this.error = ""; this.healed = null;
    audio.src = t.src;
    if (autoplay) this.play();
    paint();
    if (first) { $("#cable").classList.add("in"); home.refresh(); }
    if ("mediaSession" in navigator && window.MediaMetadata)
      navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album.title, artwork: [{ src: t.album.art, sizes: "600x600" }] });
    sync();
  },
  play() { audio.play().catch((e) => { if (e.name === "NotAllowedError") sync(); }); },
  toggle() {
    if (!this.track) return this.start(TRACKS, 0);
    audio.paused ? this.play() : audio.pause();
  },
  next() { if (this.track) this.load(this.i + 1, !audio.paused || audio.ended); },
  prev() {
    if (!this.track) return;
    if (audio.currentTime > 3) audio.currentTime = 0;
    else this.load(this.i - 1, !audio.paused);
  },
  seek(s) { if (audio.duration) audio.currentTime = clamp(audio.currentTime + s, 0, audio.duration - 0.2); sync(); },
};
function mix(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function sync() {
  screenEl.dataset.state = !player.track ? "stopped" : audio.paused ? "paused" : "playing";
  top().sync?.();
}
for (const e of ["play", "pause", "timeupdate", "loadedmetadata", "volumechange"]) audio.addEventListener(e, () => sync());
audio.addEventListener("ended", () => player.next());
// Apple occasionally moves preview files. If one is gone, ask the catalogue for its new address once.
audio.addEventListener("error", async () => {
  const t = player.track;
  if (!t || player.healed === t) return;
  player.healed = t;
  try {
    if (/^https:/.test(t.src)) {
      const r = await (await fetch(`https://itunes.apple.com/lookup?id=${t.id}`)).json();
      const url = r.results[0]?.previewUrl;
      if (player.track !== t) return;
      if (url && url !== t.src) { t.src = audio.src = url; return player.play(); }
    }
    throw 0;
  } catch { if (player.track === t) { player.error = "Can’t load this song"; sync(); } }
});
if ("mediaSession" in navigator) {
  const on = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch {} };
  on("play", () => player.play()); on("pause", () => audio.pause());
  on("nexttrack", () => player.next()); on("previoustrack", () => player.prev());
}

/* ── spring: always moves from where it is, at the speed it has ── */
function spring(set, value = 0, response = 0.35, damping = 1) {
  let v = 0, target = value, raf = 0, last = 0;
  const k = (2 * Math.PI / response) ** 2, c = (4 * Math.PI * damping) / response;
  const step = (now) => {
    let dt = Math.min(0.04, (now - last) / 1000); last = now;
    for (; dt > 0; dt -= 0.004) { const s = Math.min(dt, 0.004); v += (k * (target - value) - c * v) * s; value += v * s; }
    if (Math.abs(target - value) < 0.0008 && Math.abs(v) < 0.01) { value = target; v = 0; raf = 0; } else raf = requestAnimationFrame(step);
    set(value);
  };
  return (t) => {
    target = t;
    if (calm.matches) { value = t; v = 0; return set(t); }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
  };
}

/* ── turning the player over ──────────────────────────── */
let flipped = false;
const layFlip = (a) => {
  $("#device").style.transform = a ? `rotateY(${a * 180}deg)` : "";
  // Safari ignores backface-visibility on the screen's own layers, so hide the far side outright once it's edge-on.
  const front = Math.cos(a * Math.PI) > 0;
  $("#face").style.visibility = front ? "" : "hidden";
  $("#back").style.visibility = front ? "hidden" : "";
  const jack = getComputedStyle(document.documentElement).getPropertyValue("--W") / 2 - 110;
  $("#cable").style.transform = `translateX(calc(var(--u) * ${jack * Math.cos(a * Math.PI)})) scaleX(${Math.cos(a * Math.PI)})`;
};
const flipTo = spring(layFlip, 0, 0.6, 0.82);
function turnOver(on = !flipped) {
  flipped = on;
  $("#face").inert = on; $("#back").inert = !on;
  flipTo(on ? 1 : 0);
}
$("#back").append(
  h("span", { className: "etch" }, h("b", {}, P.engraving[0] || ""), P.engraving.slice(1).join("\n")),
  h("span", { className: "fine" }, "Music by underscores", h("br"), "Previews courtesy of Apple Music"),
);
$("#back").addEventListener("click", () => turnOver(false));
$("#back").inert = true;

/* ── navigation ───────────────────────────────────────── */
const stack = [];
const top = () => stack[stack.length - 1] || {};
let settle = null;

function chrome(title, ...body) {
  const h2 = h("h2", {}, title);
  const el = h("section", { className: "scr" }, h("div", { className: "bar" }, h2, h("span", { className: "st" }), h("span", { className: "bat" })), ...body);
  return { el, h2 };
}
function slide(from, to, dir, done) {
  settle?.();
  to.el.hidden = false;
  const same = !!from.split === !!to.split, front = dir > 0 ? to : from;
  const run = [];
  const ms = calm.matches ? 1 : 280, opt = { duration: ms, easing: "cubic-bezier(.3,.7,.2,1)", fill: "both" };
  const move = (el, a, b) => run.push(el.animate({ transform: [`translateX(${a}%)`, `translateX(${b}%)`] }, opt));
  if (same) { move(from.el, 0, -100 * dir); move(to.el, 100 * dir, 0); }
  else dir > 0 ? move(front.el, 100, 0) : move(front.el, 0, 100);
  settle = () => { settle = null; run.forEach((a) => a.cancel()); done(); };
  const mine = settle;
  run[0].finished.then(() => settle === mine && mine(), () => {});
}
function push(s) {
  const from = top();
  (s.split ? halfEl : fullEl).append(s.el);
  stack.push(s);
  if (from.el) slide(from, s, 1, () => { if (!!from.split === !!s.split) from.el.hidden = true; });
  s.shown?.(); say();
}
function pop(all) {
  if (stack.length < 2) return;
  const from = stack.pop();
  const skipped = all ? stack.splice(1) : [];
  const to = top();
  slide(from, to, -1, () => { from.el.remove(); });
  skipped.forEach((s) => s.el.remove());
  from.gone?.(); to.shown?.(); say();
}
const say = () => { $("#live").textContent = top().label?.() || ""; };

/* ── screens ──────────────────────────────────────────── */
// item: { label, sub, value, img, go, more, out, preview }
function List(title, getItems, { split = false, tall = false } = {}) {
  const ul = h("ul"), thumb = h("i"), rail = h("div", { className: "track" }, thumb);
  const box = h("div", { className: "list" + (tall ? " tall" : "") }, ul, rail);
  const s = { split, sel: 0, off: 0, ...chrome(title, box) };
  const fit = tall ? 4 : 8;
  let items = [], shownPreview;
  s.draw = () => {
    const n = items.length;
    s.off = clamp(s.off, Math.max(0, s.sel - fit + 1), s.sel);
    ul.style.transform = `translateY(calc(var(--row) * ${-s.off}))`;
    [...ul.children].forEach((li, i) => li.classList.toggle("on", i === s.sel));
    const long = n > fit;
    box.classList.toggle("long", long); rail.hidden = !long;
    rail.style.display = long ? "" : "none";
    thumb.style.height = `${(fit / n) * 100}%`; thumb.style.top = `${(s.off / n) * 100}%`;
    if (split && top() === s) showPreview(items[s.sel]);
  };
  s.refresh = () => {
    const keep = items[s.sel]?.label;
    items = typeof getItems === "function" ? getItems() : getItems;
    const at = items.findIndex((x) => x.label === keep);
    s.sel = clamp(at < 0 ? s.sel : at, 0, items.length - 1);
    ul.replaceChildren(...items.map((it, i) => h("li", {
      className: (it.more ? "more" : "") + (it.out ? "out" : ""),
      onclick: () => { s.sel = i; s.draw(); s.select(); },
    }, it.img && h("img", { src: it.img, alt: "" }), h("div", {}, h("p", {}, it.label), it.sub && h("small", {}, it.sub)), it.value && h("em", {}, it.value))));
    s.draw();
  };
  s.scroll = (n, fast) => {
    const to = clamp(s.sel + n * (fast && items.length > 16 ? 3 : 1), 0, items.length - 1);
    if (to === s.sel) return false;
    s.sel = to; s.draw(); say(); return true;
  };
  s.select = () => items[s.sel]?.go?.();
  s.shown = () => s.draw();
  s.label = () => [items[s.sel]?.label, items[s.sel]?.sub, items[s.sel]?.value].filter(Boolean).join(", ");
  s.refresh();
  return s;
}

let previewKey, previewTimer;
function showPreview(item) {
  const make = item?.preview;
  if (!make || previewKey === make.key) return;
  const swap = () => { previewKey = make.key; const el = make(); $("#preview").append(el); setTimeout(() => { while ($("#preview").firstChild !== el && el.isConnected) $("#preview").firstChild.remove(); }, 280); };
  clearTimeout(previewTimer);
  previewKey === undefined ? swap() : (previewTimer = setTimeout(swap, 110));
}
const pv = (key, f) => Object.assign(f, { key });
const words = (key, big, small) => pv(key, () => h("div", { className: "say" }, h("b", {}, big), h("span", {}, small)));

function Reader(title, body, link) {
  const read = h("div", { className: "read" }, ...body), thumb = h("i"), rail = h("div", { className: "track" }, thumb);
  const s = chrome(title, h("div", { className: "wrap" }, read, rail), link && h("a", { className: "go", href: link, target: "_blank", rel: "noopener", tabIndex: -1 }, "Press centre to open"));
  const lay = () => {
    const max = read.scrollHeight - read.clientHeight;
    rail.style.display = max > 2 ? "" : "none";
    thumb.style.height = `${(read.clientHeight / read.scrollHeight) * 100}%`; thumb.style.top = `${(read.scrollTop / read.scrollHeight) * 100}%`;
  };
  const glide = spring((y) => { read.scrollTop = y; lay(); }, 0, 0.22);
  let y = 0;
  s.scroll = (n) => {
    const to = clamp(y + n * unit() * 34, 0, read.scrollHeight - read.clientHeight);
    if (to === y) return false;
    glide((y = to)); return true;
  };
  s.select = () => link && open(link);
  s.shown = lay;
  s.label = () => read.innerText;
  return s;
}
const open = (url) => (/^mailto:/.test(url) ? (location.href = url) : window.open(url, "_blank", "noopener"));

function CoverFlow() {
  const cap = h("div"), imgs = ALBUMS.map((a, i) => h("img", { src: a.art, alt: "", onclick: () => { if (i === cur) s.select(); else { cur = i; move(); } } }));
  let cur = Math.max(0, ALBUMS.indexOf(player.track?.album));
  const s = chrome("Cover Flow", h("div", { className: "flow" }, ...imgs, cap));
  const place = (p) => imgs.forEach((im, i) => {
    const d = i - p, a = Math.abs(d), near = Math.min(a, 1), sign = Math.sign(d);
    const x = sign * (near * 158 + Math.max(0, a - 1) * 66);
    im.style.transform = `translate3d(calc(var(--u) * ${x}), 0, calc(var(--u) * ${near * -130})) rotateY(${-sign * near * 66}deg)`;
    im.style.zIndex = 100 - Math.round(a * 10);
  });
  const glide = spring(place, cur, 0.38);
  const move = () => { glide(cur); cap.replaceChildren(ALBUMS[cur].title, h("small", {}, `${ALBUMS[cur].artist}, ${ALBUMS[cur].year}`)); say(); };
  s.scroll = (n) => { const to = clamp(cur + Math.sign(n), 0, ALBUMS.length - 1); if (to === cur) return false; cur = to; move(); return true; };
  s.slow = 2; // ticks per cover
  s.select = () => push(AlbumScreen(ALBUMS[cur]));
  s.label = () => ALBUMS[cur].title;
  place(cur); cap.replaceChildren(ALBUMS[cur].title, h("small", {}, `${ALBUMS[cur].artist}, ${ALBUMS[cur].year}`));
  return s;
}

const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const SPEAKER = (loud) => { const t = document.createElement("template"); t.innerHTML = `<svg viewBox="0 0 24 20"><path d="M2 7h4l6-5v16l-6-5H2z"/>${loud ? '<path d="M15 6q4 4 0 8M18 3q7 7 0 14" fill="none" stroke="#4a5057" stroke-width="2"/>' : ""}</svg>`; return t.content.firstChild; };
function NowPlaying() {
  const img = h("img", { alt: "" }), title = h("p"), artist = h("p"), album = h("p"), n = h("p", { className: "n" });
  const fill = h("i"), knob = h("b"), gauge = h("div", { className: "gauge" }, fill, knob), low = h("div", { className: "low" });
  const box = h("div", { className: "now" }, h("div", { className: "up" }, img, h("div", { className: "meta" }, title, artist, album, n)), low);
  const s = chrome("Now Playing", box);
  let mode = "time", timer, drawn, lowMode;
  const L = h("span"), R = h("span"), quiet = SPEAKER(false), loud = SPEAKER(true);
  const setMode = (m, ms) => {
    mode = m; clearTimeout(timer);
    if (ms) timer = setTimeout(() => { mode = "time"; s.sync(); }, ms);
    s.sync();
  };
  s.sync = () => {
    const t = player.track; if (!t) return;
    if (drawn !== t) {
      drawn = t; img.src = t.album.art; title.textContent = t.title; artist.textContent = t.artist; album.textContent = t.album.title;
      say();
    }
    n.textContent = player.error || `${player.i + 1} of ${player.queue.length}`;
    box.classList.toggle("scrub", mode === "scrub");
    if (lowMode !== (mode === "volume")) { lowMode = mode === "volume"; low.replaceChildren(...(lowMode ? [quiet, gauge, loud] : [L, gauge, R])); }
    const d = audio.duration || 30, p = mode === "volume" ? audio.volume : clamp(audio.currentTime / d, 0, 1);
    fill.style.transform = `scaleX(${p})`; knob.style.left = `${p * 100}%`;
    L.textContent = fmt(audio.currentTime); R.textContent = `-${fmt(Math.max(0, Math.round(d) - Math.floor(audio.currentTime)))}`;
  };
  s.scroll = (k) => {
    if (mode === "scrub" || !canVolume) { player.seek(k); setMode("scrub", 4000); return true; }
    const v = clamp(Math.round((audio.volume + k * 0.04) * 100) / 100, 0, 1), moved = v !== audio.volume;
    audio.volume = v; setMode("volume", 1600); return moved;
  };
  s.select = () => (mode === "scrub" ? setMode("time") : setMode("scrub", 5000));
  s.shown = s.sync;
  s.gone = () => clearTimeout(timer);
  s.label = () => (player.track ? `Now playing: ${player.track.title} by ${player.track.artist}` : "");
  return s;
}

/* ── what's on it ─────────────────────────────────────── */
const playFrom = (list, i, shuffled) => { player.start(list, i, shuffled); push(NowPlaying()); };
const AlbumScreen = (a) => List(a.title, [
  ...a.tracks.map((t, i) => ({ label: t.title, go: () => playFrom(a.tracks, i) })),
  { label: "Full album on Apple Music", out: true, go: () => open(a.url) },
]);
const drift = pv("music", () => h("div", { className: "drift" }, ALBUMS.map((a, i) => h("img", { src: a.art, alt: "", style: `animation-delay:${i * 6 - 3}s` }))));

const sorted = [...TRACKS].sort((a, b) => a.title.localeCompare(b.title));
const MusicMenu = () => List("Music", [
  { label: "Cover Flow", more: true, preview: drift, go: () => push(CoverFlow()) },
  { label: "Albums", more: true, preview: drift, go: () => push(List("Albums", ALBUMS.map((a) => ({ label: a.title, sub: `${a.year}, ${a.tracks.length} songs`, img: a.art, more: true, go: () => push(AlbumScreen(a)) })), { tall: true })) },
  { label: "Songs", more: true, preview: drift, go: () => push(List("Songs", sorted.map((t, i) => ({ label: t.title, go: () => playFrom(sorted, i) })))) },
  { label: "Shuffle Songs", preview: drift, go: () => playFrom(TRACKS, Math.floor(Math.random() * TRACKS.length), true) },
], { split: true });

// Drawn stand-ins for projects without an image.
const INKS = [["#f0499a", "#000"], ["#fcc917", "#000"], ["#35b4e0", "#000"], ["#f5762f", "#000"]];
const SHAPES = [
  (c) => `<circle cx="62" cy="58" r="40" fill="${c}"/><circle cx="62" cy="58" r="13" fill="#fff"/>`,
  (c) => [0, 1, 2, 3, 4].map((i) => `<rect x="${10 + i * 17}" y="${78 - i * 15}" width="11" height="${22 + i * 15}" fill="${c}"/>`).join(""),
  (c) => [46, 33, 20].map((r) => `<path d="M${50 - r} 100a${r} ${r} 0 0 1 ${2 * r} 0" transform="translate(0 -14)" fill="none" stroke="${c}" stroke-width="7"/>`).join(""),
  (c) => `<path d="M0 100 100 0v44L44 100z" fill="${c}"/><circle cx="26" cy="26" r="13" fill="#fff"/>`,
];
function projectPic(p, i) {
  const el = h("div", { className: "pic" });
  if (p.image) el.append(h("img", { src: p.image, alt: "" }));
  else el.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice"><rect width="100" height="100" fill="${INKS[i % 4][0]}"/>${SHAPES[i % 4](INKS[i % 4][1])}</svg>`;
  return el;
}
const paras = (t) => t.map((x) => h("p", { className: "body" }, x));
const heading = (pic, title, ...lines) => h("div", { className: "top" }, pic, h("div", {}, h("h3", {}, title), ...lines.filter(Boolean).map((l) => h("p", {}, l))));

const Projects = () => List("Projects", P.projects.map((p, i) => ({
  label: p.title, more: true, preview: pv("p" + i, () => projectPic(p, i)),
  go: () => push(Reader(p.title, [heading(projectPic(p, i), p.title, p.role, p.year), ...paras(p.text)], p.url)),
})), { split: true });

const Experience = () => List("Experience", P.experience.map((x) => ({
  label: x.role, sub: `${x.place}, ${x.dates}`, more: true,
  go: () => push(Reader(x.place, [heading(null, x.role, x.place, x.dates), ...paras(x.text)])),
})), { tall: true });

const Contact = () => List("Contact", P.contact.map((c) => ({
  label: c.label, value: c.url ? c.url.replace(/^(mailto:|https?:\/\/(www\.)?)/, "").replace(/\/$/, "") : "add link", out: !!c.url,
  go: () => (c.url ? open(c.url) : push(Reader(c.label, paras([`No link yet. Add yours next to “${c.label}” in content.js.`])))),
})));

const About = () => Reader("About", [heading(P.about.photo ? h("div", { className: "pic" }, h("img", { src: P.about.photo, alt: P.name })) : null, P.name), ...paras(P.about.text)]);

function Settings() {
  const names = ["Match Music", ...Object.keys(COLOURS)];
  const change = (f) => () => { f(); save(); paint(); s.refresh(); say(); };
  const s = List("Settings", () => [
    { label: "Backdrop", value: prefs.backdrop, go: change(() => { prefs.backdrop = names[(names.indexOf(prefs.backdrop) + 1) % names.length]; }) },
    { label: "Clicker", value: prefs.clicker ? "On" : "Off", go: change(() => { prefs.clicker = !prefs.clicker; }) },
    { label: "Shuffle", value: prefs.shuffle ? "On" : "Off", go: change(() => { prefs.shuffle = !prefs.shuffle; }) },
  ]);
  return s;
}

const home = List(P.name, () => [
  { label: "Music", more: true, preview: drift, go: () => push(MusicMenu()) },
  ...(P.projects.length ? [{ label: "Projects", more: true, preview: pv("p0", () => projectPic(P.projects[0], 0)), go: () => push(Projects()) }] : []),
  { label: "About", more: true, preview: P.about.photo ? pv("me", () => h("div", { className: "pic" }, h("img", { src: P.about.photo, alt: "" }))) : words("about", P.name, "Who I am"), go: () => push(About()) },
  ...(P.experience.length ? [{ label: "Experience", more: true, preview: words("xp", P.experience[0].place, `${P.experience[0].role}, ${P.experience[0].dates}`), go: () => push(Experience()) }] : []),
  ...(P.contact.length ? [{ label: "Contact", more: true, preview: words("contact", "Say hello", P.contact.map((c) => c.label).join(", ")), go: () => push(Contact()) }] : []),
  { label: "Settings", more: true, preview: words("settings", "Settings", "Backdrop, clicker, shuffle"), go: () => push(Settings()) },
  { label: "Turn Over", preview: words("turn", "Turn over", "There’s something on the back"), go: () => turnOver(true) },
  ...(player.track ? [{ label: "Now Playing", more: true, preview: pv("np" + player.track.id, () => h("div", { className: "pic" }, h("img", { src: player.track.album.art, alt: "" }))), go: () => push(NowPlaying()) }] : []),
], { split: true });
const homeShown = home.shown;
home.shown = () => (player.track ? home.refresh() : homeShown());

/* ── input ────────────────────────────────────────────── */
let slowCount = 0;
function turn(dir, fast) {
  const s = top();
  used();
  if (s.slow) { slowCount = Math.sign(slowCount) === dir ? slowCount + dir : dir; if (Math.abs(slowCount) < s.slow) return; slowCount = 0; }
  if (s.scroll?.(dir, fast)) click();
}
const PRESS = {
  menu: () => pop(), center: () => top().select?.(), play: () => player.toggle(), next: () => player.next(), prev: () => player.prev(),
};
const HOLD = { menu: () => pop(true), next: () => seekRepeat(1), prev: () => seekRepeat(-1) };
let seekTimer;
const seekRepeat = (d) => { player.seek(d); seekTimer = setInterval(() => player.seek(d), 160); };
function press(name) { used(); click(); PRESS[name](); }

let g = null;
wheel.addEventListener("pointerdown", (e) => {
  if (e.button || g) return;
  e.preventDefault();
  const r = wheel.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const x = e.clientX - cx, y = e.clientY - cy, d = Math.hypot(x, y);
  if (d > r.width / 2) return;
  wheel.setPointerCapture(e.pointerId);
  const btn = d < r.width * 0.19 ? "center" : Math.abs(x) > Math.abs(y) ? (x > 0 ? "next" : "prev") : y > 0 ? "play" : "menu";
  g = { id: e.pointerId, cx, cy, btn, a: Math.atan2(y, x), acc: 0, x: e.clientX, y: e.clientY, last: 0, step: e.pointerType === "touch" ? 20 : 15, held: false };
  wheel.dataset.press = btn;
  if (HOLD[btn]) g.timer = setTimeout(() => { if (g?.btn) { g.held = true; used(); HOLD[btn](); } }, 550);
});
wheel.addEventListener("pointermove", (e) => {
  if (!g || e.pointerId !== g.id || g.btn === "center" || g.held) return;
  const a = Math.atan2(e.clientY - g.cy, e.clientX - g.cx);
  let d = ((a - g.a) * 180) / Math.PI;
  if (d > 180) d -= 360; if (d < -180) d += 360;
  g.a = a; g.acc += d;
  if (g.btn && Math.hypot(e.clientX - g.x, e.clientY - g.y) > (g.step === 20 ? 12 : 6)) { g.btn = null; clearTimeout(g.timer); delete wheel.dataset.press; wheel.classList.add("spin"); }
  while (Math.abs(g.acc) >= g.step) {
    const dir = Math.sign(g.acc), now = performance.now();
    g.acc -= dir * g.step;
    turn(dir, now - g.last < 45); g.last = now;
  }
});
const lift = (ok) => (e) => {
  if (!g || e.pointerId !== g.id) return;
  const { btn, held, timer } = g;
  clearTimeout(timer); clearInterval(seekTimer); g = null;
  delete wheel.dataset.press; wheel.classList.remove("spin");
  if (ok && btn && !held) press(btn);
};
wheel.addEventListener("pointerup", lift(true));
wheel.addEventListener("pointercancel", lift(false));
wheel.addEventListener("contextmenu", (e) => e.preventDefault());
// keyboard and screen-reader activation of the individual buttons
wheel.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => press(b.dataset.btn)));

// Swiping the screen itself works too; tapping a row opens it.
let sw = null, swiped = false;
screenEl.addEventListener("pointerdown", (e) => { sw = { id: e.pointerId, x: e.clientX, y: e.clientY, acc: 0, on: false }; swiped = false; });
addEventListener("pointermove", (e) => {
  if (!sw || e.pointerId !== sw.id) return;
  const flow = !!top().slow, dx = sw.x - e.clientX, dy = sw.y - e.clientY;
  if (!sw.on && Math.hypot(dx, dy) < 8) return;
  sw.on = swiped = true; sw.acc += flow ? dx : dy; sw.x = e.clientX; sw.y = e.clientY;
  const step = unit() * 40;
  while (Math.abs(sw.acc) >= step) { const d = Math.sign(sw.acc); sw.acc -= d * step; turn(d); }
});
for (const e of ["pointerup", "pointercancel"]) addEventListener(e, () => { sw = null; });
screenEl.addEventListener("click", (e) => { if (swiped) { e.stopPropagation(); e.preventDefault(); } else used(); }, true);

let roll = 0;
$("#device").addEventListener("wheel", (e) => {
  e.preventDefault(); if (flipped) return;
  roll += (e.deltaMode ? 30 : 1) * (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY);
  while (Math.abs(roll) >= 30) { const d = Math.sign(roll); roll -= d * 30; turn(d); }
}, { passive: false });

addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key, onButton = e.target.closest?.("button");
  if (onButton && (k === "Enter" || k === " ")) return;
  if (flipped) { if (k !== "Tab") { e.preventDefault(); turnOver(false); } return; }
  const map = { ArrowDown: () => turn(1), ArrowUp: () => turn(-1), Enter: () => press("center"), Escape: () => press("menu"), Backspace: () => press("menu"), " ": () => press("play"), ArrowRight: () => press("next"), ArrowLeft: () => press("prev") };
  if (!map[k] || (e.repeat && !/^Arrow(Up|Down)$/.test(k))) return;
  e.preventDefault(); map[k]();
});

/* ── on ───────────────────────────────────────────────── */
let uses = 0;
function used() { if (++uses === 6) $("#hint").classList.add("gone"); }
$("#hint").textContent = matchMedia("(pointer: coarse)").matches ? "Circle your thumb around the wheel" : "Drag around the wheel, or use the arrow keys, Enter and Esc";
document.title = `${P.name} – Portfolio`;
paint();
layFlip(0);
push(home);
})();
