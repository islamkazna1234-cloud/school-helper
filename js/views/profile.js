import { $, esc, ago, stars, sanitizeSubjects, saveLocalSubjects, toast } from "../utils.js";
import { state } from "../state.js";
import { syncProfileSubjectsToDb } from "../api.js";
import { emptyHtml, renderSubjectPicker } from "./feed.js";

export async function saveProfileSubjects() {
  if (!state.currentUser) return;
  const clean = sanitizeSubjects(state.profileSubjects);
  state.currentUser.subjects = clean;
  state.profileSubjects = [...clean];
  saveLocalSubjects(state.currentUser.id, clean);
  if (state.filterSubject === "__MINE__" && !clean.length) state.filterSubject = "";
  await syncProfileSubjectsToDb(state.currentUser.id, clean);
  renderProfile();
  toast(clean.length ? "Предметы для помощи сохранены" : "Список предметов очищен");
}

export function renderProfile() {
  $("p-name").textContent = state.currentUser.name;
  $("p-grade").textContent = state.currentUser.grade;
  $("s-asked").textContent = state.requests.filter(r => r.authorId === state.currentUser.id).length;
  $("s-helped").textContent = state.requests.filter(r => r.helperId === state.currentUser.id).length;
  $("s-points").textContent = state.myPoints;
  renderSubjectPicker("profile-subjects", state.profileSubjects, "psubj");
  $("board").innerHTML = state.board.length
    ? state.board.map((x, i) => `<li><span>${i + 1}. ${esc(x.name)}, ${esc(x.grade)}</span><b>${esc(x.points)} ⭐</b></li>`).join("")
    : "<li>На этой неделе пока никто не помог. Станьте первым!</li>";
  const m = state.myReviews;
  $("my-rating").innerHTML = !m || !m.cnt
    ? '<p class="hint">Пока нет оценок. Помогайте другим, и здесь появятся отзывы.</p>'
    : `<p style="margin:0 0 8px"><b style="font-size:24px">${esc(m.avg)}</b> <span class="stars-ro">${esc(stars(Math.round(m.avg)))}</span> <span class="hint">(${esc(m.cnt)} оценок)</span></p>` +
      (m.recent || []).map(x => `<div class="note"><span class="stars-ro">${esc(stars(x.rating))}</span>` +
        (x.tags && x.tags.length ? ` <span class="hint">${x.tags.map(t => esc(t)).join(", ")}</span>` : "") +
        (x.body ? `<div>💬 «${esc(x.body)}»</div>` : "") + "</div>").join("");
  $("mod-card").hidden = !state.currentUser.isMod;
  $("mod-btn").textContent = "Запросы на проверке (" + state.requests.filter(r => r.status === "under_review").length + ")";
}

export function modCardHtml(r) {
  return `<article class="card">
    <div class="tags" style="margin-bottom:8px"><span class="tag">${esc(r.subject)}</span><span class="tag under_review">Жалоб: ${esc(r.reportsCount)}</span></div>
    <h3>${esc(r.topic)}</h3>
    <p class="desc">${esc(r.desc)}</p>
    <div class="meta"><span>👤 ${esc(r.author)}</span><span>${esc(ago(r.createdAt))}</span></div>
    <div class="btn-pair">
      <button class="btn ok" data-action="approve" data-id="${r.id}" aria-label="Approve request and return it to the feed">Approve</button>
      <button class="btn bad" data-action="remove" data-id="${r.id}" aria-label="Delete request permanently">Delete</button>
    </div>
  </article>`;
}

export function renderModReviews() {
  $("mod-reviews").innerHTML = state.modReviews.length
    ? state.modReviews.map(x => `<article class="card">
      <div class="tags"><span class="tag stars-ro">${esc(stars(x.rating))}</span><span class="tag ${x.points ? "open" : "resolved"}">${x.points ? "+" + esc(x.points) + " ⭐" : "без баллов"}</span></div>
      <h3 style="margin-top:8px">${esc(x.topic)}</h3>
      <p class="desc">${esc(x.author)} → ${esc(x.helper)}${x.tags && x.tags.length ? " · " + x.tags.map(t => esc(t)).join(", ") : ""}</p>
      ${x.body ? `<p class="note">💬 «${esc(x.body)}»</p>` : ""}
      ${x.has_proof ? `<div class="btn-pair"><button class="btn ghost" data-action="photo" data-id="${esc(x.id)}" aria-label="Show attached study photo">📷 Фото</button><button class="btn bad" data-action="delproof" data-id="${esc(x.id)}" aria-label="Delete the attached photo">Удалить фото</button></div>` : ""}
    </article>`).join("")
    : emptyHtml("Пока нет отзывов.");
}

export function renderStats() {
  if (!state.stats) { $("stats-body").innerHTML = emptyHtml("Загрузка…"); return; }
  const s = state.stats;
  const rate = s.total ? Math.round(s.resolved / s.total * 100) : 0;
  const cells = [
    ["Всего запросов", s.total], ["Решено", s.resolved], ["Решено, %", rate + "%"],
    ["Ищут помощь", s.open], ["В процессе", s.in_progress], ["На проверке", s.under_review]
  ];
  let h = '<div class="stats">' + cells.map(([l, v]) => `<div class="stat"><b>${esc(v)}</b><small>${esc(l)}</small></div>`).join("") + "</div>";
  const groups = {};
  (s.helpers || []).forEach(x => (groups[x.grade] = groups[x.grade] || []).push(x));
  const grades = Object.keys(groups).sort((a, b) => parseInt(a) - parseInt(b) || a.localeCompare(b));
  h += grades.length
    ? grades.map(g => `<div class="card"><h3>${esc(g)}</h3><ul class="board">` +
        groups[g].map(x => `<li><span>${esc(x.name)}</span><span>решено ${esc(x.resolved)} · взято ${esc(x.helped)}</span></li>`).join("") +
        "</ul></div>").join("")
    : emptyHtml("Пока никто не помогал.");
  $("stats-body").innerHTML = h;
}
