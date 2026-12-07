import { $, friendly, toast, sanitizeSubjects } from "./utils.js";
import { db, state, triggerRender } from "./state.js";
import { detectNotificationChanges } from "./notifications.js";

export function fromRow(r, contacts, mine) {
  return {
    id: r.id,
    authorId: r.author_id,
    author: r.author,
    subject: r.subject,
    urgency: r.urgency,
    topic: r.topic,
    desc: r.description,
    status: r.status,
    helperId: r.helper_id,
    helper: r.helper,
    reportsCount: r.reports_count,
    reportedBy: mine.has(r.id) ? [state.currentUser.id] : [],
    telegram: contacts.get(r.id) || null,
    createdAt: Date.parse(r.created_at),
    claimedAt: r.claimed_at ? Date.parse(r.claimed_at) : null,
    closedAt: r.closed_at ? Date.parse(r.closed_at) : null,
    thanks: r.thanks || null,
    points: r.points || 0,
    hasProof: !!r.has_proof
  };
}

export async function syncProfileSubjectsToDb(userId, list) {
  if (!db || !userId) return;
  try {
    const { error } = await db.rpc("update_my_subjects", { p_subjects: sanitizeSubjects(list) });
    if (error) console.warn("update_my_subjects:", error.message);
  } catch (e) {
    console.warn("update_my_subjects:", e);
  }
}

export async function loadProfileExtras() {
  try {
    const [p, l, m] = await Promise.all([
      db.rpc("my_points"),
      db.rpc("weekly_leaderboard"),
      db.rpc("my_reviews")
    ]);
    if (!p.error) state.myPoints = p.data || 0;
    if (!l.error) state.board = l.data || [];
    if (!m.error) state.myReviews = m.data;
    if (p.error || l.error || m.error) console.warn("loadProfileExtras:", p.error || l.error || m.error);
    triggerRender();
  } catch (e) {
    console.warn("loadProfileExtras:", e);
  }
}

export async function loadModReviews() {
  try {
    const { data, error } = await db.rpc("mod_reviews");
    if (error) { toast(friendly(error)); return; }
    state.modReviews = data || [];
    triggerRender();
  } catch (e) {
    toast(friendly(e));
  } finally {
    state.loading = false;
  }
}

export async function loadStats() {
  try {
    const { data, error } = await db.rpc("teacher_stats");
    if (error) { toast(friendly(error)); return; }
    state.stats = data;
    triggerRender();
  } catch (e) {
    toast(friendly(e));
  } finally {
    state.loading = false;
  }
}

export async function refresh() {
  if (!db || !state.currentUser) return;
  const initialLoad = !state.requests.length;
  if (initialLoad) { state.loading = true; triggerRender(); }
  try {
    if (Date.now() - state.lastSweep > 300000) {
      state.lastSweep = Date.now();
      await db.rpc("sweep_stale");
    }
    const [a, b, c, d, e2] = await Promise.all([
      db.from("requests").select("*").order("created_at", { ascending: false }).limit(200),
      db.from("request_contacts").select("*"),
      db.from("reports").select("request_id"),
      db.from("request_reviews").select("*"),
      db.rpc("helper_ratings")
    ]);
    const err = a.error || b.error || c.error || d.error || e2.error;
    if (err) { state.loading = false; triggerRender(); toast(friendly(err)); return; }
    const contacts = new Map(b.data.map(x => [x.request_id, x.telegram]));
    const mine = new Set(c.data.map(x => x.request_id));
    state.ratings = new Map((e2.data || []).map(x => [x.helper_id, { avg: x.avg_rating, cnt: x.cnt }]));
    const nextRequests = a.data.map(r => fromRow(r, contacts, mine));
    const nextReviews = new Map(d.data.map(x => [x.request_id, { rating: x.rating, tags: x.tags || [], body: x.review_text }]));
    detectNotificationChanges(nextRequests, nextReviews);
    state.requests = nextRequests;
    state.reviews = nextReviews;
    state.loading = false;
    triggerRender();
    if (state.view === "profile") loadProfileExtras();
    if (state.view === "stats") loadStats();
    if (state.view === "mod") loadModReviews();
  } catch (e) {
    toast(friendly(e));
  } finally {
    state.loading = false;
  }
}

export async function call(name, args, okMsg) {
  try {
    const { data, error } = await db.rpc(name, args);
    if (error) { toast(friendly(error)); await refresh(); return null; }
    if (okMsg) toast(okMsg);
    await refresh();
    return data ?? true;
  } catch (e) {
    toast(friendly(e));
    return null;
  }
}

export const takeOn = id => call("take_request", { p_id: Number(id) }, "Вы взяли запрос. Telegram открыт");
export const release = id => call("release_request", { p_id: Number(id) }, "Запрос возвращён в ленту");
export const approve = id => call("mod_approve", { p_id: Number(id) }, "Запрос возвращён в ленту");

export async function cancelReq(id) {
  if (!confirm("Отменить запрос? Он исчезнет из ленты.")) return;
  await call("cancel_request", { p_id: Number(id) }, "Запрос отменён");
}

export async function report(id) {
  const s = await call("report_request", { p_id: Number(id) });
  if (s) toast(s === "under_review" ? "Запрос скрыт и ушёл на проверку" : "Жалоба отправлена");
}

export async function removeReq(id) {
  if (!confirm("Удалить запрос навсегда?")) return;
  await call("mod_delete", { p_id: Number(id) }, "Запрос удалён");
}

export async function showPhoto(id) {
  try {
    const { data, error } = await db.from("request_proofs").select("image").eq("request_id", Number(id)).maybeSingle();
    if (error) { toast(friendly(error)); return; }
    if (!data || !String(data.image).startsWith("data:image/jpeg;base64,")) { toast("Фото недоступно"); return; }
    $("photo-img").src = data.image;
    $("photo-modal").hidden = false;
  } catch (e) {
    toast(friendly(e));
  } finally {
    state.loading = false;
  }
}

export async function delProof(id) {
  if (!confirm("Удалить фото у этого отзыва?")) return;
  await call("mod_remove_proof", { p_id: Number(id) }, "Фото удалено");
}
