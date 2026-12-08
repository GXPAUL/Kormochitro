import { createDemoState } from "./data.js";

const STORAGE_KEY = "kormochitro.prototype.v1";
let state = null;

export function loadState() {
  if (state) return state;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    state = raw ? JSON.parse(raw) : createDemoState();
  } catch (error) {
    console.warn("Could not read saved prototype data; restoring demo data.", error);
    state = createDemoState();
  }
  return state;
}

export function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  window.dispatchEvent(new CustomEvent("kormochitro:changed"));
}

export function getState() { return loadState(); }
export function updateState(mutator) {
  const current = loadState();
  const result = mutator(current);
  saveState();
  return result;
}
export function resetState() {
  state = createDemoState();
  saveState();
  return state;
}
export function setSessionUser(userId) {
  updateState(s => { s.sessionUserId = userId; });
}
export function getCurrentUser() {
  const s = loadState();
  return s.users.find(u => u.id === s.sessionUserId) || null;
}
export function uid(prefix = "id") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
