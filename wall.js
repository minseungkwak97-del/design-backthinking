"use strict";
// 화이트보드: 주제에서 줄로 뻗어 나가는 화면. 카드(S.cards)를 파일철과 같이 쓴다. app.js보다 먼저 읽히고, 함수는 app.js가 준비된 뒤에 불린다.
// 카드에 더해지는 값: x, y = 주제(0,0)에서 떨어진 자리, sketch = 손그림
const W = { el: null, topic: null, sel: "", at: null, editing: false, view: { x: 0, y: 0, k: 1 }, views: {}, past: [], els: new Map(), box: {} };
const ROOT = ""; // 주제의 id
const PIC_NAME = "그림으로 남긴 아이디어";
const cardName = c => c.title || PIC_NAME;

/* ---------- 나무 구조 ---------- */
const wallCards = () => S.cards.filter(c => c.topic === W.topic);
function tree() {
  const list = wallCards(), ids = new Set(list.map(c => c.id)), kids = new Map([[ROOT, []]]), up = new Map();
  for (const c of list) {
    let p = ids.has(c.parent) ? c.parent : ROOT;
    for (let q = p, n = 0; q !== ROOT; q = up.get(q) ?? ROOT) if (q === c.id || n++ > 500) { p = ROOT; break; } // 고리 방지
    up.set(c.id, p);
    if (!kids.has(p)) kids.set(p, []);
    kids.get(p).push(c.id);
  }
  for (const k of kids.values()) k.reverse(); // S.cards는 최신이 앞. 보드에서는 먼저 나온 것이 위
  return { list, kids, up };
}
function under(id, t) { const out = [id]; for (let i = 0; i < out.length; i++) out.push(...(t.kids.get(out[i]) || [])); return out; }
function trailOf(id, t) { const out = new Set(); while (id !== ROOT && id !== undefined) { out.add(id); id = t.up.get(id); } return out; }
const pos = id => id === ROOT ? { x: 0, y: 0 } : cardById(id);

/* ---------- 자리 잡기 ---------- */
const GAPX = 64, GAPY = 20;
const size = id => W.box[id] || { w: 180, h: 60 };
// 자동 정리: 주제를 가운데 두고 양옆으로
function tidy(t = tree()) {
  const tall = id => { const k = t.kids.get(id) || []; return Math.max(size(id).h, k.reduce((s, x) => s + tall(x) + GAPY, -GAPY)); };
  const put = (ids, side, x0, y0) => {
    let y = y0 - ids.reduce((s, x) => s + tall(x) + GAPY, -GAPY) / 2;
    for (const id of ids) {
      const c = cardById(id), H = tall(id), { w } = size(id);
      c.x = Math.round(x0 + side * w / 2); c.y = Math.round(y + H / 2);
      put(t.kids.get(id) || [], side, x0 + side * (w + GAPX), c.y);
      y += H + GAPY;
    }
  };
  const right = [], left = []; let r = 0, l = 0;
  for (const id of t.kids.get(ROOT)) if (r <= l) { right.push(id); r += tall(id) + GAPY; } else { left.push(id); l += tall(id) + GAPY; }
  const edge = size(ROOT).w / 2 + GAPX;
  put(right, 1, edge, 0); put(left, -1, -edge, 0);
}
// 새 아이디어 자리: 뻗어 가던 방향으로, 형제 아래, 겹치지 않는 첫 자리
function place(c, t) {
  const p = t.up.get(c.id), a = pos(p), A = size(p), B = size(c.id);
  const sib = t.kids.get(p).filter(id => id !== c.id && cardById(id).x !== undefined).map(cardById);
  let side = a.x < 0 ? -1 : 1;
  if (p === ROOT) side = sib.filter(s => s.x < 0).length < sib.filter(s => s.x > 0).length ? -1 : 1;
  const near = sib.filter(s => (s.x - a.x) * side > 0);
  const y0 = near.length ? Math.max(...near.map(s => s.y + size(s.id).h / 2)) + GAPY + B.h / 2 : a.y;
  const others = [[0, 0, size(ROOT)], ...t.list.filter(o => o.id !== c.id && o.x !== undefined).map(o => [o.x, o.y, size(o.id)])];
  const free = (x, y) => others.every(([ox, oy, s]) => Math.abs(ox - x) >= (s.w + B.w) / 2 + 12 || Math.abs(oy - y) >= (s.h + B.h) / 2 + 12);
  for (let col = 0; col < 8; col++) for (let j = 0; j < 40; j++) {
    const x = a.x + side * (A.w / 2 + GAPX + B.w / 2 + col * 120), y = y0 + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 28;
    if (free(x, y)) { c.x = Math.round(x); c.y = Math.round(y); return; }
  }
  c.x = a.x + side * 240; c.y = y0;
}

