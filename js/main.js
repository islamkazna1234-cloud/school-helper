import {
  RULES_KEY, POST_KEY, THEME_KEY, SUBJECTS, THEME_LABELS, MAX_ACTIVE
} from "./config.js";
import {
  $, esc, lsGet, lsSet, toast, friendly, validateTelegram, sanitizeSubjects, saveLocalSubjects
} from "./utils.js";
import {
  db, configured, state, setRenderFn, findRequest, activeCount, cooldownLeft, applyUserProfile
} from "./state.js";
import {
  loadNotifications, saveNotifications, updateNotifBadges, renderNotifications,
  markAllNotificationsRead, clearNotifications
} from "./notifications.js";
import {
  refresh, call, syncProfileSubjectsToDb, takeOn, release, approve,
  cancelReq, report, removeReq, showPhoto, delProof
} from "./api.js";
import {
  emptyHtml, renderSubjectPicker, toggleLoginSubject, toggleProfileSubject,
  renderChips, renderFeed, cardHtml
} from "./views/feed.js";
import {
  saveProfileSubjects, renderProfile, modCardHtml, renderModReviews, renderStats
} from "./views/profile.js";
import {
  openReview, closeReview, pickStar, pickTag, clearPreview, onPhotoPicked, confirmReview
} from "./views/review.js";

