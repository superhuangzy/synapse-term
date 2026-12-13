import { useCallback, useState, type RefObject } from 'react';

import type { TerminalSearchCommand, TerminalSearchResults } from '../terminal/terminal-view.js';

/**
 * 终端搜索：开关、查询词、步进指令与结果计数。
 * 输入框 ref 由组合层持有并传入，聚焦时机与原实现一致。
 */
export function useTerminalSearch({
  closeTransientOverlays,
  inputRef,
  requestTerminalFocus,
  sessionsCount,
}: {
  closeTransientOverlays: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
  requestTerminalFocus: () => void;
  sessionsCount: number;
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
  const [terminalSearch, setTerminalSearch] = useState('');
  const [searchCommand, setSearchCommand] = useState<TerminalSearchCommand | undefined>();
  const [searchResults, setSearchResults] = useState<TerminalSearchResults>({
    resultIndex: -1,
    resultCount: 0,
  });

  const openSearch = useCallback((): void => {
    if (sessionsCount === 0) return;
    closeTransientOverlays();
    setIsSearchOpen(true);
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }, [closeTransientOverlays, inputRef, sessionsCount]);

  const closeSearch = useCallback((): void => {
    setIsSearchOpen(false);
    setTerminalSearch('');
    setSearchResults({ resultIndex: -1, resultCount: 0 });
    requestTerminalFocus();
  }, [requestTerminalFocus]);

  const triggerSearchStep = useCallback((direction: 'next' | 'prev'): void => {
    setSearchCommand((current) => ({ id: (current?.id ?? 0) + 1, direction }));
  }, []);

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
