import { useCallback, useEffect, useState } from 'react';
import { notificationApi } from '../services/api';

/**
 * The bell's number: how many of this person's notifications are unread. Rechecks every minute
 * while the tab is visible, when the tab comes back into view, and when `refreshKey` changes
 * (pass the panel's open state so closing it updates the count).
 */
export function useUnreadNotifications(refreshKey) {
  const [count, setCount] = useState(0);
  const load = useCallback(() => {
    notificationApi.getNotifications()
      .then((res) => setCount(Number(res?.unreadCount ?? (res?.data || []).filter((n) => !n.read).length) || 0))
      .catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) load(); }, 60000);
    const onVisible = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [load]);
  return count;
}
