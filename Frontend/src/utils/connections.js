import { useEffect, useSyncExternalStore } from "react";
import {
  fetchConnectStatusApi,
<<<<<<< HEAD
  fetchConnectStatusBatchApi,
=======
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07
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
<<<<<<< HEAD

/* Cards ask for their status one by one; collect those asks for a moment and
   send them as one request (falls back to single calls on an older backend). */
let queue = new Map(); // id -> { resolve }
let timer = null;
const single = (targetId) =>
  fetchConnectStatusApi(targetId)
=======
export const loadConnection = (targetId, force = false) => {
  if (!targetId) return Promise.resolve(null);
  const cached = state.byTarget[targetId];
  if (cached && !cached.loading && !force) return Promise.resolve(cached);
  if (inflight.has(targetId)) return inflight.get(targetId);
  if (!cached) putTarget(targetId, { loading: true });
  const p = fetchConnectStatusApi(targetId)
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07
    .then((data) => {
      applyResult(targetId, data);
      return data;
    })
    .catch(() => {
      putTarget(targetId, { loading: false, error: true });
      return null;
<<<<<<< HEAD
    });

const flush = async () => {
  timer = null;
  const batch = queue;
  queue = new Map();
  const ids = [...batch.keys()];
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    let statuses = null;
    try {
      statuses = await fetchConnectStatusBatchApi(chunk);
    } catch {
      statuses = null;
    }
    for (const id of chunk) {
      const waiter = batch.get(id);
      if (statuses && statuses[id]) {
        applyResult(id, statuses[id]);
        waiter.resolve(statuses[id]);
      } else if (statuses) {
        // unknown or hidden profile
        putTarget(id, { loading: false, error: true });
        waiter.resolve(null);
      } else {
        waiter.resolve(await single(id));
      }
    }
  }
};

export const loadConnection = (targetId, force = false) => {
  if (!targetId) return Promise.resolve(null);
  const cached = state.byTarget[targetId];
  if (cached && !cached.loading && !force) return Promise.resolve(cached);
  if (inflight.has(targetId)) return inflight.get(targetId);
  if (!cached) putTarget(targetId, { loading: true });
  const p = (force
    ? single(targetId)
    : new Promise((resolve) => {
        queue.set(targetId, { resolve });
        if (!timer) timer = setTimeout(flush, 30);
      })
  ).finally(() => inflight.delete(targetId));
=======
    })
    .finally(() => inflight.delete(targetId));
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07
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
