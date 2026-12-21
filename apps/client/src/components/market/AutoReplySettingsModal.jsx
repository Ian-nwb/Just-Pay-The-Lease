import React, { useEffect, useState } from 'react';
import { Bot, Loader2 } from 'lucide-react';
import { useMarket } from './MarketContext';
import { FieldError, MarketModal, ModalHeader, Spinner } from './MarketUI';
import { marketApi } from '../../services/marketApi';

/** Host auto-reply: answers the first message of a new inquiry. The thread stays unread for the host. */
export function AutoReplySettingsModal({ onClose }) {
  const market = useMarket();
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    marketApi.getAutoReply()
      .then((data) => { if (!cancelled) setSettings({ enabled: data.enabled, message: data.message || '' }); })
      .catch((loadError) => { if (!cancelled) setError(loadError.message || 'Could not load your auto-reply.'); });
    return () => { cancelled = true; };
  }, []);

  const save = async (event) => {
    event.preventDefault();
    if (settings.enabled && !settings.message.trim()) {
      setError('Write the message before turning auto-reply on.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await marketApi.saveAutoReply({ enabled: settings.enabled, message: settings.message.trim() });
      market.toast.success(settings.enabled ? 'Auto-reply is on.' : 'Auto-reply is off.');
      onClose();
    } catch (saveError) {
      setError(saveError.message || 'Could not save.');
      setSaving(false);
    }
  };

  return (
    <MarketModal open onClose={saving ? undefined : onClose} labelledBy="auto-reply-title" size="md">
      <ModalHeader id="auto-reply-title" title="Automated inquiry reply" subtitle="Sent once, when someone writes to you about a listing for the first time." onClose={saving ? undefined : onClose} />
      {!settings && !error && <div className="p-6"><Spinner label="Loading" /></div>}
      {!settings && error && <p role="alert" className="p-6 text-sm text-danger-ink">{error}</p>}
      {settings && (
        <form onSubmit={save} className="space-y-4 px-5 py-4">
          <label className="flex items-center justify-between gap-4 rounded-xl border border-line p-3.5">
            <span className="flex items-center gap-2.5">
              <Bot className="h-5 w-5 text-ink-muted" aria-hidden="true" />
              <span>
                <span className="block text-sm font-medium text-ink-strong">Auto-reply</span>
                <span className="block text-xs text-ink-muted">{settings.enabled ? 'On' : 'Off'}</span>
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={settings.enabled}
              onChange={(event) => setSettings((current) => ({ ...current, enabled: event.target.checked }))}
              className="h-5 w-9 cursor-pointer"
              aria-label="Turn auto-reply on or off"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-ink-strong">Message</span>
            <textarea
              value={settings.message}
              onChange={(event) => setSettings((current) => ({ ...current, message: event.target.value }))}
              maxLength={500}
              rows={4}
              className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm"
            />
            <span className="mt-1 block text-right text-xs text-ink-muted">{settings.message.length}/500</span>
          </label>
          <p className="rounded-lg bg-surface-hover px-3 py-2.5 text-xs text-ink-muted">
            Auto-replies are labeled “Auto-reply” in the chat. They don’t mark the conversation as read: it stays unread for you until you open it.
          </p>
          <FieldError>{error}</FieldError>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn btn-primary">{saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : 'Save'}</button>
          </div>
        </form>
      )}
    </MarketModal>
  );
}
