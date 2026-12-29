"use strict";
// 디자인백띵킹 — 시험판. 데이터는 이 기기(localStorage)에만 저장된다.
const DEMO = new URLSearchParams(location.search).has("demo"); // ?demo = 보기용 예시. 내 데이터와 따로 저장
const KEY = DEMO ? "backthinking-demo2" : "backthinking-v2", OLD = "backthinking-v1", DRAFT = "backthinking-draft", SEEN = "backthinking-seen";
const COLORS = ["#c93d12", "#3b5bff", "#087a55", "#8a3fc4", "#8f6200"];
const MAX_PICS = 3;
const PHASES = [["도착·조 편성", 10], ["소개·규칙", 15], ["겪기", 20], ["문제 정하기", 10], ["아이디어", 20], ["투표·발표", 10], ["마무리", 5]];

const $ = s => document.querySelector(s);
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  if (props) Object.assign(e, props);
  e.append(...kids.flat(3).filter(k => k !== null && k !== undefined && k !== false && k !== ""));
  return e;
}
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const enc = encodeURIComponent;

/* ---------- 저장 ---------- */
function fresh() {
  return { nick: "", hintOff: false, current: "t1", topics: [{ id: "t1", month: "3월", name: "", problem: "", cats: {} }], cards: [] };
}
function migrate(old) {
  const s = fresh();
  s.nick = old.nick || "";
  s.cards = (old.cards || []).filter(c => !c.example).map(c => ({
    ...c, topic: "t1", photos: c.photos || (c.photo ? [c.photo] : []), likes: c.votes || 0, liked: !!c.voted
  }));
  for (const [b, subs] of Object.entries(old.cats || {}))
    if (s.cards.some(c => c.big === b) || !["눈", "다른 감각", "사람"].includes(b)) s.topics[0].cats[b] = subs;
  return s;
}
const valid = s => s && Array.isArray(s.topics) && s.topics.length && Array.isArray(s.cards);
function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw) { const s = JSON.parse(raw); if (valid(s)) return s; throw new Error("shape"); }
    const old = !DEMO && localStorage.getItem(OLD);
    if (old) return migrate(JSON.parse(old));
  } catch {
    // 깨진 데이터는 지우지 않고 옆에 보관
    try { if (raw) localStorage.setItem(KEY + "-broken", raw); } catch {}
  }
  return fresh();
}
let S = load(), ver = 0; // ver: 데이터가 바뀔 때마다 +1. 그대로면 보드를 다시 그리지 않는다
function save() {
  ver++;
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch { return false; }
}
// 바꾸기 + 저장 + (선택) 되돌리기
function mutate(fn, message, undoable) {
  const before = JSON.stringify(S);
  fn();
  if (!save()) { S = JSON.parse(before); ver++; toast("저장 공간이 부족해요. 그림이 있는 카드를 줄여 주세요."); render(); return false; }
  if (message) toast(message, undoable && (() => { S = JSON.parse(before); save(); render(); }));
  return true;
}

let toastTimer;
function toast(text, act, label = "되돌리기") {
  clearTimeout(toastTimer);
  const t = $("#toast"), sheet = $("#sheet");
  (sheet.open ? sheet : document.body).append(t); // 꺼낸 카드 위에서도 보이게
  t.replaceChildren(h("span", null, text), act && h("button", { textContent: label, onclick: () => { t.hidden = true; act(); } }) || "");
  t.hidden = false;
  requestAnimationFrame(() => {
    const bar = [...document.querySelectorAll(sheet.open ? ".sheet-foot" : ".quick, .wcomp, .bar nav")].filter(e => e.offsetParent !== null || getComputedStyle(e).position === "fixed" && e.offsetHeight).map(e => e.getBoundingClientRect().top).filter(y => y > innerHeight / 3);
    t.style.bottom = bar.length ? innerHeight - Math.min(...bar) + 8 + "px" : "";
  });
  toastTimer = setTimeout(() => { t.hidden = true; }, act ? 7000 : 3000);
}

/* ---------- 도우미 ---------- */
let q = "", sort = "new", pick = null, quick = "", viewing = null;
const topicById = id => S.topics.find(t => t.id === id);
const current = () => topicById(S.current) || S.topics[S.topics.length - 1];
const cardById = id => S.cards.find(c => c.id === id);
const kids = id => S.cards.filter(c => c.parent === id);
const pics = c => c.photos || [];
const path = c => c.big ? c.big + (c.small ? " › " + c.small : "") : "분류 안 됨";
const color = (t, big) => big ? COLORS[Math.max(0, Object.keys(t.cats).indexOf(big)) % COLORS.length] : "#6b665a";
const topicTitle = t => t.name || "주제 미정";
const ICONS = {
  clip: "M6 4h12v16l-6-4.5L6 20z",
  up: "M7 11v9H3.5v-9zM7 11l4-7.5c1.7 0 2.5 1.2 2.2 2.7L12.6 9.5H19c1.2 0 2 1 1.7 2.2l-1.6 6.8c-.2.9-1 1.5-1.9 1.5H7",
  prev: "M14.5 5.5 8 12l6.5 6.5", next: "M9.5 5.5 16 12l-6.5 6.5", close: "M6 6l12 12M18 6 6 18", pic: "M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9h.01"
};
function icon(name) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  e.setAttribute("viewBox", "0 0 24 24"); e.setAttribute("class", "ic"); e.setAttribute("aria-hidden", "true");
  p.setAttribute("d", ICONS[name]); e.append(p);
  return e;
}
const byline = c => [c.by, kids(c.id).length ? "발전 " + kids(c.id).length : ""].filter(Boolean).join(" · ");

