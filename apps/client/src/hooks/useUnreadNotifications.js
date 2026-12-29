import { useCallback, useEffect, useState } from 'react';
import { notificationApi } from '../services/api';
import { useLiveEvent } from '../services/liveStream';

/**
 * The bell's number: how many of this person's notifications are unread.
 * Updates immediately via the shared SSE stream, when the tab comes back into view,
 * and when `refreshKey` changes.
 */
export function useUnreadNotifications(refreshKey) {
  const [count, setCount] = useState(0);
  const load = useCallback(() => {
    notificationApi.getNotifications()
      .then((res) => setCount(Number(res?.unreadCount ?? (res?.data || []).filter((n) => !n.read).length) || 0))
      .catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);
  useLiveEvent(['notification', 'notification_read', 'sync'], load);
  useEffect(() => {
    const onVisible = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { document.removeEventListener('visibilitychange', onVisible); };
  }, [load]);
  return count;
}
