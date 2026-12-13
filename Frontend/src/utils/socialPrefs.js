import { useSyncExternalStore } from "react";
import {
  fetchSocialPrefsApi,
  setInterestApi,
  blockProfileApi,
  unblockProfileApi
} from "../services/apiService";

/**
 * Tiny shared store for the signed-in member's block / interest lists,
 * so every ⋯ menu shows the same state without a context provider.
 */
let state = { loaded: false, blocked: new Set(), interested: new Set(), notInterested: new Set() };
const listeners = new Set();
const emit = (next) => {
  state = next;
  listeners.forEach((l) => l());
};

let inflight = null;
export const loadSocialPrefs = (force = false) => {
  if (state.loaded && !force) return Promise.resolve(state);
  if (!inflight) {
    inflight = fetchSocialPrefsApi()
      .then((p) =>
        emit({
          loaded: true,
          blocked: new Set((p.blocked || []).map(String)),
          interested: new Set((p.interested || []).map(String)),
          notInterested: new Set((p.notInterested || []).map(String))
        })
      )
      .catch(() => {})
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
};

export const useSocialPrefs = () =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state
  );

const without = (set, id) => {
  const next = new Set(set);
  next.delete(String(id));
  return next;
};
const withId = (set, id) => new Set(set).add(String(id));

export const setInterest = async (targetId, value) => {
  await setInterestApi(targetId, value);
  emit({
    ...state,
    interested: value === "interested" ? withId(state.interested, targetId) : without(state.interested, targetId),
    notInterested:
      value === "not_interested" ? withId(state.notInterested, targetId) : without(state.notInterested, targetId)
  });
};

export const blockProfile = async (targetId) => {
  await blockProfileApi(targetId);
  emit({
    ...state,
    blocked: withId(state.blocked, targetId),
    interested: without(state.interested, targetId),
    notInterested: without(state.notInterested, targetId)
  });
};

export const unblockProfile = async (targetId) => {
  await unblockProfileApi(targetId);
  emit({ ...state, blocked: without(state.blocked, targetId) });
};