// 담기·좋아요는 그 카드의 버튼만 바꾼다 (사진이 깜빡이지 않게)
function patch(c, cls) {
  const inSheet = $("#sheet").contains(document.activeElement);
  for (const el of document.querySelectorAll('[data-id="' + c.id + '"] .acts')) el.replaceWith(acts(c));
  if ($("#sheet").open && location.hash === "#card/" + c.id) $(".sheet-acts").replaceWith(sheetActs(c));
  painted.ver = ver;
  (inSheet ? $(".sheet-acts ." + cls) : $('#app [data-id="' + c.id + '"] .' + cls))?.focus({ preventScroll: true });
}
function like(c) { if (mutate(() => { c.liked = !c.liked; c.likes = Math.max(0, (c.likes || 0) + (c.liked ? 1 : -1)); })) patch(c, "vote"); }
function keep(c) {
  if (!mutate(() => { c.saved = !c.saved; }, c.saved ? "담은 것에서 뺐어요" : "담았어요")) return;
  if (painted.hash === "#saved") render(); else patch(c, "keep");
}
function move(id, big, small) {
  const c = cardById(id);
  if (!c || (c.big === big && c.small === small)) return;
  mutate(() => { c.big = big; c.small = small; }, "옮겼어요", true);
  render();
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("복사했어요. 낸 사람에게 보내 주세요."); }
  catch { toast("복사가 안 돼요. 길게 눌러 직접 복사해 주세요."); }
}
function zoom(src) {
  const d = $("#zoom");
  d.replaceChildren(h("img", { src, alt: "크게 본 그림" }), h("button", { textContent: "닫기", onclick: () => d.close() }));
  d.showModal();
}

/* ---------- 처음 한 번만 나오는 움직임 ---------- */
// 파일철 열기(open), 카드 꺼내기(pull), 넣기(put): 기기마다 각각 한 번. 다음부터는 바로 바뀐다.
let seen = {};
try { seen = JSON.parse(localStorage.getItem(SEEN)) || {}; } catch {}
const calm = matchMedia("(prefers-reduced-motion: reduce)");
function firstTime(what) {
  if (seen[what]) return false;
  seen[what] = 1;
  try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch {}
  return !calm.matches;
}
function flap(t) {
  const el = h("div", { className: "flap", ariaHidden: "true" }, h("div", { className: "label" }, h("b", null, "디자인백띵킹"), h("span", null, t.month + " · " + topicTitle(t))));
  el.onanimationend = () => el.remove();
  setTimeout(() => el.remove(), 2000); // 움직임이 막힌 기기에서도 남지 않게
  return el;
}

/* ---------- 카드 ---------- */
function acts(c) {
  return h("div", { className: "acts" },
    h("small", null, byline(c)),
    h("button", { className: "keep", ariaPressed: String(!!c.saved), ariaLabel: c.saved ? "담은 카드. 빼기" : "담기", title: "담기", onclick: () => keep(c) }, icon("clip")),
    h("button", { className: "vote", ariaPressed: String(!!c.liked), ariaLabel: "좋아요 " + (c.likes || 0), title: "좋아요", onclick: () => like(c) }, icon("up"), c.likes ? String(c.likes) : ""));
}
function note(c) {
  const t = topicById(c.topic), p = pics(c);
  const el = h("article", { className: p[0] ? "note-card has-pic" : "note-card", draggable: matchMedia("(pointer:fine)").matches },
    h("button", { className: "open", onclick: () => $("#sheet").open ? swap("#card/" + c.id) : go("#card/" + c.id) },
      p[0] && h("span", { className: "print" }, h("img", { src: p[0], alt: "", loading: "lazy", decoding: "async" })),
      h("span", { className: "face" }, h("span", { className: "line1" }, cardName(c)),
        (c.ref || p.length > 1) && h("small", { className: "tag" }, [c.ref ? "참고 이미지" : "", p.length > 1 ? "그림 " + p.length + "장" : ""].filter(Boolean).join(" · ")))),
    acts(c));
  el.dataset.id = c.id;
  el.style.setProperty("--c", color(t, c.big));
  el.ondragstart = e => e.dataTransfer.setData("text/plain", c.id);
  return el;
}
function dropZone(el, big, small) {
  el.ondragover = e => e.preventDefault();
  el.ondrop = e => { e.preventDefault(); e.stopPropagation(); move(e.dataTransfer.getData("text/plain"), big, small); };
  return el;
}

