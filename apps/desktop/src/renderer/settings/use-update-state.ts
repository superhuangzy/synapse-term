import { useEffect, useState, useSyncExternalStore } from 'react';

import type { UpdateApi, UpdateState } from '../../shared/update-contracts.js';

function createStore(api: UpdateApi) {
  const listeners = new Set<() => void>();
  let state: UpdateState | null | undefined = null;
  let stop: (() => void) | undefined;
  let revision = 0;
  let reading = false;
  function publish(next: UpdateState | null | undefined) {
    state = next;
    for (const notify of listeners) notify();
  }
  async function read(): Promise<void> {
    if (reading || !listeners.size) return;
    const request = ++revision;
    reading = true;
    publish(null);
    let next: UpdateState | undefined;
    try {
      next = await api.getState();
    } catch {
      next = undefined;
    }
    if (request === revision) {
      reading = false;
      publish(next);
    }
  }
  function subscribe(notify: () => void) {
    listeners.add(notify);
    if (listeners.size === 1) {
      let active = true;
      const initialRevision = revision;
      const unsubscribe = api.onChanged((next) => {
        if (!active) return;
        revision++;
        reading = false;
        publish(next);
      });
      stop = () => {
        active = false;
        revision++;
        reading = false;
        unsubscribe();
        state = null;
      };
      if (revision === initialRevision) void read();
    }
    return () => {
      listeners.delete(notify);
      if (!listeners.size) {
        stop?.();
        stop = undefined;
      }
    };
  }
  return { subscribe, read, snapshot: () => state, hasUpdate: () => Boolean(state?.candidate) };
}

const stores = new WeakMap<UpdateApi, ReturnType<typeof createStore>>();
function storeFor(api: UpdateApi) {
  let store = stores.get(api);
  if (!store) {
    store = createStore(api);
    stores.set(api, store);
  }
  return store;
}

export function useHasUpdate(api: UpdateApi) {
  const store = storeFor(api);
  return useSyncExternalStore(store.subscribe, store.hasUpdate, () => false);
}

export function useUpdateState(api: UpdateApi) {
  const store = storeFor(api);
  const state = useSyncExternalStore(store.subscribe, store.snapshot, () => null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setError(null);
  }, [state]);
  return {
    state,
    error: state === undefined ? '无法读取更新状态' : error,
    setError,
    retry: store.read,
  };
}
