import { createDemoState } from "./data.js";

const STORAGE_KEY = "kormochitro.prototype.v1";
let state = null;
let mode = "demo";

function readDemoState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : createDemoState();
  } catch (error) {
    console.warn("Could not read saved prototype data; restoring demo data.", error);
    return createDemoState();
  }
}

export function loadState() {
  if (mode === "cloud") return state;
  if (!state) state = readDemoState();
  return state;
}

export function saveState() {
  if (mode === "cloud") throw new Error("Connected workspace changes must be saved through Supabase.");
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  window.dispatchEvent(new CustomEvent("kormochitro:changed"));
}

export function getState() { return loadState(); }
export function updateState(mutator) {
  if (mode === "cloud") throw new Error("Use a connected workspace action for this change.");
  const current = loadState();
  const result = mutator(current);
  saveState();
  return result;
}
export function resetState() {
  if (mode === "cloud") throw new Error("Demo data cannot be reset from a connected account.");
  state = createDemoState();
  saveState();
  return state;
}
export function setSessionUser(userId) {
  if (mode === "cloud") return;
  updateState(s => { s.sessionUserId = userId; });
}
export function getCurrentUser() {
  const s = loadState();
  return s?.users?.find(u => u.id === s.sessionUserId) || null;
}
export function setCloudWorkspace(workspace) {
  mode = "cloud";
  state = workspace;
  window.dispatchEvent(new CustomEvent("kormochitro:changed"));
}
export function useDemoWorkspace() {
  mode = "demo";
  state = readDemoState();
  state.sessionUserId = null;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
export function isCloudMode() { return mode === "cloud"; }
export function uid(prefix = "id") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