/* ---------- 보드 ---------- */
function boardView(topicId) {
  const t = topicById(topicId) || current();
  if (viewing !== t.id) { viewing = t.id; pick = null; q = ""; }
  const isNow = t.id === current().id;
  const all = S.cards.filter(c => c.topic === t.id);
  const names = [...Object.keys(t.cats), ""];
  if (pick !== null && !names.includes(pick)) pick = null;
  const board = h("div", { className: "board" });
  const hasCats = Object.keys(t.cats).length > 0;

  const draw = () => {
    const needle = q.trim().toLowerCase();
    const found = all.filter(c => [c.title, c.desc, c.by, path(c)].join(" ").toLowerCase().includes(needle));
    if (sort === "like") found.sort((a, b) => (b.likes || 0) - (a.likes || 0));
    if (!all.length) {
      board.className = "board one";
      board.replaceChildren(h("div", { className: "empty" }, h("p", null, t.name ? "아직 아이디어가 없어요." : "아직 주제 후보가 없어요."),
        h("p", null, "한 줄이면 충분해요. 첫 장을 넣어 보세요."),
        h("button", { className: "go", textContent: "첫 카드 넣기", onclick: startAdd }),
        !DEMO && h("a", { className: "go line", href: "?demo", textContent: "예시 파일철 구경하기" })));
      return;
    }
    const shown = names.filter(b => {
      const n = found.filter(c => c.big === b).length;
      if (needle) return n > 0;
      if (pick !== null) return b === pick;
      return b !== "" || n > 0 || !hasCats;
    });
    board.className = "board" + (shown.length === 1 ? " one" : "");
    board.replaceChildren(...shown.map(b => {
      const mine = found.filter(c => c.big === b), subs = b ? t.cats[b] : [];
      return dropZone(h("section", { className: "col" },
        (hasCats || b) && h("h2", { style: "--c:" + color(t, b) }, b || "분류 안 됨", h("small", null, mine.length + "장")),
        (l => l.length > 0 && h("div", { className: "cards" }, l.map(note)))(mine.filter(c => !subs.includes(c.small))),
        subs.map(x => {
          const list = mine.filter(c => c.small === x);
          return (list.length || !needle) && dropZone(h("div", { className: "group" }, h("h3", null, x),
            h("div", { className: "cards" }, list.map(note)),
            !list.length && h("button", { className: "dashed", textContent: "＋ 첫 아이디어", onclick: () => go("#new/" + enc(b) + "/" + enc(x)) })), b, x);
        })), b, "");
    }));
    if (needle && !shown.length) board.replaceChildren(h("p", { className: "empty" }, "‘" + q + "’에 맞는 아이디어가 없어요."));
  };
  draw();

  const chip = (text, v) => {
    const el = h("button", { className: "chip", ariaPressed: String(pick === v), onclick: () => {
      pick = v; q = ""; render();
      const top = $(".tabs").parentElement.offsetTop; // 아래쪽에서 탭을 바꾸면 그 분류의 첫 장부터
      if (scrollY > top) scrollTo(0, top);
    } }, text, " ", h("small", null, String(v === null ? all.length : count(v))));
    el.style.setProperty("--c", v ? color(t, v) : "#3a352c");
    return v === null ? el : dropZone(el, v, "");
  };
  const count = b => all.filter(c => c.big === b).length;
  const sheetColor = pick ? color(t, pick) : "#3a352c";
  return [
    !isNow && h("button", { className: "back", textContent: "‹ 주제 목록", onclick: () => go("#topics") }),
    h("section", { className: "folder" },
      h("header", { className: t.name ? "hero named" : "hero" },
        h("div", { className: "over" }, t.month + (isNow ? "의 주제 · " : " 지난 주제 · ") + topicTitle(t)),
        h("div", { className: "front" },
          h("h1", null, t.name ? t.problem || t.name : "이번 달 주제를 정하는 중이에요"),
          h("p", null, t.name ? "풀 방법이 떠오르면 한 줄만 넣어 주세요. 그림이 없어도, 엉뚱해도 괜찮아요." : "다뤄 보고 싶은 문제를 한 줄로 넣어 주세요. 마음에 드는 카드를 꺼내면 주제로 정할 수 있어요."))),
      h("div", { className: "leaf" + (hasCats ? "" : " plain"), style: "--c:" + sheetColor },
        hasCats && h("div", { className: "chips tabs", role: "group", ariaLabel: "분류" }, chip("전체", null), names.map(b => chip(b || "분류 안 됨", b))),
        h("div", { className: "paper" },
          !S.hintOff && h("div", { className: "hint" },
            h("ol", null, h("li", null, "‘카드 넣기’로 한 줄 넣기"), h("li", null, "카드를 눌러 꺼내 보고 발전시키기"), h("li", null, "과제에 쓸 만하면 담아 두기")),
            h("button", { textContent: "알겠어요", onclick: () => { mutate(() => { S.hintOff = true; }); render(); } })),
          all.length > 5 && h("div", { className: "tools" },
            h("input", { type: "search", placeholder: "카드 찾기", ariaLabel: "아이디어 검색", value: q, enterKeyHint: "search", oninput: e => { q = e.target.value; draw(); } }),
            h("select", { ariaLabel: "정렬", onchange: e => { sort = e.target.value; draw(); } },
              h("option", { value: "new", textContent: "최신순", selected: sort === "new" }),
              h("option", { value: "like", textContent: "좋아요순", selected: sort === "like" })),
            h("button", { className: "chip rnd", textContent: "아무거나", onclick: () => go("#card/" + all[Math.floor(Math.random() * all.length)].id) })),
          board)),
      firstTime("open") && flap(t)),
    quickBar(t)
  ];
}

// 카드 넣기: 휴대폰은 아래 메뉴의 ＋, PC는 늘 보이는 입력칸
function startAdd() {
  if (!$(".quick")) go("#");
  document.body.classList.add("adding");
  $('[aria-label="빠른 입력"]').focus({ preventScroll: true });
}
const stopAdd = () => { document.body.classList.remove("adding", "typing"); document.activeElement?.blur?.(); };
addEventListener("pointerdown", e => { if (document.body.classList.contains("adding") && !e.target.closest(".quick, #toast, .bar nav")) stopAdd(); });

function quickBar(t) {
  const input = h("input", { value: quick, maxLength: 40, ariaLabel: "빠른 입력", enterKeyHint: "send", autocomplete: "off",
    placeholder: t.name ? (pick ? "‘" + pick + "’ 아이디어 한 줄" : "떠오른 방법 한 줄") : "주제 후보 한 줄",
    oninput: e => { quick = e.target.value; } });
  const nick = S.nick ? null : h("input", { placeholder: "닉네임 (처음 한 번만)", maxLength: 20, ariaLabel: "빠른 닉네임", className: "qnick" });
  const send = () => {
    const title = input.value.trim(), name = S.nick || nick.value.trim();
    if (!title) { input.focus(); toast("한 줄을 적어 주세요."); return; }
    if (!name) { nick.focus(); toast("처음 한 번만 닉네임을 적어 주세요."); return; }
    const card = { id: uid("c"), topic: t.id, parent: "", title, desc: "", big: pick || "", small: "", photos: [], by: name, date: today(), likes: 0, mine: true };
    if (!mutate(() => { S.nick = name; S.cards.unshift(card); }, "넣었어요 → " + (card.big || (Object.keys(t.cats).length ? "분류 안 됨" : "보드")), true)) return;
    quick = ""; q = ""; render();
    $('[aria-label="빠른 입력"]').focus({ preventScroll: true });
    const added = $('[data-id="' + card.id + '"]');
    if (added) { added.classList.add("flash"); added.scrollIntoView({ block: "center" }); }
  };
  const enter = e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); send(); } };
  input.onkeydown = enter;
  if (nick) nick.onkeydown = enter;
  const more = "#new" + (pick ? "/" + enc(pick) : "");
  return h("div", { className: "quick" }, h("div", { className: "qin" }, nick,
    h("div", { className: "qrow" },
      h("button", { className: "sq shut", ariaLabel: "입력 닫기", onclick: stopAdd }, icon("close")),
      h("a", { className: "sq", href: more, ariaLabel: "그림과 함께 쓰기", title: "그림과 함께 쓰기" }, icon("pic")),
      input, h("button", { className: "send", textContent: "넣기", onclick: send }))));
}

/* ---------- 담은 것 ---------- */
function savedView() {
  const list = S.cards.filter(c => c.saved);
  return [h("section", { className: "folder" },
    h("header", { className: "hero" }, h("div", { className: "over" }, "내가 담은 것"), h("div", { className: "front" }, h("h1", null, "담은 아이디어 " + list.length + "장"))),
    h("div", { className: "leaf plain" }, h("div", { className: "paper" },
      list.length ? h("div", { className: "board one" }, h("section", { className: "col" }, h("div", { className: "cards" }, list.map(note))))
        : h("div", { className: "empty" }, h("p", null, "아직 담은 게 없어요."), h("p", null, "과제에 참고할 카드에서 책갈피 버튼을 눌러 보세요."), h("button", { className: "go", textContent: "파일철 보러 가기", onclick: () => go("#") })))))];
}

