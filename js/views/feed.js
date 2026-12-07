import { SUBJECTS, HELPER_SUBJECTS, STATUS_LABEL } from "../config.js";
import { $, esc, ago, stars, sanitizeSubjects } from "../utils.js";
import { state, hoursLeft } from "../state.js";

export const emptyHtml = text => `<div class="empty">${esc(text)}</div>`;
const skeletonHtml = (count = 3) => Array.from({ length: count }, () =>
  `<div class="card skel-card" aria-hidden="true"><div class="skel w40"></div><div class="skel w70"></div><div class="skel w90"></div></div>`
).join("");

export function renderSubjectPicker(containerId, selectedList, actionName) {
  const box = $(containerId);
  if (!box) return;
  const active = new Set(sanitizeSubjects(selectedList));
  box.innerHTML = HELPER_SUBJECTS.map(s =>
    `<button type="button" class="chip ${active.has(s) ? "on" : ""}" data-action="${esc(actionName)}" data-subject="${esc(s)}" aria-pressed="${active.has(s)}">${esc(s)}</button>`
  ).join("");
}

export function toggleLoginSubject(subj) {
  const clean = sanitizeSubjects(subj ? [subj] : []);
  if (!clean.length) return;
  state.loginSubjects = state.loginSubjects.includes(clean[0])
    ? state.loginSubjects.filter(x => x !== clean[0])
    : [...state.loginSubjects, clean[0]];
  renderSubjectPicker("login-subjects", state.loginSubjects, "lsubj");
}

export function toggleProfileSubject(subj) {
  const clean = sanitizeSubjects(subj ? [subj] : []);
  if (!clean.length) return;
  state.profileSubjects = state.profileSubjects.includes(clean[0])
    ? state.profileSubjects.filter(x => x !== clean[0])
    : [...state.profileSubjects, clean[0]];
  renderSubjectPicker("profile-subjects", state.profileSubjects, "psubj");
}

function reviewHtml(r) {
  const v = state.reviews.get(r.id);
  let h = `<p class="note">✨ Закрыто${r.helper ? ". Помог(ла): <b>" + esc(r.helper) + "</b>" : ""}${r.points ? " (+" + esc(r.points) + " ⭐)" : ""}</p>`;
  if (v) {
    h += `<div class="note"><span class="stars-ro" aria-label="Rating ${esc(v.rating)} out of 5">${esc(stars(v.rating))}</span>`;
    if (v.tags.length) h += `<div class="tags" style="margin-top:6px">${v.tags.map(t => `<span class="tag">${esc(t)}</span>`).join("")}</div>`;
    if (v.body) h += `<div style="margin-top:6px">💬 «${esc(v.body)}»</div>`;
    h += "</div>";
  } else if (r.thanks) {
    h += `<p class="note">💬 «${esc(r.thanks)}»</p>`;
  }
  if (r.hasProof) h += `<button class="btn ghost" data-action="photo" data-id="${r.id}" aria-label="Show attached study photo">📷 Показать фото</button>`;
  return h;
}

function roleBadgeHtml(r) {
  if (!state.currentUser) return "";
  if (r.authorId === state.currentUser.id) return '<span class="role-badge asked">🙋 Мой вопрос</span>';
  if (r.helperId === state.currentUser.id) return '<span class="role-badge helped">🤝 Я помогал</span>';
  return "";
}

function counterpartyLine(r) {
  if (!state.currentUser) return `👤 ${esc(r.author)}`;
  if (r.authorId === state.currentUser.id) {
    return r.helper ? `👤 Вы · Помощник: <b>${esc(r.helper)}</b>` : "👤 Вы · Ждёт помощника";
  }
  if (r.helperId === state.currentUser.id) return `👤 Автор: <b>${esc(r.author)}</b>`;
  return `👤 ${esc(r.author)}`;
}

function helperPointsHint(r) {
  if (!state.currentUser || r.helperId !== state.currentUser.id || r.status !== "resolved") return "";
  if (r.points > 0) return `<span class="pts-pill win">+${esc(r.points)} ⭐ начислено</span>`;
  const v = state.reviews.get(r.id);
  let reason = "0 ⭐";
  if (v && v.rating <= 3) reason = `0 ⭐ · оценка ${esc(v.rating)} ★`;
  else if (r.claimedAt && r.closedAt && (r.closedAt - r.claimedAt) < 180000) reason = "0 ⭐ · закрыто меньше чем за 3 мин";
  else reason = "0 ⭐ · не начислено (лимит пары или условия)";
  return `<span class="pts-pill zero">${reason}</span>`;
}

