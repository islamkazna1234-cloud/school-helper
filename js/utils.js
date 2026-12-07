import { HELPER_SUBJECTS, SUBJECTS_KEY_PREFIX } from "./config.js";

export const $ = id => document.getElementById(id);

export const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
export const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
export const esc = escapeHtml;

export function validateTelegram(input) {
  const handle = String(input).trim().replace(/^@/, "");
  if (/^[A-Za-z0-9_]{5,32}$/.test(handle)) return handle;
  alert("Неверный Telegram-ник. Нужно 5–32 символа: латинские буквы, цифры и _ (можно с @ в начале).");
  return null;
}

export function friendly(err) {
  const m = String((err && err.message) || err || "");
  if (!navigator.onLine || /failed to fetch|networkerror|load failed|network request failed|fetch/i.test(m)) {
    return "Проверьте подключение к интернету";
  }
  return m || "Что-то пошло не так. Попробуйте ещё раз";
}

export function toast(msg) {
  const t = $("toast");
  if (!t) return;
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove("show"), 3000);
}

export function ago(ts) {
  const m = Math.max(1, Math.round((Date.now() - ts) / 60000));
  if (m < 60) return m + " мин назад";
  const h = Math.round(m / 60);
  return h < 24 ? h + " ч назад" : Math.round(h / 24) + " дн. назад";
}

export const stars = n => "★".repeat(n) + "☆".repeat(5 - n);

export function sanitizeSubjects(list) {
  if (!Array.isArray(list)) return [];
  const allowed = new Set(HELPER_SUBJECTS);
  return [...new Set(list.map(x => String(x)).filter(s => allowed.has(s)))];
}

export function loadSavedSubjects(userId) {
  if (!userId) return [];
  try {
    const raw = lsGet(SUBJECTS_KEY_PREFIX + userId);
    return sanitizeSubjects(raw ? JSON.parse(raw) : []);
  } catch {
    return [];
  }
}

export function saveLocalSubjects(userId, list) {
  if (!userId) return;
  lsSet(SUBJECTS_KEY_PREFIX + userId, JSON.stringify(sanitizeSubjects(list)));
}

export function compressImage(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/") || file.type === "image/svg+xml") {
      return reject(new Error("Подходит только фото (JPG, PNG, WebP)"));
    }
    if (file.size > 10 * 1024 * 1024) {
      return reject(new Error("Фото слишком большое (больше 10 МБ)"));
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      let max = 1000, q = 0.7;
      for (let i = 0; i < 6; i++) {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * k));
        c.height = Math.max(1, Math.round(img.height * k));
        const g = c.getContext("2d");
        g.fillStyle = "#fff";
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        const out = c.toDataURL("image/jpeg", q);
        if (out.length <= 150000) return resolve(out);
        max = Math.round(max * 0.8);
        q = Math.max(0.4, q - 0.08);
      }
      reject(new Error("Не удалось уменьшить фото. Выберите другое"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Не удалось открыть фото"));
    };
    img.src = url;
  });
}