/* ---------- 꺼낸 카드 ---------- */
// 페이지를 옮기지 않고 보드 위에 한 장을 꺼낸다. 닫으면 보던 자리 그대로.
function sheetActs(c) {
  return h("div", { className: "sheet-acts" },
    h("button", { className: "keep", ariaPressed: String(!!c.saved), onclick: () => keep(c) }, icon("clip"), c.saved ? "담음" : "담기"),
    h("button", { className: "vote", ariaPressed: String(!!c.liked), ariaLabel: "좋아요 " + (c.likes || 0), onclick: () => like(c) }, icon("up"), c.likes ? String(c.likes) : "좋아요"));
}
function neighbors(id) {
  const ids = [...new Set([...document.querySelectorAll("#app [data-id]")].map(e => e.dataset.id))], i = ids.indexOf(id);
  return { i, n: ids.length, prev: i > 0 ? ids[i - 1] : null, next: i >= 0 && i < ids.length - 1 ? ids[i + 1] : null };
}
function cardView(c) {
  const t = topicById(c.topic), parent = cardById(c.parent), children = kids(c.id);
  const options = [["", ""], ...Object.entries(t.cats).flatMap(([b, subs]) => [[b, ""], ...subs.map(x => [b, x])])];
  const request = "안녕하세요! 디자인백띵킹에 올린 ‘" + cardName(c) + "’ 아이디어를 과제나 작업에 써도 될까요? 쓰게 되면 이름을 함께 적을게요.";
  return [
    pics(c).length > 0 && h("div", { className: "shots" }, pics(c).map((p, i) => h("button", { className: "shot", ariaLabel: "그림 " + (i + 1) + " 크게 보기", onclick: () => zoom(p) }, h("img", { src: p, alt: "" })))),
    h("div", { className: "body" },
      h("h1", { id: "sheet-title", tabIndex: -1 }, cardName(c)),
      h("p", { className: "meta" }, [c.by, c.date.replaceAll("-", "."), c.big ? path(c) : ""].filter(Boolean).join(" · ")),
      c.ref && h("p", { className: "meta" }, "참고 이미지 · 출처: " + c.source),
      c.desc && h("p", { className: "desc" }, c.desc),
      !t.name && h("button", { className: "go", textContent: "이걸 주제로 정하기", onclick: () => go("#topic/" + c.id) }),
      h("button", { className: t.name ? "go" : "go line", textContent: "이 아이디어 발전시키기", onclick: () => go("#add/" + c.id) }),
      !c.mine && h("button", { className: "go line", textContent: "써도 되는지 묻는 글 복사", onclick: () => copy(request) }),
      parent && [h("h2", null, "이 아이디어에서 출발했어요"), h("div", { className: "cards" }, note(parent))],
      children.length > 0 && [h("h2", null, "여기서 발전한 아이디어"), h("div", { className: "cards" }, children.map(note))],
      options.length > 1 && [h("label", { htmlFor: "mv" }, "분류 옮기기"),
        h("select", { id: "mv", ariaLabel: "옮기기", onchange: e => { const [b, x] = JSON.parse(e.target.value); move(c.id, b, x); } },
          options.map(([b, x]) => h("option", { value: JSON.stringify([b, x]), textContent: path({ big: b, small: x }), selected: c.big === b && (c.small || "") === x })))],
      c.mine && h("div", { className: "row" },
        h("button", { className: "go line", textContent: "수정", onclick: () => go("#edit/" + c.id) }),
        h("button", { className: "go line del", textContent: "삭제", onclick: () => {
          if (mutate(() => { S.cards = S.cards.filter(x => x.id !== c.id); }, "삭제했어요", true)) putBack();
        } })))
  ];
}
let sheetId = null;
function openSheet(c) {
  const d = $("#sheet"), was = d.open, same = was && sheetId === c.id, from = $('#app [data-id="' + c.id + '"]');
  const y = same ? $(".sheet-in").scrollTop : 0, { i, n, prev, next } = neighbors(c.id);
  sheetId = c.id;
  const turn = (id, name, label) => h("button", { className: "turn " + name, ariaLabel: label, disabled: !id, onclick: () => swap("#card/" + id) }, icon(name));
  const inner = h("div", { className: "sheet-in" + (pics(c).length ? " with-pic" : "") }, cardView(c));
  const keepToast = $("#toast");
  d.replaceChildren(
    h("div", { className: "sheet-top" }, h("span", { className: "at" }, i < 0 ? "" : i + 1 + " / " + n), sheetActs(c)),
    inner,
    h("div", { className: "sheet-foot" }, turn(prev, "prev", "이전 카드"), h("button", { className: "put", textContent: "다시 넣기", onclick: putBack }), turn(next, "next", "다음 카드")));
  d.style.setProperty("--c", color(topicById(c.topic), c.big));
  (was ? d : document.body).append(keepToast);
  if (!was) {
    d.getAnimations().forEach(a => a.cancel());
    d.showModal();
    if (!keepToast.hidden) d.append(keepToast);
    if (firstTime("pull")) {
      const r = from?.getBoundingClientRect(), s = d.getBoundingClientRect();
      const dx = r ? r.left + r.width / 2 - (s.left + s.width / 2) : 0, dy = r ? Math.min(innerHeight * .6, Math.max(60, r.top - s.top)) : 80;
      d.animate([{ transform: "translate(" + dx * .5 + "px," + dy + "px) scale(.9) rotate(-2deg)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 340, easing: "cubic-bezier(.23,1,.32,1)" });
    }
  }
  inner.scrollTop = y;
  if (!same) $("#sheet-title").focus({ preventScroll: true });
}
function closeSheet() {
  const d = $("#sheet");
  if (!d.open) return;
  const id = sheetId, done = () => { if (d.open && sheetId === null) { document.body.append($("#toast")); d.close(); d.replaceChildren(); } };
  sheetId = null;
  document.querySelectorAll(".last").forEach(e => e.classList.remove("last"));
  const card = $('#app [data-id="' + id + '"]');
  if (card) { card.classList.add("last"); if (!W.el?.contains(card)) card.scrollIntoView({ block: "nearest" }); }
  if (card && firstTime("put")) {
    const a = d.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(" + innerHeight * .3 + "px) scale(.94)", opacity: 0 }], { duration: 200, easing: "cubic-bezier(.23,1,.32,1)" });
    a.onfinish = a.oncancel = done;
  } else done();
  (card?.querySelector(".open") || card)?.focus({ preventScroll: true });
}

/* ---------- 올리기·수정 ---------- */
function shrink(file) {
  return new Promise((ok, no) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const r = Math.min(1, 900 / Math.max(img.width, img.height));
      const c = h("canvas", { width: Math.max(1, Math.round(img.width * r)), height: Math.max(1, Math.round(img.height * r)) });
      const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL("image/jpeg", .72));
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error("image")); };
    img.src = url;
  });
}