function actionsHtml(r) {
  const mine = r.authorId === state.currentUser.id;
  const isHelper = r.helperId === state.currentUser.id;
  let h = "";
  if (r.status === "open") {
    h += mine
      ? `<p class="note">⏳ Ждём помощника…</p>
         <div class="btn-pair">
           <button class="btn ghost" data-action="edit" data-id="${r.id}" aria-label="Edit this request">✏️ Изменить</button>
           <button class="btn bad" data-action="cancel" data-id="${r.id}" aria-label="Cancel this request">🗑️ Отменить</button>
         </div>`
      : `<button class="btn" data-action="take" data-id="${r.id}">🤝 Беру в работу</button>`;
  }
  if (r.status === "in_progress") {
    const hr = state.ratings.get(r.helperId);
    h += `<p class="note">🙌 Помогает: <b>${esc(r.helper)}</b>${hr ? " · ⭐ " + esc(hr.avg) + " (" + esc(hr.cnt) + ")" : ""}</p>`;
    if (r.claimedAt && (mine || isHelper)) h += `<p class="hint">⏱ Вернётся в ленту через ${esc(hoursLeft(r))} ч, если запрос не закрыть.</p>`;
    if (isHelper && r.telegram) {
      h += `<a class="btn tg" href="https://t.me/${encodeURIComponent(r.telegram)}" target="_blank" rel="noopener noreferrer" aria-label="Open Telegram chat with ${esc(r.author)}">💬 Написать в Telegram (@${esc(r.telegram)})</a>`;
    } else if (!mine) {
      h += '<span class="btn tg off" role="link" aria-disabled="true" aria-label="Telegram contact is available only to the helper">💬 Контакт доступен помощнику</span>';
    }
    if (isHelper) h += `<button class="btn ghost" data-action="release" data-id="${r.id}" aria-label="Return this request to the feed">↩️ Вернуть в ленту</button>`;
    if (mine) h += `<button class="btn ok" data-action="resolve" data-id="${r.id}">✅ Решено</button>`;
  }
  if (r.status === "under_review") h += '<p class="note">🚩 Запрос на проверке у модератора.</p>';
  if (r.status === "resolved") h += reviewHtml(r);
  return h;
}

export function cardHtml(r) {
  const mine = r.authorId === state.currentUser.id;
  const canReport = !mine && (r.status === "open" || r.status === "in_progress") && !r.reportedBy.includes(state.currentUser.id);
  const reportBtn = canReport ? `<button class="icon-btn" data-action="report" data-id="${r.id}" aria-label="Report this request">🚩</button>` : "";
  return `<article class="card ${r.urgency === "urgent" && r.status !== "resolved" ? "urgent" : ""}">
    <div class="card-top">
      <div class="tags">
        ${roleBadgeHtml(r)}
        <span class="tag">${esc(r.subject)}</span>
        ${r.urgency === "urgent" ? '<span class="tag urg">🔥 Срочно</span>' : ""}
        <span class="tag ${esc(r.status)}">${esc(STATUS_LABEL[r.status])}</span>
      </div>${reportBtn}
    </div>
    <h3>${esc(r.topic)}</h3>
    <p class="desc">${esc(r.desc)}</p>
    <div class="meta"><span>${counterpartyLine(r)}</span><span>${esc(ago(r.createdAt))}</span></div>
    <div class="stack">${helperPointsHint(r)}${actionsHtml(r)}</div>
  </article>`;
}

export function renderChips() {
  const mySubjs = (state.currentUser && state.currentUser.subjects) || [];
  const mineChip = mySubjs.length
    ? `<button class="chip ${state.filterSubject === "__MINE__" ? "on" : ""}" data-action="chip" data-subject="__MINE__" aria-pressed="${state.filterSubject === "__MINE__"}">⭐ Мои предметы</button>`
    : "";
  const restChips = ["", ...SUBJECTS].map(s =>
    `<button class="chip ${state.filterSubject === s ? "on" : ""}" data-action="chip" data-subject="${esc(s)}" aria-pressed="${state.filterSubject === s}">${s ? esc(s) : "Все"}</button>`
  ).join("");
  $("chips").innerHTML = mineChip + restChips;
}

export function renderFeed() {
  if (state.loading && !state.requests.length) {
    $("feed").innerHTML = skeletonHtml(4);
    return;
  }
  const q = $("f-search").value.trim().toLowerCase();
  const mySet = new Set((state.currentUser && state.currentUser.subjects) || []);
  const isMySubject = r => mySet.has(r.subject);
  const list = state.requests
    .filter(r => {
      if (r.status !== "open" && r.status !== "in_progress") return false;
      if (state.filterSubject === "__MINE__" && !isMySubject(r)) return false;
      if (state.filterSubject && state.filterSubject !== "__MINE__" && r.subject !== state.filterSubject) return false;
      return !q || (r.topic + " " + r.desc + " " + r.subject).toLowerCase().includes(q);
    })
    .sort((a, b) =>
      (a.urgency === "urgent" ? 0 : 1) - (b.urgency === "urgent" ? 0 : 1) ||
      (isMySubject(a) ? 0 : 1) - (isMySubject(b) ? 0 : 1) ||
      b.createdAt - a.createdAt
    );
  $("feed").innerHTML = list.length
    ? list.map(cardHtml).join("")
    : emptyHtml(q || state.filterSubject ? "Ничего не найдено. Измените поиск или фильтр." : "Пока нет открытых запросов. Загляните позже или создайте свой.");
}
