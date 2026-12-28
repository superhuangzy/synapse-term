import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';

import type { TerminalSearchCommand, TerminalSearchResults } from '../terminal/terminal-view.js';

/**
 * 终端搜索：开关、查询词、步进指令与结果计数。
 * 首次打开时在本次提交聚焦，避免延迟的回调抢走后续弹层的焦点。
 */
export function useTerminalSearch({
  closeTransientOverlays,
  hasActiveSession,
  inputRef,
  requestTerminalFocus,
}: {
  closeTransientOverlays: () => void;
  hasActiveSession: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  requestTerminalFocus: () => void;
}): {
  closeSearch: () => void;
  isSearchOpen: boolean;
  openSearch: () => void;
  searchCommand: TerminalSearchCommand | undefined;
  searchResults: TerminalSearchResults;
  setSearchResults: (results: TerminalSearchResults) => void;
  setTerminalSearch: (query: string) => void;
  terminalSearch: string;
  triggerSearchStep: (direction: 'next' | 'prev') => void;
} {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [terminalSearch, setQuery] = useState('');
  const sequence = useRef(0);
  const [searchCommand, setSearchCommand] = useState<TerminalSearchCommand | undefined>();
  const [searchResults, setSearchResults] = useState<TerminalSearchResults>({
    resultIndex: -1,
    resultCount: 0,
  });

  const focusInput = useCallback((): void => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [inputRef]);

  useLayoutEffect(() => {
    if (isSearchOpen) focusInput();
  }, [isSearchOpen, focusInput]);

  const openSearch = useCallback((): void => {
    if (!hasActiveSession) return;
    closeTransientOverlays();
    if (isSearchOpen) focusInput();
    else setIsSearchOpen(true);
  }, [closeTransientOverlays, focusInput, hasActiveSession, isSearchOpen]);

  const setTerminalSearch = useCallback((query: string): void => {
    setSearchCommand(undefined);
    setQuery(query);
  }, []);

  const closeSearch = useCallback((): void => {
    setIsSearchOpen(false);
    setTerminalSearch('');
    setSearchResults({ resultIndex: -1, resultCount: 0 });
    requestTerminalFocus();
  }, [requestTerminalFocus, setTerminalSearch]);

  const triggerSearchStep = useCallback(
    (direction: 'next' | 'prev'): void => {
      if (!terminalSearch) return;
      setSearchCommand({ id: ++sequence.current, direction });
    },
    [terminalSearch],
  );

  return {
    closeSearch,
    isSearchOpen,
    openSearch,
    searchCommand,
    searchResults,
    setSearchResults,
    setTerminalSearch,
    terminalSearch,
    triggerSearchStep,
  };
}