function formView({ old, parent, big = "", small = "" }) {
  const t = topicById(old ? old.topic : parent ? parent.topic : viewing) || current();
  const d = { big: old ? old.big : parent ? parent.big : big, small: old ? old.small : parent ? parent.small : small, photos: old ? [...pics(old)] : [] };
  const isFresh = !old && !parent;
  const msg = h("p", { className: "msg", role: "alert" });
  const title = h("input", { value: old?.title || "", maxLength: 40, ariaLabel: "한 줄 아이디어", className: "strong title", placeholder: "예: 바닥 색과 시간표 색 맞추기" });
  const desc = h("textarea", { value: old?.desc || "", maxLength: 600, ariaLabel: "설명", placeholder: "왜 그렇게 생각했는지, 어떻게 쓰는지" });
  if (isFresh) {
    try { const v = JSON.parse(localStorage.getItem(DRAFT)); if (v) { title.value = v.t || ""; desc.value = v.d || ""; } } catch {}
    title.value ||= quick;
    title.oninput = desc.oninput = () => { try { localStorage.setItem(DRAFT, JSON.stringify({ t: title.value, d: desc.value })); } catch {} };
  }
  const nick = h("input", { value: S.nick, maxLength: 20, ariaLabel: "닉네임", placeholder: "닉네임" });
  const source = h("input", { value: old?.source || "", maxLength: 200, ariaLabel: "출처", placeholder: "어디서 가져왔는지 (주소나 이름)", hidden: !old?.ref });
  const ref = h("input", { type: "checkbox", checked: !!old?.ref, onchange: e => { source.hidden = !e.target.checked; } });
  const thumbs = h("div", { className: "thumbs" }), picker = h("div", { className: "picks" });
  let busy = false;
  const addFiles = async e => {
    const files = [...e.target.files];
    e.target.value = "";
    msg.textContent = "";
    busy = true;
    for (const f of files) {
      if (d.photos.length >= MAX_PICS) { msg.textContent = "그림은 " + MAX_PICS + "장까지 넣을 수 있어요."; break; }
      try { d.photos.push(await shrink(f)); } catch { msg.textContent = "열 수 없는 그림이 있어요. 다른 그림을 골라 주세요."; }
    }
    busy = false;
    drawPics();
  };
  const picker1 = (text, label, capture, multiple) => {
    const input = h("input", { type: "file", accept: "image/*", hidden: true, ariaLabel: label, multiple, onchange: addFiles });
    if (capture) input.setAttribute("capture", "environment");
    return [h("button", { type: "button", textContent: text, onclick: () => input.click() }), input];
  };
  picker.append(...picker1("바로 찍기", "카메라", true, false), ...picker1("앨범에서", "앨범", false, true));
  function drawPics() {
    thumbs.replaceChildren(...d.photos.map((p, i) => h("figure", null, h("img", { src: p, alt: "그림 " + (i + 1) }), i === 0 && h("figcaption", null, "대표"),
      h("button", { type: "button", textContent: "✕", ariaLabel: "그림 " + (i + 1) + " 빼기", onclick: () => { d.photos.splice(i, 1); drawPics(); } }))));
    picker.hidden = d.photos.length >= MAX_PICS;
  }
  drawPics();

  const cats = h("div");
  const chip = (text, on, fn) => h("button", { type: "button", className: "chip", ariaPressed: String(on), textContent: text, onclick: fn });
  const adder = (label, fn) => {
    const input = h("input", { placeholder: label, maxLength: 12, ariaLabel: label });
    const add = () => { const v = input.value.trim(); if (v) { fn(v); save(); drawCats(); } };
    input.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); add(); } };
    return [input, chip("추가", false, add)];
  };
  function drawCats() {
    cats.replaceChildren(h("div", { className: "chips wrapchips" },
      Object.keys(t.cats).map(b => chip(b, d.big === b, () => { d.big = d.big === b ? "" : b; d.small = ""; drawCats(); })),
      adder("새 대주제", v => { t.cats[v] ||= []; d.big = v; d.small = ""; })),
      d.big ? h("div", { className: "chips wrapchips" },
        t.cats[d.big].map(x => chip(x, d.small === x, () => { d.small = d.small === x ? "" : x; drawCats(); })),
        adder("새 소주제", v => { if (!t.cats[d.big].includes(v)) t.cats[d.big].push(v); d.small = v; })) : "");
  }
  drawCats();

  const submit = () => {
    if (busy) { msg.textContent = "그림을 넣는 중이에요. 잠시만요."; return; }
    const line = title.value.trim(), name = nick.value.trim();
    if (!line && !d.photos.length) { msg.textContent = "한 줄을 적거나 그림을 넣어 주세요."; title.focus(); return; }
    if (!name) { msg.textContent = "닉네임을 적어 주세요."; nick.focus(); return; }
    const isRef = ref.checked && d.photos.length > 0;
    if (isRef && !source.value.trim()) { msg.textContent = "참고 이미지는 출처를 적어 주세요."; source.focus(); return; }
    const card = { ...(old || { id: uid("c"), topic: t.id, parent: parent?.id || "", by: name, date: today(), likes: 0, mine: true }),
      title: line, desc: desc.value.trim(), big: d.big, small: d.small, photos: d.photos, ref: isRef, source: isRef ? source.value.trim() : "" };
    const ok = mutate(() => {
      S.nick = name;
      if (old) S.cards = S.cards.map(c => c.id === old.id ? card : c); else S.cards.unshift(card);
    }, old ? "저장했어요" : "넣었어요");
    if (!ok) { msg.textContent = "저장 공간이 부족해요. 그림을 줄여 주세요."; return; }
    if (isFresh) { try { localStorage.removeItem(DRAFT); } catch {} quick = ""; }
    q = "";
    swap("#card/" + card.id);
  };

  return [
    h("button", { className: "back", textContent: "✕ 닫기", onclick: goBack }),
    h("h1", null, old ? "아이디어 고치기" : parent ? "아이디어 발전시키기" : "그림과 함께 넣기"),
    (parent || t.name) && h("div", { className: "prob" }, parent ? "원래 아이디어: " + cardName(parent) : t.problem),
    h("label", null, "그림 (선택, " + MAX_PICS + "장까지)"), thumbs, picker,
    h("label", { className: "check" }, ref, "남의 이미지를 참고로 넣었어요"), source,
    h("p", { className: "meta" }, "얼굴이 나온 사진은 동의를 받고 올려 주세요."),
    h("label", null, "한 줄 아이디어 (그림이 있으면 비워도 돼요)"), title,
    h("label", null, "설명 (선택)"), desc,
    t.name && [h("label", null, "분류 (건너뛰어도 돼요)"), cats],
    !S.nick && h("label", null, "닉네임"), S.nick ? Object.assign(nick, { hidden: true }) : nick,
    h("div", { className: "submit" }, msg, h("button", { className: "go", textContent: old ? "저장" : "파일철에 넣기", onclick: submit }))
  ];
}

