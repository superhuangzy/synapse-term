import { useEffect, useState, useSyncExternalStore } from 'react';

import type { UpdateApi, UpdateState } from '../../shared/update-contracts.js';

// null 表示正在读取，undefined 表示首次读取失败。后续事件可恢复两种状态。
function createStore(api: UpdateApi) {
  const listeners = new Set<() => void>();
  let state: UpdateState | null | undefined = null;
  let stop: (() => void) | undefined;
  function publish(next: UpdateState | undefined) {
    state = next;
    for (const notify of listeners) notify();
  }
  function subscribe(notify: () => void) {
    listeners.add(notify);
    if (listeners.size === 1) {
      let initial = true;
      const unsubscribe = api.onChanged((next) => {
        initial = false;
        publish(next);
      });
      void api.getState().then(
        (next) => {
          if (initial) publish(next);
        },
        () => {
          if (initial) publish(undefined);
        },
      );
      stop = () => {
        initial = false;
        unsubscribe();
        state = null;
      };
    }
    return () => {
      listeners.delete(notify);
      if (!listeners.size) {
        stop?.();
        stop = undefined;
      }
    };
  }
  return { subscribe, snapshot: () => state, hasUpdate: () => Boolean(state?.candidate) };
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
  return { state, error: state === undefined ? '无法读取更新状态' : error, setError };
}
