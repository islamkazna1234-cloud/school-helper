import { TAGS_GOOD, TAGS_LOW } from "../config.js";
import { $, esc, toast, compressImage } from "../utils.js";
import { state, findRequest } from "../state.js";
import { call } from "../api.js";

export function renderReviewForm() {
  const rv = state.rv;
  $("rv-stars").innerHTML = [1, 2, 3, 4, 5].map(n =>
    `<button type="button" class="star ${n <= rv.rating ? "on" : ""}" data-action="star" data-n="${n}" role="radio" aria-checked="${n === rv.rating}" aria-label="Rate ${n} star${n > 1 ? "s" : ""}">★</button>`
  ).join("");
  const list = !rv.rating ? [] : rv.rating >= 4 ? TAGS_GOOD : TAGS_LOW;
  $("rv-tags").innerHTML = list.map(t =>
    `<button type="button" class="chip ${rv.tags.includes(t) ? "on" : ""}" data-action="rtag" data-tag="${esc(t)}" aria-pressed="${rv.tags.includes(t)}">${esc(t)}</button>`
  ).join("");
  $("rv-tags-wrap").hidden = !list.length;
  $("rv-submit").disabled = !rv.rating || rv.busy;
}

export function openReview(id) {
  state.resolvingId = Number(id);
  state.rv = { rating: 0, tags: [], image: null, busy: false };
  $("rv-helper").textContent = (findRequest(id) || {}).helper || "помощник";
  $("rv-text").value = "";
  $("rv-count").textContent = "0/200";
  $("rv-file").value = "";
  $("rv-photo-box").hidden = true;
  renderReviewForm();
  $("review-modal").hidden = false;
  const first = $("rv-stars").querySelector(".star");
  if (first) first.focus();
}

export function closeReview() {
  state.resolvingId = null;
  $("review-modal").hidden = true;
}

export function pickStar(n) {
  state.rv.rating = Number(n);
  const list = state.rv.rating >= 4 ? TAGS_GOOD : TAGS_LOW;
  state.rv.tags = state.rv.tags.filter(t => list.includes(t));
  renderReviewForm();
}

export function pickTag(tag) {
  if (state.rv.tags.includes(tag)) state.rv.tags = state.rv.tags.filter(t => t !== tag);
  else if (state.rv.tags.length < 3) state.rv.tags.push(tag);
  else toast("Можно выбрать не больше 3");
  renderReviewForm();
}

export function clearPreview() {
  state.rv.image = null;
  $("rv-file").value = "";
  $("rv-photo-box").hidden = true;
}

export async function onPhotoPicked(e) {
  const f = e.target.files[0];
  if (!f) return;
  try {
    state.rv.image = await compressImage(f);
    $("rv-preview").src = state.rv.image;
    $("rv-photo-box").hidden = false;
  } catch (err) {
    clearPreview();
    toast(err.message);
  }
}

export async function confirmReview() {
  const id = state.resolvingId;
  if (!id || !state.rv.rating || state.rv.busy) return;
  state.rv.busy = true;
  renderReviewForm();
  const pts = await call("resolve_request", {
    p_id: id,
    p_rating: state.rv.rating,
    p_tags: state.rv.tags,
    p_text: $("rv-text").value.trim(),
    p_image: state.rv.image
  });
  state.rv.busy = false;
  if (pts === null) { renderReviewForm(); return; }
  closeReview();
  toast(Number(pts) > 0 ? "Запрос закрыт. Помощник получил +" + pts + " баллов!" : "Спасибо за отзыв! Запрос закрыт.");
}