function applyTheme(mode) {
  const m = (mode === "light" || mode === "dark") ? mode : "auto";
  if (m === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", m);
  const btn = $("theme-btn");
  if (btn) btn.textContent = THEME_LABELS[m];
}

function cycleTheme() {
  const cur = lsGet(THEME_KEY) || "auto";
  const next = cur === "auto" ? "light" : cur === "light" ? "dark" : "auto";
  lsSet(THEME_KEY, next);
  applyTheme(next);
}

function setUser(p) {
  applyUserProfile(p);
  loadNotifications();
  updateNotifBadges();
}

function acceptRules() {
  lsSet(RULES_KEY, "1");
  state.rulesOk = true;
  render();
}

async function handleLogin(e) {
  e.preventDefault();
  const name = $("l-name").value.trim();
  if (!name) { toast("Введите своё имя"); $("l-name").focus(); return; }
  if (!db) { toast("Приложение не подключено к базе данных"); return; }
  const btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true;
  try {
    const { data: { session } } = await db.auth.getSession();
    if (!session) {
      const r = await db.auth.signInAnonymously();
      if (r.error) { toast(friendly(r.error)); return; }
    }
    const { data, error } = await db.rpc("join_school", {
      p_name: name,
      p_grade: $("l-grade").value,
      p_code: $("l-code").value.trim()
    });
    if (error) { toast(friendly(error)); return; }
    const chosen = sanitizeSubjects(state.loginSubjects);
    if (chosen.length) {
      saveLocalSubjects(data.id, chosen);
      data.helper_subjects = chosen;
      await syncProfileSubjectsToDb(data.id, chosen);
    }
    setUser(data);
    state.loginSubjects = [];
    state.view = "feed";
    await refresh();
    render();
    toast("Добро пожаловать, " + name + "!");
  } catch (err) {
    toast(friendly(err));
  } finally {
    btn.disabled = false;
  }
}

function logout() {
  state.currentUser = null;
  state.requests = [];
  state.profileSubjects = [];
  state.notifications = [];
  state.seenSnapshot = null;
  updateNotifBadges();
  render();
}

async function handleCreate(e) {
  e.preventDefault();
  const topic = $("c-topic").value.trim();
  const desc = $("c-desc").value.trim();
  if (!topic || !desc) { toast("Заполните тему и подробности"); return; }
  if (state.editingId) {
    const ok = await call("edit_request", {
      p_id: state.editingId,
      p_subject: $("c-subject").value,
      p_topic: topic,
      p_desc: desc
    }, "Изменения сохранены");
    if (ok) {
      state.editingId = null;
      e.target.reset();
      $("c-subject").value = "Информатика";
      setView("mine");
    }
    return;
  }
  const left = cooldownLeft();
  if (left > 0) { toast("Подождите " + left + " с перед следующим запросом"); return; }
  if (activeCount() >= MAX_ACTIVE) {
    toast("У вас уже " + MAX_ACTIVE + " активных запроса. Закройте один, чтобы создать новый.");
    return;
  }
  const telegram = validateTelegram($("c-tg").value);
  if (!telegram) return;
  const ok = await call("create_request", {
    p_subject: $("c-subject").value,
    p_urgency: document.querySelector('input[name="urgency"]:checked').value,
    p_topic: topic,
    p_desc: desc,
    p_telegram: telegram
  }, "Запрос опубликован");
  if (ok) {
    lsSet(POST_KEY, String(Date.now()));
    e.target.reset();
    $("c-subject").value = "Информатика";
    setView("mine");
  }
}

function startEdit(id) {
  const r = findRequest(id);
  if (!r || r.status !== "open" || r.authorId !== state.currentUser.id) return;
  state.editingId = r.id;
  $("c-subject").value = r.subject;
  $("c-topic").value = r.topic;
  $("c-desc").value = r.desc;
  setView("create");
}

function updateCooldown() {
  const b = $("c-submit");
  if (!b) return;
  if (state.editingId) { b.disabled = false; b.textContent = "Сохранить изменения"; return; }
  const s = cooldownLeft();
  b.disabled = s > 0;
  b.textContent = s > 0 ? "Подождите " + s + " с" : "Опубликовать запрос";
}

function openNotificationItem(nid) {
  const item = state.notifications.find(x => x.id === nid);
  if (item) {
    item.read = true;
    saveNotifications();
    updateNotifBadges();
  }
  if (item && item.targetMineTab) state.mineTab = item.targetMineTab;
  setView((item && item.targetTab) || "mine");
}

export function setView(v) {
  if (v !== "create" && state.editingId) {
    state.editingId = null;
    $("create-form").reset();
    $("c-subject").value = "Информатика";
  }
  state.view = v;
  render();
  window.scrollTo(0, 0);
  refresh();
}

export function render() {
  const logged = !!state.currentUser && state.rulesOk;
  let active = !state.rulesOk ? "rules" : !state.currentUser ? "login" : state.view;
  if (state.currentUser && (active === "mod" || active === "stats") && !state.currentUser.isMod) active = "profile";
  ["rules", "login", "feed", "create", "mine", "profile", "notif", "mod", "stats"].forEach(v => {
    $("v-" + v).hidden = v !== active;
  });
  $("nav").hidden = !logged;
  updateNotifBadges();
  const navActive = (active === "mod" || active === "stats") ? "profile" : (active === "notif" ? "feed" : active);
  document.querySelectorAll(".tab").forEach(t => {
    if (t.dataset.tab === navActive) t.setAttribute("aria-current", "page");
    else t.removeAttribute("aria-current");
  });
  if (!logged) {
    if (active === "login") renderSubjectPicker("login-subjects", state.loginSubjects, "lsubj");
    return;
  }
  if (active === "feed") { renderChips(); renderFeed(); }
  if (active === "create") {
    $("c-title").textContent = state.editingId ? "Редактировать запрос" : "Новый запрос";
    $("c-tg-field").hidden = $("c-urg-field").hidden = !!state.editingId;
    updateCooldown();
  }
  if (active === "mine") {
    const askedList = state.requests.filter(r => r.authorId === state.currentUser.id);
    const helpedList = state.requests.filter(r => r.helperId === state.currentUser.id);
    $("rtab-asked").textContent = `🙋 Мои вопросы (${askedList.length})`;
    $("rtab-helped").textContent = `🤝 Я помогал (${helpedList.length})`;
    $("rtab-asked").classList.toggle("on", state.mineTab === "asked");
    $("rtab-helped").classList.toggle("on", state.mineTab === "helped");
    $("rtab-asked").setAttribute("aria-selected", String(state.mineTab === "asked"));
    $("rtab-helped").setAttribute("aria-selected", String(state.mineTab === "helped"));
    const list = state.mineTab === "asked" ? askedList : helpedList;
    $("mine").innerHTML = list.length
      ? list.map(cardHtml).join("")
      : emptyHtml(state.mineTab === "asked"
          ? "У вас пока нет вопросов. Нажмите «Запрос», чтобы попросить помощи."
          : "Вы ещё не брали запросы в работу. Загляните в «Ленту»!");
  }
  if (active === "profile") renderProfile();
  if (active === "notif") renderNotifications();
  if (active === "mod") {
    const list = state.requests.filter(r => r.status === "under_review");
    $("mod-list").innerHTML = list.length ? list.map(modCardHtml).join("") : emptyHtml("Нет запросов на проверке.");
    renderModReviews();
  }
  if (active === "stats") renderStats();
}

setRenderFn(render);

/* ---------- События ---------- */
document.addEventListener("click", e => {
  const b = e.target.closest("[data-action]");
  if (!b) return;
  const { action, id, tab, subject, n, tag } = b.dataset;
  if (action === "tab") setView(tab);
  else if (action === "mtab") { state.mineTab = b.dataset.mtab === "helped" ? "helped" : "asked"; render(); }
  else if (action === "chip") { state.filterSubject = subject; renderChips(); renderFeed(); }
  else if (action === "lsubj") toggleLoginSubject(subject);
  else if (action === "psubj") toggleProfileSubject(subject);
  else if (action === "take") takeOn(id);
  else if (action === "release") release(id);
  else if (action === "resolve") openReview(id);
  else if (action === "edit") startEdit(id);
  else if (action === "cancel") cancelReq(id);
  else if (action === "report") report(id);
  else if (action === "approve") approve(id);
  else if (action === "remove") removeReq(id);
  else if (action === "logout") logout();
  else if (action === "theme") cycleTheme();
  else if (action === "star") pickStar(n);
  else if (action === "rtag") pickTag(tag);
  else if (action === "rmpreview") clearPreview();
  else if (action === "photo") showPhoto(id);
  else if (action === "delproof") delProof(id);
  else if (action === "opennotif") openNotificationItem(id);
});

$("save-subjects-btn").addEventListener("click", saveProfileSubjects);
$("notif-read-all").addEventListener("click", markAllNotificationsRead);
$("notif-clear").addEventListener("click", clearNotifications);
$("rules-ok").addEventListener("change", e => { $("rules-btn").disabled = !e.target.checked; });
$("rules-btn").addEventListener("click", acceptRules);
$("login-form").addEventListener("submit", handleLogin);
$("create-form").addEventListener("submit", handleCreate);
$("f-search").addEventListener("input", renderFeed);
$("rv-submit").addEventListener("click", confirmReview);
$("rv-cancel").addEventListener("click", closeReview);
$("rv-file").addEventListener("change", onPhotoPicked);
$("rv-text").addEventListener("input", e => { $("rv-count").textContent = e.target.value.length + "/200"; });
$("photo-close").addEventListener("click", () => { $("photo-modal").hidden = true; $("photo-img").removeAttribute("src"); });
$("photo-modal").addEventListener("click", e => { if (e.target === $("photo-modal")) $("photo-close").click(); });
$("review-modal").addEventListener("click", e => { if (e.target === $("review-modal")) closeReview(); });
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (!$("photo-modal").hidden) $("photo-close").click();
  else if (!$("review-modal").hidden) closeReview();
});

setInterval(updateCooldown, 1000);
setInterval(() => { if (!document.hidden && state.currentUser && state.view !== "create") refresh(); }, 20000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });

/* ---------- Запуск ---------- */
(async function init() {
  applyTheme(lsGet(THEME_KEY) || "auto");
  const grades = [];
  for (let g = 7; g <= 11; g++) ["А", "В"].forEach(l => grades.push(g + " «" + l + "»"));
  $("l-grade").innerHTML = grades.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join("");
  $("l-grade").value = "10 «А»";
  $("c-subject").innerHTML = SUBJECTS.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join("");
  $("c-subject").value = "Информатика";
  if (!db) {
    $("setup-msg").hidden = false;
    $("setup-msg").textContent = configured
      ? "Проверьте подключение к интернету: без него не загрузить базу данных."
      : "Приложение ещё не подключено к базе данных: проверьте SUPABASE_URL и SUPABASE_KEY в js/config.js.";
    render();
    return;
  }
  try {
    const { data: { session } } = await db.auth.getSession();
    if (session) {
      const { data } = await db.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
      if (data) { setUser(data); await refresh(); }
    }
  } catch (e) {
    toast(friendly(e));
  }
  render();
})();

if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
