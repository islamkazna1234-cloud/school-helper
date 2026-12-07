import { NOTIF_KEY_PREFIX } from "./config.js";
import { $, esc, lsGet, lsSet, toast, ago } from "./utils.js";
import { state } from "./state.js";

function notifKey() {
  return state.currentUser ? NOTIF_KEY_PREFIX + state.currentUser.id : null;
}

export function loadNotifications() {
  const k = notifKey();
  if (!k) { state.notifications = []; return; }
  try {
    const raw = lsGet(k);
    const parsed = raw ? JSON.parse(raw) : [];
    state.notifications = Array.isArray(parsed) ? parsed.slice(0, 60) : [];
  } catch {
    state.notifications = [];
  }
}

export function saveNotifications() {
  const k = notifKey();
  if (!k) return;
  lsSet(k, JSON.stringify(state.notifications.slice(0, 60)));
}

export function pushNotification(title, body, targetTab = "mine", targetMineTab = null, showToast = false) {
  if (!state.currentUser) return;
  const item = {
    id: Date.now() + "-" + Math.random().toString(36).slice(2, 7),
    title: String(title || "Уведомление"),
    body: String(body || ""),
    ts: Date.now(),
    read: false,
    targetTab,
    targetMineTab
  };
  state.notifications.unshift(item);
  state.notifications = state.notifications.slice(0, 60);
  saveNotifications();
  updateNotifBadges();
  if (showToast) toast("🔔 " + item.title);
}

export function detectNotificationChanges(nextRequests, nextReviews) {
  if (!state.currentUser) return;
  const uid = state.currentUser.id;
  const prevById = state.seenSnapshot ? state.seenSnapshot.byId : null;
  const prevRevIds = state.seenSnapshot ? state.seenSnapshot.revIds : null;

  if (prevById) {
    for (const r of nextRequests) {
      const old = prevById.get(r.id);
      if (!old) {
        if (r.authorId !== uid && r.status === "open") {
          const matchSubj = Array.isArray(state.currentUser.subjects) && state.currentUser.subjects.includes(r.subject);
          if (matchSubj || r.urgency === "urgent") {
            pushNotification(
              (r.urgency === "urgent" ? "🔥 Срочный запрос: " : "📚 Новый запрос: ") + r.subject,
              `«${r.topic}» от ${r.author}`,
              "feed", null, false
            );
          }
        }
        continue;
      }
      if (r.authorId === uid && old.status === "open" && r.status === "in_progress" && r.helper) {
        pushNotification("Запрос взяли в работу", `${r.helper} откликнулся на тему «${r.topic}»`, "mine", "asked", true);
      }
      if (r.authorId === uid && old.status === "in_progress" && r.status === "open") {
        pushNotification("Помощник вернул запрос в ленту", `Тема «${r.topic}» снова ждёт помощника`, "mine", "asked", true);
      }
      if (r.helperId === uid && old.status !== "resolved" && r.status === "resolved") {
        const ptsText = r.points ? ` · +${r.points} ⭐` : "";
        pushNotification("Запрос закрыт", `«${r.topic}» отмечен как решённый${ptsText}`, "mine", "helped", true);
      }
      if ((r.authorId === uid || r.helperId === uid) && old.status !== "under_review" && r.status === "under_review") {
        pushNotification("Запрос отправлен на проверку", `«${r.topic}» скрыт из ленты для проверки модератором`, "mine", r.authorId === uid ? "asked" : "helped", true);
      }
      if (state.currentUser.isMod && old.status !== "under_review" && r.status === "under_review") {
        pushNotification("Новый запрос на проверке", `«${r.topic}» (жалоб: ${r.reportsCount})`, "mod", null, true);
      }
    }
    if (prevRevIds && nextReviews) {
      for (const [reqId, rev] of nextReviews.entries()) {
        if (!prevRevIds.has(reqId)) {
          const req = nextRequests.find(x => x.id === reqId);
          if (req && req.helperId === uid) {
            pushNotification(
              `Новый отзыв: ${rev.rating} ★`,
              `По запросу «${req.topic}»${rev.body ? " — «" + rev.body + "»" : ""}`,
              "profile", null, true
            );
          }
        }
      }
    }
  }

  const byId = new Map();
  for (const r of nextRequests) {
    byId.set(r.id, { status: r.status, helperId: r.helperId, reportsCount: r.reportsCount });
  }
  state.seenSnapshot = {
    byId,
    revIds: new Set(nextReviews ? nextReviews.keys() : [])
  };
}

export function updateNotifBadges() {
  const unread = state.notifications.filter(n => !n.read).length;
  document.querySelectorAll("[data-notif-badge]").forEach(el => {
    el.textContent = unread > 99 ? "99+" : String(unread);
    el.hidden = unread === 0;
  });
  const lbl = $("notif-unread-label");
  if (lbl) lbl.textContent = unread ? `${unread} новых` : "Всё прочитано";
}

export function renderNotifications() {
  updateNotifBadges();
  const box = $("notif-list");
  if (!box) return;
  if (!state.notifications.length) {
    box.innerHTML = `<div class="empty">Пока нет уведомлений. Здесь появятся отклики, статусы запросов и отзывы.</div>`;
    return;
  }
  box.innerHTML = state.notifications.map(n => `
    <button type="button" class="notif-item ${n.read ? "" : "unread"}" data-action="opennotif" data-id="${esc(n.id)}">
      <div class="notif-top">
        <span class="notif-title">${n.read ? "" : "🔵 "}${esc(n.title)}</span>
        <span class="notif-time">${esc(ago(n.ts))}</span>
      </div>
      ${n.body ? `<p class="notif-body">${esc(n.body)}</p>` : ""}
    </button>
  `).join("");
}

export function markAllNotificationsRead() {
  state.notifications.forEach(n => { n.read = true; });
  saveNotifications();
  renderNotifications();
  toast("Все уведомления прочитаны");
}

export function clearNotifications() {
  state.notifications = [];
  saveNotifications();
  renderNotifications();
  toast("Список уведомлений очищен");
}