/* ---------- 주제 ---------- */
function topicForm(from) {
  const card = from && cardById(from);
  const month = h("input", { ariaLabel: "월", maxLength: 6, value: card ? current().month : (parseInt(current().month) % 12 + 1 || 1) + "월" });
  const name = h("input", { ariaLabel: "주제 이름", maxLength: 16, placeholder: "한 단어. 예: 기다림" });
  const problem = h("textarea", { ariaLabel: "문제 문장", maxLength: 80, placeholder: "누가, 언제, 무엇 때문에 불편하다", value: card ? card.title : "" });
  const msg = h("p", { className: "msg", role: "alert" });
  return [
    h("button", { className: "back", textContent: "✕ 닫기", onclick: goBack }),
    h("h1", null, "새 주제 정하기"),
    h("p", { className: "meta" }, "지금 주제는 ‘지난 주제’로 남고 카드는 사라지지 않아요."),
    h("label", null, "몇 월"), month,
    h("label", null, "주제 이름"), name,
    h("label", null, "문제 한 문장"), problem, msg,
    h("button", { className: "go", textContent: "이번 달 주제로 정하기", onclick: () => {
      if (!name.value.trim() || !problem.value.trim()) { msg.textContent = "주제 이름과 문제 문장을 모두 적어 주세요."; return; }
      const t = { id: uid("t"), month: month.value.trim() || "이번 달", name: name.value.trim(), problem: problem.value.trim(), cats: {} };
      if (mutate(() => { S.topics.push(t); S.current = t.id; }, "새 주제를 정했어요", true)) { W.topic = null; go("#wall"); }
    } })
  ];
}
function topicsView() {
  const n = t => S.cards.filter(c => c.topic === t.id).length;
  return [h("h1", null, "주제"),
    [...S.topics].reverse().map(t => h("button", { className: "topic", onclick: () => go(t.id === current().id ? "#" : "#board/" + t.id) },
      h("span", { className: "over" }, t.month + (t.id === current().id ? " · 지금" : "")), h("span", { className: "front" }, h("b", null, topicTitle(t)), h("small", null, n(t) + "장")))),
    h("button", { className: "go", textContent: "새 주제 정하기", onclick: () => go("#topic") }),
    h("button", { className: "go line", textContent: "분류 정리 · 백업 · 타이머", onclick: () => go("#manage") })];
}

/* ---------- 운영 도구 ---------- */
const clock = { i: 0, end: 0, left: PHASES[0][1] * 60 };
const remain = () => clock.end ? Math.max(0, Math.ceil((clock.end - Date.now()) / 1000)) : clock.left;
const mmss = s => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
setInterval(() => {
  const el = $(".clock");
  if (el) el.textContent = mmss(remain());
  if (clock.end && !remain()) { clock.end = 0; clock.left = 0; navigator.vibrate?.(400); toast("‘" + PHASES[clock.i][0] + "’ 시간이 끝났어요."); if (el) render(); }
}, 500);
function setPhase(i) { clock.i = (i + PHASES.length) % PHASES.length; clock.end = 0; clock.left = PHASES[clock.i][1] * 60; render(); }

function renameCat(t, b, value, sub) {
  const v = value.trim();
  if (!v || v === (sub ?? b)) return;
  mutate(() => {
    const mine = S.cards.filter(c => c.topic === t.id && c.big === b);
    if (sub !== undefined) {
      t.cats[b] = [...new Set(t.cats[b].map(x => x === sub ? v : x))];
      mine.filter(c => c.small === sub).forEach(c => { c.small = v; });
    } else {
      t.cats = Object.fromEntries(Object.entries({ ...t.cats, [v]: [...new Set([...(t.cats[v] || []), ...t.cats[b]])] }).filter(([k]) => k !== b));
      mine.forEach(c => { c.big = v; });
    }
  }, "이름을 바꿨어요", true);
  render();
}
function removeCat(t, b, sub) {
  mutate(() => {
    const mine = S.cards.filter(c => c.topic === t.id && c.big === b);
    if (sub !== undefined) { t.cats[b] = t.cats[b].filter(x => x !== sub); mine.filter(c => c.small === sub).forEach(c => { c.small = ""; }); }
    else { delete t.cats[b]; mine.forEach(c => { c.big = ""; c.small = ""; }); }
  }, "분류를 지웠어요. 카드는 남아 있어요.", true);
  render();
}
function exportData() {
  const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(S)], { type: "application/json" })), download: "backthinking-" + today() + ".json" });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// 다른 사람의 백업을 합친다: 같은 카드는 건너뛰고, 남의 카드는 수정 권한 없음
