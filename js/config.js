export const SUPABASE_URL = "https://wefqmswlxazmqfzaouat.supabase.co";
export const SUPABASE_KEY = "sb_publishable_KcDTzUvK4vr3aE1YRoUnfQ_APgSM5y0";

export const RULES_KEY = "schoolhelp.rules.v1";
export const POST_KEY = "schoolhelp.lastpost.v1";
export const THEME_KEY = "schoolhelp.theme.v1";
export const SUBJECTS_KEY_PREFIX = "schoolhelp.subjects.v1.";
export const NOTIF_KEY_PREFIX = "schoolhelp.notifications.v1.";

export const COOLDOWN_S = 60;
export const MAX_ACTIVE = 3;
export const RETURN_H = 24;
export const POINTS = 10;

export const SUBJECTS = [
  "Математика", "Физика", "Информатика", "Химия", "Биология",
  "История", "География", "Русский язык", "Казахский язык", "Английский язык", "Другое"
];
export const HELPER_SUBJECTS = SUBJECTS.filter(s => s !== "Другое");

export const STATUS_LABEL = {
  open: "🟢 Ищет помощь",
  in_progress: "🟡 В процессе",
  resolved: "✅ Решено",
  under_review: "🚩 На проверке"
};

export const TAGS_GOOD = ["Объяснил понятно", "Помог разобраться", "Быстро ответил", "Был вежлив", "Терпеливо объяснял"];
export const TAGS_LOW = ["Объяснение было непонятным", "Долго отвечал", "Не помог по теме"];

export const THEME_LABELS = {
  auto: "🎨 Тема: Авто",
  light: "☀️ Тема: Светлая",
  dark: "🌙 Тема: Тёмная"
};
