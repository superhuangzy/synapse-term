import { useLayoutEffect, useMemo, useRef, useState } from 'react';

export function useClipboardFeedback(value: string | undefined, context: unknown) {
  const target = useMemo(() => ({}), [context, value]);
  const currentTarget = useRef<object | undefined>(target);
  const inFlight = useRef(false);
  const attempt = useRef<object | undefined>(undefined);
  const timer = useRef<ReturnType<typeof globalThis.setTimeout> | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<'success' | 'unavailable' | 'failed'>();

  useLayoutEffect(() => {
    currentTarget.current = target;
    setFeedback(undefined);
    return () => {
      currentTarget.current = undefined;
      globalThis.clearTimeout(timer.current);
    };
  }, [target]);

  const copy = async (): Promise<void> => {
    if (value === undefined || inFlight.current || currentTarget.current !== target) return;
    inFlight.current = true;
    const currentAttempt = {};
    attempt.current = currentAttempt;
    globalThis.clearTimeout(timer.current);
    setFeedback(undefined);
    setPending(true);
    try {
      const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
      if (typeof clipboard?.writeText !== 'function') {
        setFeedback('unavailable');
        return;
      }
      await clipboard.writeText(value);
      if (currentTarget.current !== target) return;
      setFeedback('success');
      timer.current = globalThis.setTimeout(() => {
        if (currentTarget.current === target && attempt.current === currentAttempt) {
          setFeedback(undefined);
        }
      }, 1_800);
    } catch {
      if (currentTarget.current === target) setFeedback('failed');
    } finally {
      inFlight.current = false;
      if (currentTarget.current !== undefined) setPending(false);
    }
  };

  return {
    copy,
    pending,
    copied: feedback === 'success',
    error:
      feedback === 'unavailable'
        ? '当前环境无法访问剪贴板，请重试。'
        : feedback === 'failed'
          ? '复制失败，请重试。'
          : undefined,
  };
}
