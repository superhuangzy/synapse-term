import type { SessionSummary } from '../../preload/preload-api.js';
import { sessionPtyStatusZh } from '../i18n/zh-cn.js';
import { MIN_ID_FRAGMENT_LENGTH } from '../session-alias.js';
import { getSessionAvailability } from '../session-status.js';

function searchKey(value: string): string {
  // 同一个 Σ 在查询末尾会转成 ς，在名称中间会转成 σ。
  return value.toLowerCase().replaceAll('ς', 'σ');
}

export function matchesSessionQuery(session: SessionSummary, query: string): boolean {
  const term = searchKey(query.trim());
  if (!term) return true;
  const id = searchKey(session.id);
  if (id === term || (term.length >= MIN_ID_FRAGMENT_LENGTH && id.includes(term))) return true;
  const fields = [
    session.title,
    session.terminalType,
    session.pty,
    sessionPtyStatusZh(session.pty),
    getSessionAvailability(session).label,
  ];
  return fields.some((value) => searchKey(value).includes(term));
}