function merge(data) {
  if (!valid(data)) throw new Error("shape");
  let added = 0;
  for (const t of data.topics) {
    let mine = topicById(t.id);
    if (t.id === "t1" && mine && mine.name !== t.name) { if (!mine.name && !S.cards.some(c => c.topic === "t1")) Object.assign(mine, { name: t.name, problem: t.problem, month: t.month }); }
    if (!mine) { mine = { id: String(t.id), month: String(t.month || ""), name: String(t.name || ""), problem: String(t.problem || ""), cats: {} }; S.topics.push(mine); }
    for (const [b, subs] of Object.entries(t.cats || {})) mine.cats[b] = [...new Set([...(mine.cats[b] || []), ...subs])];
  }
  for (const c of data.cards) {
    if (!c || typeof c.id !== "string" || typeof c.title !== "string" || cardById(c.id)) continue;
    S.cards.push({ ...c, mine: false, liked: false, saved: false, photos: (c.photos || []).filter(p => String(p).startsWith("data:image/")) });
    added++;
  }
  return added;
}
function manageView() {
  const t = current();
  const file = h("input", { type: "file", accept: ".json,application/json", hidden: true, ariaLabel: "백업 파일", onchange: async e => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      let n = 0;
      if (mutate(() => { n = merge(data); })) { toast("카드 " + n + "장을 가져왔어요."); render(); }
    } catch { S = load(); render(); toast("이 파일은 디자인백띵킹 백업이 아니에요."); }
  } });
  const row = (name, label, sub, onRename, onRemove) => {
    const input = h("input", { value: name, maxLength: 12, ariaLabel: label });
    return h("div", { className: "manage-row" + (sub ? " sub" : "") }, input,
      h("button", { textContent: "저장", onclick: () => onRename(input.value) }), h("button", { textContent: "삭제", onclick: onRemove }));
  };
  return [h("button", { className: "back", textContent: "‹ 주제", onclick: () => go("#topics") }),
    h("h1", null, "운영 도구"),
    h("h2", null, "모임 타이머"),
    h("div", { className: "box" }, h("p", { className: "over" }, (clock.i + 1) + "/" + PHASES.length + " · " + PHASES[clock.i][0]),
      h("div", { className: "clock", role: "timer" }, mmss(remain())),
      h("div", { className: "row" },
        h("button", { className: "go line", textContent: "‹ 이전", onclick: () => setPhase(clock.i - 1) }),
        h("button", { className: "go", textContent: clock.end ? "멈춤" : "시작", onclick: () => {
          if (clock.end) { clock.left = remain(); clock.end = 0; } else { clock.end = Date.now() + (clock.left || PHASES[clock.i][1] * 60) * 1000; }
          render();
        } }),
        h("button", { className: "go line", textContent: "다음 ›", onclick: () => setPhase(clock.i + 1) }))),
    h("h2", null, "분류 정리"),
    h("p", { className: "meta" }, "지금 주제의 분류예요. 다른 대주제 이름으로 바꾸면 합쳐져요."),
    Object.keys(t.cats).length ? Object.entries(t.cats).map(([b, subs]) => [
      row(b, "대주제 " + b, false, v => renameCat(t, b, v), () => removeCat(t, b)),
      subs.map(x => row(x, "소주제 " + x, true, v => renameCat(t, b, v, x), () => removeCat(t, b, x)))
    ]) : h("p", { className: "empty" }, "아직 분류가 없어요. 카드를 쓸 때 만들 수 있어요."),
    h("h2", null, "백업과 합치기"),
    h("p", { className: "meta" }, "공유 저장이 연결되기 전에는 파일을 주고받아 카드를 합칠 수 있어요."),
    h("button", { className: "go line", textContent: "백업 파일 내려받기", onclick: exportData }),
    h("button", { className: "go line", textContent: "백업 파일 가져와 합치기", onclick: () => file.click() }), file];
}

/* ---------- 소개 ---------- */
function aboutView() {
  const box = (a, b) => h("div", { className: "box" }, h("b", null, a), h("p", { className: "meta" }, b));
  const list = items => h("ul", { className: "box" }, items.map(x => h("li", null, x)));
  return [
    h("section", { className: "intro" }, h("h1", null, "문제에서 시작하고, 백그라운드는 내려놓고."),
      h("p", null, "산업디자인학과 1–4학년이 가볍게 아이디어를 내고, 남기고, 다시 꺼내 쓰는 동아리입니다.")),
    h("h2", null, "이렇게 생각해요"),
    h("div", { className: "grid" }, box("1. 문제 찾기", "직접 겪고 관찰합니다."), box("2. 문제 정하기", "누가, 언제, 무엇 때문에 불편한지 한 문장으로."),
      box("3. 백띵킹", "학년, 전공, 실력, “원래 이렇다”를 내려놓습니다."), box("4. 문제로 돌아오기", "그 문제가 정말 풀리는지 확인합니다.")),
    h("h2", null, "이렇게 모여요"),
    list(["주 1회 90분, 한 달에 주제 하나 (시험 기간은 쉬어요)", "5명씩 학년을 섞어서", "포트폴리오 심사와 의무 과제는 없습니다"]),
    h("h2", null, "아이디어 사용 규칙"),
    list(["쓰기 전에 낸 사람에게 먼저 묻습니다", "허락받고 쓰면 이름과 카드를 표기합니다", "조에서 낸 아이디어는 조원 모두에게 묻습니다", "낸 사람은 언제든 카드를 내려 달라고 할 수 있습니다"]),
    h("h2", null, "휴대폰 앱으로 쓰기"),
    installer && h("button", { className: "go", textContent: "앱으로 설치하기", onclick: async () => { const p = installer; installer = null; await p.prompt(); render(); } }),
    list(["아이폰: Safari에서 공유 → 홈 화면에 추가", "안드로이드: Chrome 메뉴 → 홈 화면에 추가"]),
    h("p", { className: "meta" }, "지금은 시험판이라 올린 내용이 이 기기의 브라우저에만 저장됩니다."),
    h("button", { className: "go line", textContent: "파일철 여는 장면 다시 보기", onclick: () => { seen = {}; go("#"); } })];
}

