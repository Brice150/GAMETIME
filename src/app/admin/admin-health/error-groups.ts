import { ErrorLog } from '../../core/services/admin-api.service';

export interface ErrorGroup {
  message: string;
  ids: string[];
  count: number;
  users: number;
  lastAt: number | null;
  firstAt: number | null;
  urls: string[];
  sample: ErrorLog;
}

function timeOf(log: ErrorLog): number | null {
  return log.createdAt?.toDate?.().getTime() ?? null;
}

/**
 * Regroupe les erreurs par message : une meme panne rapportee par cent
 * navigateurs se lit en une ligne. Les plus recentes passent devant.
 */
export function groupErrors(logs: ErrorLog[]): ErrorGroup[] {
  const groups = new Map<string, ErrorGroup & { userSet: Set<string> }>();
  for (const log of logs) {
    const message = (log.message || 'Erreur sans message').slice(0, 300);
    const time = timeOf(log);
    let group = groups.get(message);
    if (!group) {
      group = {
        message,
        ids: [],
        count: 0,
        users: 0,
        lastAt: time,
        firstAt: time,
        urls: [],
        sample: log,
        userSet: new Set(),
      };
      groups.set(message, group);
    }
    group.ids.push(log.id);
    group.count++;
    if (log.userId) group.userSet.add(log.userId);
    if (time && (!group.lastAt || time > group.lastAt)) {
      group.lastAt = time;
      group.sample = log;
    }
    if (time && (!group.firstAt || time < group.firstAt)) group.firstAt = time;
    const path = pathOf(log.url);
    if (path && !group.urls.includes(path) && group.urls.length < 5) {
      group.urls.push(path);
    }
  }
  return [...groups.values()]
    .map(({ userSet, ...group }) => ({ ...group, users: userSet.size }))
    .sort((a, b) => (b.lastAt ?? 0) - (a.lastAt ?? 0));
}

function pathOf(url: string | undefined): string {
  if (!url) return '';
  try {
    return new URL(url).pathname;
  } catch {
    return url.slice(0, 80);
  }
}
