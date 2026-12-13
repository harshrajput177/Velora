import { useEffect, useSyncExternalStore } from "react";
import {
  fetchConnectStatusApi,
  sendConnectRequestApi,
  acceptConnectApi,
  declineConnectApi,
  removeConnectApi,
  fetchConnectRequestsApi
} from "../services/apiService";

/**
 * Shared connect state, so a profile header, a Connect button and the bell
 * all agree without a context provider.
 *   byTarget: targetId -> { status, count, connectable, userId, loading }
 *   inbox:    { requests, accepted, count, loaded }
 * status is one of none | outgoing | incoming | connected | self.
 */
let state = {
  byTarget: {},
  inbox: { requests: [], accepted: [], count: 0, loaded: false }
};
const listeners = new Set();
const emit = (next) => {
  state = next;
  listeners.forEach((l) => l());
};
const subscribe = (cb) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

const putTarget = (targetId, patch) =>
  emit({
    ...state,
    byTarget: { ...state.byTarget, [targetId]: { ...(state.byTarget[targetId] || {}), ...patch } }
  });

/** Applies a server answer to every cached profile that points at the same person. */
const applyResult = (targetId, data) => {
  if (!data) return;
  const byTarget = { ...state.byTarget };
  Object.entries(byTarget).forEach(([key, v]) => {
    if (key === targetId || (data.userId && v.userId === data.userId)) {
      byTarget[key] = { ...v, status: data.status, count: data.count, loading: false };
    }
  });
  byTarget[targetId] = { ...(byTarget[targetId] || {}), ...data, loading: false };
  emit({ ...state, byTarget });
};

const inflight = new Map();
export const loadConnection = (targetId, force = false) => {
  if (!targetId) return Promise.resolve(null);
  const cached = state.byTarget[targetId];
  if (cached && !cached.loading && !force) return Promise.resolve(cached);
  if (inflight.has(targetId)) return inflight.get(targetId);
  if (!cached) putTarget(targetId, { loading: true });
  const p = fetchConnectStatusApi(targetId)
    .then((data) => {
      applyResult(targetId, data);
      return data;
    })
    .catch(() => {
      putTarget(targetId, { loading: false, error: true });
      return null;
    })
    .finally(() => inflight.delete(targetId));
  inflight.set(targetId, p);
  return p;
};

export const useConnection = (targetId) => {
  const snap = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (targetId) loadConnection(String(targetId));
  }, [targetId]);
  return snap.byTarget[String(targetId)] || { loading: true };
};

export const useConnectInbox = () => useSyncExternalStore(subscribe, () => state).inbox;

export const loadConnectInbox = async () => {
  try {
    const data = await fetchConnectRequestsApi();
    emit({
      ...state,
      inbox: {
        requests: data.requests || [],
        accepted: data.accepted || [],
        count: data.count || 0,
        loaded: true
      }
    });
  } catch {
    emit({ ...state, inbox: { ...state.inbox, loaded: true } });
  }
};

const dropRequest = (userId) =>
  emit({
    ...state,
    inbox: {
      ...state.inbox,
      requests: state.inbox.requests.filter((r) => String(r.userId) !== String(userId))
    }
  });

const act = (api) => async (targetId) => {
  const id = String(targetId);
  const data = await api(id);
  applyResult(id, data);
  return data;
};

export const sendConnect = act(sendConnectRequestApi);
export const cancelOrRemoveConnect = act(removeConnectApi);

export const acceptConnect = async (targetId) => {
  const data = await act(acceptConnectApi)(targetId);
  dropRequest(data?.userId || targetId);
  emit({ ...state, inbox: { ...state.inbox, count: state.inbox.count + 1 } });
  return data;
};

export const declineConnect = async (targetId) => {
  const data = await act(declineConnectApi)(targetId);
  dropRequest(data?.userId || targetId);
  return data;
};

/** Call when a live socket event says something changed for this person. */
export const refreshConnection = (targetId) => loadConnection(String(targetId), true);

export const formatConnects = (n) => {
  const count = Number(n) || 0;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (count >= 10_000) return `${Math.round(count / 1000)}K`;
  if (count >= 1000) return `${(count / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(count);
};
