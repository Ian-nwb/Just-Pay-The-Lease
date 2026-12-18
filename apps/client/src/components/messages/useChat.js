import { useCallback, useEffect, useRef, useState } from 'react';

let lastTempId = 0;

/**
 * One conversation. `load(before)` returns { messages, hasMore, ...details } and `send(body, file)` posts.
 * Messages appear at once and are sent in order. Keep `load` and `send` stable between renders.
 */
export function useChat({ load, send }) {
  const [chat, setChat] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState([]);
  const latest = useRef(0);
  const sending = useRef(0);
  const queue = useRef(Promise.resolve());

  const reload = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const data = await load();
      if (turn !== latest.current) return; // a newer reload is on its way
      setError('');
      setChat((old) => {
        const first = data.messages[0];
        const older = first && data.hasMore && old ? old.messages.filter((message) => message.createdAt < first.createdAt) : [];
        return { ...data, messages: [...older, ...data.messages], hasMore: older.length ? old.hasMore : Boolean(data.hasMore) };
      });
    } catch (err) {
      if (turn === latest.current) setError(err.message || 'Could not load this conversation.');
    }
  }, [load]);

  useEffect(() => { reload(); }, [reload]);

  /** For outside events. A message being sent reloads by itself, so it never shows twice. */
  const sync = useCallback(() => { if (!sending.current) reload(); }, [reload]);

  const loadOlder = async () => {
    const data = await load(chat.messages[0].createdAt);
    setChat((old) => ({ ...old, messages: [...data.messages, ...old.messages], hasMore: data.hasMore }));
  };

  const post = (item) => {
    sending.current += 1;
    setPending((list) => [...list.filter(({ id }) => id !== item.id), { ...item, failed: '' }]);
    const run = async () => {
      let result;
      try {
        result = await send(item.body, item.file);
      } catch (err) {
        sending.current -= 1;
        setPending((list) => list.map((other) => (other.id === item.id ? { ...other, failed: err.message || 'Not sent' } : other)));
        return undefined;
      }
      sending.current -= 1;
      await reload();
      setPending((list) => list.filter(({ id }) => id !== item.id));
      return result;
    };
    queue.current = queue.current.then(run);
    return queue.current;
  };

  return {
    chat, error, pending, reload, sync, loadOlder,
    send: (body, file = null) => post({ id: `new-${++lastTempId}`, body, file, createdAt: new Date().toISOString() }),
    retry: post,
    discard: (id) => setPending((list) => list.filter((item) => item.id !== id)),
  };
}