/* ---------- 화면 전환 ---------- */
let shown = null, installer = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installer = e; if (location.hash === "#about") render(); });
const painted = { hash: null, ver: -1 }; // 지금 #app에 그려진 목록
const scrolls = {}, trail = [];
let cur = history.state?.i || 0;
trail[cur] = location.hash;
history.replaceState({ i: cur }, "");
history.scrollRestoration = "manual";
const remember = () => { if (shown !== null && !$("#sheet").open) scrolls[shown] = scrollY; };
addEventListener("scroll", remember, { passive: true });
// 누르는 순간의 위치를 적어 둔다 (스크롤 이벤트보다 확실)
addEventListener("click", remember, true);
const isList = hash => /^(#?$|#wall|#list|#saved|#topics|#board\/)/.test(hash);
function go(hash) {
  if (location.hash === hash || (hash === "#" && !location.hash)) { render(); return; }
  history.pushState({ i: ++cur }, "", hash);
  trail.length = cur; trail[cur] = location.hash;
  render(true);
}
function swap(hash) { history.replaceState({ i: cur }, "", hash); trail[cur] = location.hash; render(true); }
const goBack = () => trail[cur - 1] !== undefined ? history.back() : go("#");
// 카드를 몇 장 넘겨 봤든 한 번에 보드로
function putBack() {
  const base = painted.hash ?? "";
  for (let j = cur - 1; j >= 0; j--) if (trail[j] === base) { history.go(j - cur); return; }
  swap(base || "#");
}
function render(soft) {
  const [page = "", a] = location.hash.slice(1).split("/"), c = page === "card" && a && cardById(a);
  if (c) {
    const known = painted.hash !== null && painted.hash !== "#topics";
    const base = known ? painted.hash : c.topic === current().id ? "" : "#board/" + c.topic;
    if (!(soft && shown === base && painted.ver === ver)) paint(base);
    openSheet(c);
    return;
  }
  const hash = location.hash;
  if (!(soft && isList(hash) && shown === hash && painted.ver === ver)) paint(hash);
  closeSheet();
  if (hash === "#wall") wallSync();
}
function paint(hash) {
  if (hash === "#wall" && W.el?.isConnected) { painted.hash = hash; painted.ver = ver; wallSync(); return; }
  let [page = "", a, b] = hash.slice(1).split("/");
  const dec = v => { try { return decodeURIComponent(v || ""); } catch { return ""; } };
  const c = a && cardById(a);
  let view, nav = "", narrow = true;
  if (page === "wall") { view = wallView(); nav = "wall"; narrow = false; }
  else if (page === "new") view = formView({ big: dec(a), small: dec(b) });
  else if (page === "add" && c) view = formView({ parent: c });
  else if (page === "edit" && c?.mine) view = formView({ old: c });
  else if (page === "topic") { view = topicForm(a); nav = "topics"; }
  else if (page === "topics") { view = topicsView(); nav = "topics"; }
  else if (page === "manage") { view = manageView(); nav = "topics"; }
  else if (page === "about") { view = aboutView(); nav = "about"; }
  else if (page === "saved") { view = savedView(); nav = "saved"; narrow = false; }
  else if (page === "board" && topicById(a)) { view = boardView(a); nav = "topics"; narrow = false; }
  else { view = boardView(S.current); nav = "board"; narrow = false; }
  const app = $("#app");
  app.className = narrow ? "narrow" : "";
  document.body.classList.remove("typing");
  if (narrow || shown !== hash) document.body.classList.remove("adding");
  document.body.classList.toggle("wall", page === "wall");
  document.body.classList.toggle("form", ["new", "add", "edit", "topic"].includes(page));
  const y = scrollY, chipsX = $(".tabs")?.scrollLeft || 0;
  const back = isList(hash) ? scrolls[hash] || 0 : 0;
  app.replaceChildren(...view.flat(3).filter(Boolean));
  const chips = $(".tabs");
  if (chips) chips.scrollLeft = chipsX;
  for (const link of document.querySelectorAll(".bar nav a")) link.ariaCurrent = link.dataset.p === nav ? "page" : null;
  if (isList(hash)) { painted.hash = hash; painted.ver = ver; }
  if (hash !== shown) { shown = hash; scrollTo(0, back); } else scrollTo(0, y);
}
addEventListener("hashchange", () => {
  if (history.state?.i === undefined) { trail.length = ++cur; history.replaceState({ i: cur }, ""); } else cur = history.state.i;
  trail[cur] = location.hash;
  if ($("#zoom").open) $("#zoom").close();
  render(true);
});
// 꺼낸 카드 조작: Esc·바깥 누르기 = 넣기, ← → = 넘기기, 좌우로 밀기 = 넘기기, 윗부분을 아래로 끌기 = 넣기
{
  const d = $("#sheet"), turn = k => d.querySelector("." + k + ":not(:disabled)")?.click();
  d.addEventListener("cancel", e => { if (e.target === d) { e.preventDefault(); putBack(); } });
  d.addEventListener("click", e => { if (e.target === d) putBack(); });
  d.addEventListener("keydown", e => {
    if (e.target.closest("select, input")) return;
    if (e.key === "ArrowLeft") turn("prev");
    if (e.key === "ArrowRight") turn("next");
  });
  let x0 = null, y0, bar;
  d.addEventListener("touchstart", e => { x0 = e.touches.length === 1 && !e.target.closest("select") ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; bar = !!e.target.closest(".sheet-top"); }, { passive: true });
  d.addEventListener("touchmove", e => { if (x0 !== null && bar) d.style.transform = "translateY(" + Math.max(0, e.touches[0].clientY - y0) + "px)"; }, { passive: true });
  const end = e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null; d.style.transform = "";
    if (e.type === "touchcancel") return;
    if (bar) { if (dy > 90) putBack(); }
    else if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) turn(dx < 0 ? "next" : "prev");
  };
  d.addEventListener("touchend", end); d.addEventListener("touchcancel", end);
}
addEventListener("storage", e => { if (e.key === KEY) { S = load(); ver++; render(); } });
// 휴대폰 키보드가 올라오면 빠른 입력칸을 그 위로
const lift = () => {
  const bar = $(".quick"), w = $(".wcomp");
  if (w) { const r = w.parentElement.getBoundingClientRect(), hid = r.bottom - visualViewport.height - visualViewport.offsetTop; w.style.bottom = hid > 0 && visualViewport.scale === 1 ? hid + 8 + "px" : ""; }
  if (bar) bar.style.bottom = Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop) + "px";
};
visualViewport?.addEventListener("resize", lift);
visualViewport?.addEventListener("scroll", lift);
// 글을 쓰는 동안에는 상단 메뉴를 접어 자리를 만든다
addEventListener("focusin", e => document.body.classList.toggle("typing", !!e.target.closest(".quick input")));
addEventListener("focusout", () => document.body.classList.remove("typing"));
$("#add").onclick = startAdd;
function start() {
  if (DEMO) document.body.prepend(h("div", { className: "demo" }, h("span", null, "보기용 예시예요"), h("a", { href: "./", textContent: "내 보드로 가기" })));
  if (!location.hash) { history.replaceState({ i: cur }, "", "#wall"); trail[cur] = "#wall"; } // 처음 화면은 화이트보드
  render();
}
if (DEMO && !S.cards.length) {
  const s = h("script", { src: "demo/demo.js", onload: () => { S = window.demoData; save(); start(); }, onerror: start });
  document.body.append(s);
} else start();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js");
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (had) toast("새 버전이 있어요", () => location.reload(), "새로고침"); });
}
