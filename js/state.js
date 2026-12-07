import {
  SUPABASE_URL, SUPABASE_KEY, RULES_KEY, POST_KEY, COOLDOWN_S, RETURN_H
} from "./config.js";
import { lsGet, sanitizeSubjects, loadSavedSubjects, saveLocalSubjects } from "./utils.js";

export const configured = !/YOUR-/.test(SUPABASE_URL + SUPABASE_KEY);
export const db = (configured && window.supabase)
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;

export const state = {
  rulesOk: lsGet(RULES_KEY) === "1",
  loading: false,
  currentUser: null,
  requests: [],
  view: "feed",
  filterSubject: "",
  mineTab: "asked",
  editingId: null,
  resolvingId: null,
  lastSweep: 0,
  myPoints: 0,
  board: [],
  stats: null,
  reviews: new Map(),
  ratings: new Map(),
  myReviews: null,
  modReviews: [],
  loginSubjects: [],
  profileSubjects: [],
  notifications: [],
  seenSnapshot: null,
  rv: { rating: 0, tags: [], image: null, busy: false }
};

let _render = () => {};
export function setRenderFn(fn) { _render = fn; }
export function triggerRender() { _render(); }

export const findRequest = id => state.requests.find(r => r.id === Number(id));

export const activeCount = () =>
  state.requests.filter(r => r.authorId === state.currentUser.id && (r.status === "open" || r.status === "in_progress")).length;

export const cooldownLeft = () =>
  Math.max(0, COOLDOWN_S - Math.floor((Date.now() - Number(lsGet(POST_KEY) || 0)) / 1000));

export const hoursLeft = r =>
  Math.max(1, Math.ceil((r.claimedAt + RETURN_H * 3600000 - Date.now()) / 3600000));

export function applyUserProfile(p) {
  const dbSubjects = sanitizeSubjects(p.helper_subjects);
  const localSubjects = loadSavedSubjects(p.id);
  const merged = dbSubjects.length ? dbSubjects : localSubjects;
  if (dbSubjects.length) saveLocalSubjects(p.id, dbSubjects);
  state.currentUser = {
    id: p.id,
    name: p.name,
    grade: p.grade,
    nickname: p.name + ", " + p.grade,
    isMod: !!p.is_moderator,
    subjects: merged
  };
  state.profileSubjects = [...merged];
  if (state.filterSubject === "__MINE__" && !state.currentUser.subjects.length) {
    state.filterSubject = "";
  }
}