/* ---------- 바꾸기·되돌리기 ---------- */
function wallDo(fn, message) {
  const back = { cards: S.cards.map(c => ({ ...c })), topics: JSON.stringify(S.topics) };
  if (!mutate(fn, message)) return false;
  W.past.push(back); if (W.past.length > 30) W.past.shift();
  painted.ver = ver;
  wallSync();
  return true;
}
function wallUndo() {
  const b = W.past.pop();
  if (!b) return;
  S.cards = b.cards; S.topics = JSON.parse(b.topics); save(); painted.ver = ver;
  toast("되돌렸어요"); wallSync();
}

/* ---------- 화면 ---------- */
const WI = {
  pen: "M4 20l1-4L16.5 4.5l3 3L8 19zM14 7l3 3", undo: "M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3", fit: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  tidy: "M4 12h5M9 12V6h4M9 12v6h4M13 3.5h7v5h-7zM13 15.5h7v5h-7z", plus: "M12 5v14M5 12h14", minus: "M5 12h14"
};
const wbtn = (ic, label, onclick, cls = "") => h("button", { type: "button", className: "wb " + cls, ariaLabel: label, title: label, onclick }, icon(ic));

function wallView() {
  Object.assign(ICONS, WI);
  const topic = topicById(W.topic) || current();
  if (W.topic !== topic.id) { W.topic = topic.id; W.sel = ROOT; W.at = null; W.past = []; }
  W.els.clear(); W.box = {}; W.drawn = false;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "links"); svg.setAttribute("aria-hidden", "true");
  W.svg = svg;
  W.world = h("div", { className: "world" }, svg);
  W.port = h("div", { className: "port" }, W.world);
  W.tools = h("div", { className: "ntools", hidden: true });
  W.top = h("div", { className: "wtop" });
  W.undoBtn = wbtn("undo", "되돌리기", wallUndo);
  const side = h("div", { className: "wside" }, W.undoBtn,
    wbtn("tidy", "가지런히 정리", () => { if (wallDo(() => tidy(), "가지런히 놓았어요")) fit(); }),
    wbtn("fit", "한눈에 보기", () => fit()),
    wbtn("plus", "크게", () => zoomBy(1.25), "pc"), wbtn("minus", "작게", () => zoomBy(.8), "pc"));
  W.comp = composer();
  W.el = h("section", { className: "wallbox", ariaLabel: "화이트보드" }, W.port, W.top, side, W.tools, W.comp);
  gestures(W.port);
  return [W.el];
}
// 화면에 붙은 뒤: 크기를 재고, 자리 없는 카드를 놓고, 줄을 긋는다
function wallSync() {
  if (!W.el?.isConnected) return;
  const topic = topicById(W.topic) || current();
  if (topic.id !== W.topic) { W.topic = topic.id; W.sel = ROOT; W.past = []; W.drawn = false; }
  const t = tree(), depth = id => { let n = 0; while (id !== ROOT) { id = t.up.get(id); n++; } return n; };
  if (W.sel !== ROOT && !t.up.has(W.sel)) { W.sel = ROOT; W.at = null; W.editing = false; }
  const want = new Set([ROOT, ...t.list.map(c => c.id)]);
  for (const [id, el] of W.els) if (!want.has(id)) { el.remove(); W.els.delete(id); delete W.box[id]; }
  for (const id of want) {
    const c = id === ROOT ? null : cardById(id), d = c ? depth(id) : 0;
    const key = c ? [c.title, c.photos?.length, pics(c)[0]?.length, c.likes, c.liked, Math.min(d, 2), c.sketch, c.desc ? 1 : 0].join("|") : topic.name + "|" + topic.problem;
    let el = W.els.get(id);
    if (!el) { el = h("button", { type: "button" }); el.dataset.node = id; if (c) el.dataset.id = id; W.els.set(id, el); W.world.append(el); }
    if (el.dataset.key === key) continue;
    el.dataset.key = key;
    el.className = "node d" + Math.min(d, 2) + (c && pics(c)[0] ? " pic" : "") + (c?.sketch ? " sk" : "");
    if (!c) el.replaceChildren(h("b", null, topic.name || "주제를 적어 주세요"), topic.name && topic.problem ? h("small", null, topic.problem) : "");
    else {
      el.replaceChildren(...[pics(c)[0] && h("img", { src: pics(c)[0], alt: c.title ? "" : PIC_NAME, draggable: false }), c.title && h("span", null, c.title),
        (c.likes > 0 || c.desc) && h("small", { className: "nb" }, c.likes > 0 && icon("up"), c.likes > 0 && String(c.likes), c.desc && h("i", { title: "설명 있음" }, "설명"))].filter(Boolean));
    }
  }
  for (const [id, el] of W.els) W.box[id] = { w: el.offsetWidth, h: el.offsetHeight };
  // 자리 없는 카드(파일철에서 넣은 것)
  const lost = t.list.filter(c => c.x === undefined);
  if (lost.length && lost.length === t.list.length) tidy(t);
  else { const wait = new Set(lost.map(c => c.id)); for (const id of under(ROOT, t)) if (wait.has(id)) place(cardById(id), t); }
  if (lost.length) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }
  if (!W.drawn) { W.drawn = true; const v = W.views[W.topic]; if (v) { W.view = v; } else fit(true); }
  W.undoBtn.disabled = !W.past.length;
  drawTop(); layout(t); drawTarget();
}
function layout(t = tree()) {
  const on = trailOf(W.sel, t), ns = "http://www.w3.org/2000/svg", lines = [];
  const curve = (a, b, cls) => {
    const p = document.createElementNS(ns, "path"), flat = Math.abs(b.x - a.x) > Math.abs(b.y - a.y) * .6, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    p.setAttribute("d", flat ? `M${a.x} ${a.y}C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}` : `M${a.x} ${a.y}C${a.x} ${my} ${b.x} ${my} ${b.x} ${b.y}`);
    p.setAttribute("class", cls); return p;
  };
  for (const [id, el] of W.els) {
    const p = pos(id); if (!p) continue;
    el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%)`;
    el.classList.toggle("sel", id === W.sel);
    el.ariaPressed = String(id === W.sel);
    if (id !== ROOT) lines.push(curve(pos(t.up.get(id)), p, on.has(id) ? "on" : ""));
  }
  lines.sort((a, b) => (a.getAttribute("class") > b.getAttribute("class") ? 1 : -1));
  if (W.at) lines.push(curve(pos(W.sel), W.at, "ghost"));
  W.svg.replaceChildren(...lines);
  camera();
}
function camera() {
  const { x, y, k } = W.view;
  W.views[W.topic] = W.view;
  W.world.style.transform = `translate(${x}px,${y}px) scale(${k})`;
  const dot = 24 * k * (k < .25 ? 4 : k < .5 ? 2 : 1);
  W.port.style.backgroundSize = dot + "px " + dot + "px"; W.port.style.backgroundPosition = x + "px " + y + "px";
  placeTools();
}
const portSize = () => ({ w: W.port.clientWidth, h: W.port.clientHeight, top: 64, foot: W.comp.offsetHeight + 12 });
function fit(first) {
  const s = portSize(), list = [...W.els.keys()].filter(id => pos(id)?.x !== undefined);
  let x1 = 1e9, x2 = -1e9, y1 = 1e9, y2 = -1e9;
  for (const id of list) { const p = pos(id), b = size(id); x1 = Math.min(x1, p.x - b.w / 2); x2 = Math.max(x2, p.x + b.w / 2); y1 = Math.min(y1, p.y - b.h / 2); y2 = Math.max(y2, p.y + b.h / 2); }
  const H = s.h - s.top - s.foot, k = Math.min(1, (s.w - 32) / (x2 - x1), (H - 24) / (y2 - y1));
  // 처음 열 때 글자가 너무 작아지면 다 담지 않고 주제를 가운데 둔다
  if (first && k < .45) { W.view = { k: .6, x: s.w / 2, y: s.top + H / 2 }; }
  else { const z = Math.max(.12, k); W.view = { k: z, x: s.w / 2 - (x1 + x2) / 2 * z, y: s.top + H / 2 - (y1 + y2) / 2 * z }; }
  if (!first) camera();
}
function zoomBy(f, cx = W.port.clientWidth / 2, cy = W.port.clientHeight / 2) {
  const v = W.view, k = Math.min(2.5, Math.max(.12, v.k * f)), r = k / v.k;
  W.view = { k, x: cx - (cx - v.x) * r, y: cy - (cy - v.y) * r };
  camera();
}
// 휴대폰에서 작게 보일 때 누르면 읽을 수 있는 크기로 다가간다
function closer(id) { const s = portSize(), p = pos(id), k = .85; W.view = { k, x: s.w / 2 - p.x * k, y: s.top + (s.h - s.top - s.foot) / 2 - p.y * k }; }
// 가려진 아이디어를 보이는 곳으로 살짝 민다
function reveal(id) {
  const s = portSize(), p = pos(id), b = size(id), v = W.view, m = 16;
  const L = v.x + (p.x - b.w / 2) * v.k, R = v.x + (p.x + b.w / 2) * v.k, T = v.y + (p.y - b.h / 2) * v.k, B = v.y + (p.y + b.h / 2) * v.k;
  let dx = 0, dy = 0;
  if (R > s.w - m) dx = s.w - m - R; if (L + dx < m) dx = m - L;
  if (B > s.h - s.foot - m) dy = s.h - s.foot - m - B; if (T + dy < s.top) dy = s.top - T;
  if (dx || dy) { W.view = { ...v, x: v.x + dx, y: v.y + dy }; camera(); }
}

/* ---------- 고르기 ---------- */
function select(id, focus) {
  if (W.sel !== id) { W.at = null; if (W.editing) stopEdit(); }
  W.sel = id; layout(); drawTarget();
  if (focus && matchMedia("(pointer:fine)").matches) W.input.focus({ preventScroll: true });
}
function drawTop() {
  const list = S.topics, sel = h("select", { ariaLabel: "주제 고르기", onchange: e => {
    if (e.target.value === "+") { e.target.value = W.topic; go("#topic"); return; }
    W.topic = e.target.value; W.sel = ROOT; W.at = null; W.past = []; W.drawn = false; stopEdit(); wallSync();
  } }, [...list].reverse().map(t => h("option", { value: t.id, textContent: t.month + " · " + topicTitle(t), selected: t.id === W.topic })), h("option", { value: "+", textContent: "＋ 새 주제" }));
  W.top.replaceChildren(sel, h("small", null, wallCards().length + "개"));
}
function placeTools() {
  const c = W.sel !== ROOT && cardById(W.sel), el = W.tools;
  if (!c || W.busy) { el.hidden = true; if (W.handle) W.handle.hidden = true; return; }
  if (el.dataset.key !== c.id + c.liked + c.likes) {
    el.dataset.key = c.id + c.liked + c.likes;
    const b = (text, onclick, cls) => h("button", { type: "button", className: cls || "", textContent: text, onclick });
    el.replaceChildren(...[
      h("button", { type: "button", ariaPressed: String(!!c.liked), ariaLabel: "좋아요 " + (c.likes || 0), onclick: () => wallDo(() => { const x = cardById(c.id); x.liked = !x.liked; x.likes = Math.max(0, (x.likes || 0) + (x.liked ? 1 : -1)); }) }, icon("up"), c.likes ? String(c.likes) : ""),
      c.mine && b("고치기", startEdit), b("자세히", () => go("#card/" + c.id)), c.mine && b("지우기", () => dropCard(c.id))].filter(Boolean));
  }
  if (!W.handle) { W.handle = h("button", { type: "button", className: "handle", ariaLabel: "여기서 이어 가기", title: "끌어서 이어 가기" }); }
  if (W.handle.parentNode !== W.port) { W.handle.replaceChildren(icon("plus")); W.port.append(W.handle); }
  el.hidden = W.handle.hidden = false;
  const v = W.view, b = size(c.id), s = portSize(), side = c.x < 0 ? -1 : 1, x = v.x + c.x * v.k, y = v.y + c.y * v.k;
  W.handle.style.transform = `translate(${x + side * (b.w / 2 * v.k + 22) - 22}px,${y - 22}px)`;
  const w = el.offsetWidth, up = y - b.h / 2 * v.k - 56, ty = up > 60 ? up : y + b.h / 2 * v.k + 10;
  el.style.transform = `translate(${Math.min(s.w - w - 8, Math.max(8, x - w / 2))}px,${ty}px)`;
  const out = x < -40 || x > s.w + 40 || y < 0 || y > s.h - s.foot;
  if (out) el.hidden = W.handle.hidden = true;
}
function dropCard(id) {
  const n = tree().kids.get(id)?.length || 0, up = tree().up.get(id);
  W.sel = up;
  if (wallDo(() => { S.cards = S.cards.filter(c => c.id !== id).map(c => c.parent === id ? { ...c, parent: up } : c); }))
    toast(n ? "지웠어요. 이어진 " + n + "개는 앞 생각에 붙였어요." : "지웠어요", wallUndo);
}

/* ---------- 아래 입력칸 ---------- */
function composer() {
  W.input = h("input", { className: "wline", maxLength: 40, ariaLabel: "떠오른 생각", enterKeyHint: "send", autocomplete: "off" });
  W.nick = h("input", { className: "wnick", maxLength: 20, ariaLabel: "보드 닉네임", placeholder: "닉네임 (처음 한 번만)" });
  W.target = h("div", { className: "wto" });
  W.send = h("button", { type: "button", className: "send", onclick: sendLine });
  W.file = h("input", { type: "file", accept: "image/*", hidden: true, ariaLabel: "보드 사진", onchange: e => { const f = e.target.files[0]; e.target.value = ""; if (f) addPhoto(f); } });
  const enter = e => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter") { e.preventDefault(); sendLine(); }
    if (e.key === "Escape") { e.stopPropagation(); if (W.editing) stopEdit(); else if (W.at) { W.at = null; layout(); drawTarget(); } else select(ROOT); }
    if (e.key === "Delete" && !W.input.value && !W.editing && cardById(W.sel)?.mine) { e.preventDefault(); dropCard(W.sel); }
    if (e.key === "z" && (e.ctrlKey || e.metaKey) && !W.input.value) { e.preventDefault(); wallUndo(); }
  };
  W.input.onkeydown = W.nick.onkeydown = enter;
  W.input.onpaste = e => { const f = [...e.clipboardData.files].find(f => f.type.startsWith("image/")); if (f) { e.preventDefault(); addPhoto(f); } };
  return h("div", { className: "wcomp" }, W.target, W.nick, h("div", { className: "wrow" },
    wbtn("pen", "그려서 넣기", openPad), wbtn("pic", "사진 넣기", () => W.file.click()), W.file, W.input, W.send));
}
function drawTarget() {
  const c = cardById(W.sel), topic = topicById(W.topic);
  W.nick.hidden = !!S.nick;
  W.comp.classList.toggle("edit", W.editing);
  W.send.textContent = W.editing ? "저장" : "넣기";
  if (W.editing) W.target.replaceChildren(h("span", null, c ? "글 고치는 중" : "주제 고치는 중"), h("button", { type: "button", textContent: "취소", onclick: stopEdit }));
  else if (c) W.target.replaceChildren(h("span", null, h("b", null, "‘" + cardName(c) + "’"), "에 이어서"), h("button", { type: "button", textContent: "주제로", ariaLabel: "주제에서 시작하기", onclick: () => select(ROOT) }));
  else W.target.replaceChildren(h("span", null, h("b", null, "‘" + topicTitle(topic) + "’"), "에서 시작"), h("button", { type: "button", textContent: topic.name ? "주제 고치기" : "주제 적기", onclick: startEdit }));
  W.input.placeholder = W.editing ? (c ? "한 줄" : "예: 아령") : c ? "어떻게 하면 될까?" : topic.name ? "어떤 문제가 있을까?" : "다뤄 보고 싶은 것";
}
function startEdit() { W.editing = true; W.at = null; const c = cardById(W.sel); W.input.value = c ? c.title : topicById(W.topic).name; layout(); drawTarget(); W.input.focus({ preventScroll: true }); }
function stopEdit() { if (!W.editing) return; W.editing = false; W.input.value = ""; drawTarget(); }
function sendLine() {
  const text = W.input.value.trim(), c = cardById(W.sel);
  if (W.editing) {
    if (!text && !(c && pics(c).length)) { toast("한 줄을 적어 주세요."); W.input.focus(); return; }
    W.editing = false;
    if (wallDo(() => { if (c) cardById(c.id).title = text; else topicById(W.topic).name = text; }, "고쳤어요")) { W.input.value = ""; drawTarget(); }
    else W.editing = true;
    return;
  }
  if (!text) { toast("한 줄을 적거나 그려 주세요."); W.input.focus(); return; }
  if (addCard({ title: text })) { W.input.value = ""; W.input.focus({ preventScroll: true }); }
}
function addCard(more, nickInput = W.nick) {
  const name = S.nick || nickInput.value.trim();
  if (!name) { toast("처음 한 번만 닉네임을 적어 주세요."); nickInput.focus(); return false; }
  const at = W.at, card = { id: uid("c"), topic: W.topic, parent: W.sel, title: "", desc: "", big: "", small: "", photos: [], by: name, date: today(), likes: 0, mine: true, ...more };
  const from = cardById(W.sel);
  if (from) { card.big = from.big; card.small = from.small; } // 분류는 이어받는다
  if (at) { card.x = Math.round(at.x); card.y = Math.round(at.y); }
  W.at = null;
  if (!wallDo(() => { S.nick = name; S.cards.unshift(card); })) { W.at = at; return false; }
  const el = W.els.get(card.id);
  el.classList.add("new"); setTimeout(() => el.classList.remove("new"), 1600);
  reveal(card.id);
  return card;
}
async function addPhoto(file) {
  let src; try { src = await shrink(file); } catch { toast("열 수 없는 그림이에요. 다른 그림을 골라 주세요."); return; }
  const text = W.editing ? "" : W.input.value.trim();
  if (addCard({ title: text, photos: [src] }) && !W.editing) W.input.value = "";
}

/* ---------- 손: 밀기, 두 손가락 확대, 옮기기, 이어 가기 ---------- */
function gestures(port) {
  const pts = new Map(); let act = null, pinch = null;
  const at = e => { const r = port.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const world = p => ({ x: (p.x - W.view.x) / W.view.k, y: (p.y - W.view.y) / W.view.k });
  const cancel = () => {
    if (act?.start) for (const [id, p] of act.start) Object.assign(cardById(id), p);
    if (act?.kind === "branch") W.at = null;
    clearDrop(); W.busy = false; act = null;
  };
  const clearDrop = () => port.querySelectorAll(".drop").forEach(e => e.classList.remove("drop"));
  const overNode = (e, skip) => { const el = document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest?.(".node")).find(x => x && port.contains(x) && !skip.has(x.dataset.node)); return el || null; };
  port.addEventListener("pointerdown", e => {
    if (e.button > 1) return;
    const p = at(e); pts.set(e.pointerId, p);
    if (pts.size === 2) { cancel(); layout(); const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; return; }
    if (pts.size > 2) return;
    try { port.setPointerCapture(e.pointerId); } catch {}
    const n = e.target.closest(".node"), hd = e.target.closest(".handle"), id = n?.dataset.node;
    // 손가락은 고른 것만 옮긴다(화면을 밀다가 잘못 옮기지 않게). 마우스는 바로 옮긴다
    const canMove = n && id !== ROOT && e.button === 0 && (e.pointerType !== "touch" || id === W.sel);
    act = { id, p0: p, v0: W.view, moved: false, touch: e.pointerType === "touch", kind: hd ? "branch" : canMove ? "move" : "pan" };
  });
  port.addEventListener("pointermove", e => {
    if (!pts.has(e.pointerId)) return;
    const p = at(e); pts.set(e.pointerId, p);
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
      W.view = { ...W.view, x: W.view.x + x - pinch.x, y: W.view.y + y - pinch.y };
      zoomBy(d / (pinch.d || 1), x, y); pinch = { d, x, y }; return;
    }
    if (!act) return;
    const dx = p.x - act.p0.x, dy = p.y - act.p0.y;
    if (!act.moved) {
      if (Math.hypot(dx, dy) < (act.touch ? 9 : 4)) return;
      act.moved = true;
      if (act.kind === "move") { act.ids = under(act.id, tree()); act.start = act.ids.map(id => [id, { x: cardById(id).x, y: cardById(id).y }]); act.back = { cards: S.cards.map(c => ({ ...c })), topics: JSON.stringify(S.topics) }; W.busy = true; }
      if (act.kind === "branch") W.busy = true;
    }
    if (act.kind === "pan") { W.view = { ...act.v0, x: act.v0.x + dx, y: act.v0.y + dy }; camera(); }
    else if (act.kind === "branch") { W.at = world(p); layout(); }
    else {
      for (const [id, s] of act.start) { const c = cardById(id); c.x = Math.round(s.x + dx / W.view.k); c.y = Math.round(s.y + dy / W.view.k); }
      clearDrop(); act.over = overNode(e, new Set(act.ids)); act.over?.classList.add("drop");
      layout();
    }
  });
  const end = e => {
    if (!pts.delete(e.pointerId)) return;
    if (pinch) { if (pts.size < 2) pinch = null; act = null; return; }
    if (!act) return;
    if (e.type === "pointercancel") { cancel(); layout(); return; }
    const a = act; act = null; W.busy = false; clearDrop();
    if (a.kind === "branch") {
      if (a.moved) layout(); else W.at = null;
      drawTarget(); W.input.focus({ preventScroll: true }); return;
    }
    if (!a.moved) { if (a.id !== undefined) { if (a.touch && W.view.k < .6) closer(a.id); select(a.id, true); } else { stopEdit(); W.input.blur(); select(ROOT); } return; }
    if (a.kind !== "move") return;
    const c = cardById(a.id), to = a.over?.dataset.node, joined = to !== undefined && to !== tree().up.get(a.id);
    if (to !== undefined) { // 다른 생각 위에 놓으면 거기에 잇고, 이미 이어진 것이면 제자리로
      for (const [id, s] of a.start) Object.assign(cardById(id), s);
      if (joined) {
        const old = { x: c.x, y: c.y }; c.parent = to; delete c.x; delete c.y;
        const t = tree(); place(c, t);
        for (const id of a.ids.slice(1)) { const k = cardById(id); k.x += c.x - old.x; k.y += c.y - old.y; }
      } else { layout(); return; }
    }
    W.past.push(a.back);
    if (!save()) { S.cards = W.past.pop().cards; toast("저장 공간이 부족해요."); } else if (joined) toast("‘" + (to === ROOT ? topicTitle(topicById(W.topic)) : cardName(cardById(to))) + "’에 이었어요", wallUndo);
    painted.ver = ver; W.sel = a.id; wallSync();
  };
  port.addEventListener("pointerup", end); port.addEventListener("pointercancel", end);
  port.addEventListener("click", e => { if (e.detail === 0) { const n = e.target.closest(".node"); if (n) select(n.dataset.node, true); else if (e.target.closest(".handle")) W.input.focus(); } }); // 키보드
  port.addEventListener("wheel", e => { e.preventDefault(); const p = at(e); if (e.shiftKey) { W.view = { ...W.view, x: W.view.x - (e.deltaX || e.deltaY) }; camera(); } else zoomBy(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? .01 : .0025)), p.x, p.y); }, { passive: false });
  port.addEventListener("dragover", e => e.preventDefault());
  port.addEventListener("drop", e => { e.preventDefault(); const f = [...e.dataTransfer.files].find(f => f.type.startsWith("image/")); if (f) { const n = overNode(e, new Set()); if (n) select(n.dataset.node); else W.at = world(at(e)); addPhoto(f); } });
}

/* ---------- 그려서 넣기 ---------- */
const PAD = { strokes: [], pen: { w: 5, c: "#111" } };
function openPad() {
  if (W.editing) stopEdit();
  let d = $("#pad");
  if (!d) { d = h("dialog", { id: "pad", ariaLabel: "그려서 넣기" }); document.body.append(d); }
  const cv = h("canvas", { width: 800, height: 600, ariaLabel: "그림 그리는 곳" }), g = cv.getContext("2d");
  g.lineCap = g.lineJoin = "round";
  const one = s => {
    g.strokeStyle = g.fillStyle = s.c; g.lineWidth = s.w; g.beginPath();
    const p = s.p; g.moveTo(...p[0]);
    if (p.length === 1) { g.arc(...p[0], s.w / 2, 0, 7); g.fill(); return; }
    for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(...p[i], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
    g.lineTo(...p[p.length - 1]); g.stroke();
  };
  const paint = () => { g.fillStyle = "#fff"; g.fillRect(0, 0, 800, 600); PAD.strokes.forEach(one); back.disabled = !PAD.strokes.length; done.disabled = !PAD.strokes.some(s => s.c !== "#fff"); };
  let now = null, pid = null;
  const xy = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 800, (e.clientY - r.top) / r.height * 600]; };
  cv.onpointerdown = e => { if (now || e.button) return; e.preventDefault(); pid = e.pointerId; try { cv.setPointerCapture(pid); } catch {} now = { ...PAD.pen, p: [xy(e)] }; PAD.strokes.push(now); paint(); };
  cv.onpointermove = e => { if (!now || e.pointerId !== pid) return; const more = e.getCoalescedEvents?.() || []; for (const m of more.length ? more : [e]) now.p.push(xy(m)); paint(); };
  cv.onpointerup = cv.onpointercancel = e => { if (e.pointerId === pid) now = null; };
  const back = wbtn("undo", "한 획 되돌리기", () => { PAD.strokes.pop(); paint(); });
  const pens = [["얇게", { w: 5, c: "#111" }], ["굵게", { w: 14, c: "#111" }], ["주황", { w: 9, c: "#ff4b1f" }], ["지우개", { w: 44, c: "#fff" }]];
  const bar = h("div", { className: "pens", role: "group", ariaLabel: "펜" });
  const drawBar = () => bar.replaceChildren(...pens.map(([t, p]) => h("button", { type: "button", textContent: t, ariaPressed: String(p.w === PAD.pen.w), onclick: () => { PAD.pen = p; drawBar(); } })), back);
  const line = h("input", { maxLength: 40, ariaLabel: "그림 한 줄 설명", placeholder: "한 줄 설명 (없어도 돼요)", value: W.input.value });
  const nick = S.nick ? null : h("input", { maxLength: 20, ariaLabel: "그림 닉네임", placeholder: "닉네임 (처음 한 번만)", value: W.nick.value });
  const close = () => { document.body.append($("#toast")); d.close(); };
  const done = h("button", { type: "button", className: "go", textContent: "보드에 붙이기", onclick: () => {
    if (!addCard({ title: line.value.trim(), photos: [cropped(cv)], sketch: true }, nick || W.nick)) { d.append($("#toast")); return; }
    PAD.strokes = []; W.input.value = ""; close();
  } });
  const c = cardById(W.sel);
  d.replaceChildren(h("div", { className: "padtop" }, h("b", null, c ? "‘" + cardName(c) + "’에 이어서" : "그려서 넣기"), h("button", { type: "button", textContent: "닫기", onclick: close })), bar, cv, h("div", { className: "padfoot" }, nick, line, done));
  d.oncancel = e => { if (e.target === d) { e.preventDefault(); close(); } };
  drawBar(); paint(); d.showModal();
}
// 그린 부분만 잘라 작은 그림으로
function cropped(cv) {
  const px = cv.getContext("2d").getImageData(0, 0, 800, 600).data; let x1 = 800, x2 = 0, y1 = 600, y2 = 0;
  for (let y = 0; y < 600; y += 2) for (let x = 0; x < 800; x += 2) if (px[(y * 800 + x) * 4 + 1] < 245) { if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y; }
  if (x2 < x1) { x1 = y1 = 0; x2 = 800; y2 = 600; }
  const m = 20, w = x2 - x1 + m * 2, H = y2 - y1 + m * 2, r = Math.min(1, 480 / Math.max(w, H)), o = h("canvas", { width: Math.round(w * r), height: Math.round(H * r) }), g = o.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, o.width, o.height); g.drawImage(cv, x1 - m, y1 - m, w, H, 0, 0, o.width, o.height);
  return o.toDataURL("image/png");
}
