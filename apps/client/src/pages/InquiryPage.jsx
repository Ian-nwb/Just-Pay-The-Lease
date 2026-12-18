import React, { useCallback, useEffect } from 'react';
import { ChatView } from '../components/messages/ChatView';
import { useChat } from '../components/messages/useChat';
import { PublicLink } from '../components/public/PublicLink';
import { PublicPage } from '../components/public/PublicPage';
import { homeApi } from '../services/api';

const CHECK_MS = 6000;

/** The renter's side of a home inquiry. Whoever has the link can read and write here. */
export const InquiryPage = ({ inquiryKey, onNavigate }) => {
  const load = useCallback(async () => (await homeApi.getConversation(inquiryKey)).data, [inquiryKey]);
  const send = useCallback((body) => homeApi.sendMessage(inquiryKey, body), [inquiryKey]);
  const state = useChat({ load, send });
  const { chat, sync } = state;
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) sync(); }, CHECK_MS);
    const onShow = () => { if (!document.hidden) sync(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onShow); };
  }, [sync]);
  return (
    <PublicPage title="Your conversation" onNavigate={onNavigate}>
      <div className="mx-auto max-w-3xl space-y-3 px-4 py-6 sm:px-6">
        <section className="card flex h-[calc(100dvh-11rem)] min-h-[24rem] flex-col overflow-hidden">
          {chat && (
            <header className="border-b border-line px-4 py-3">
              <h1 className="title-section">{chat.listedBy}</h1>
              <p className="text-sm text-ink-muted">About <PublicLink href={`/homes/${chat.homeId}`} onNavigate={onNavigate} className="underline">{chat.headline}</PublicLink></p>
            </header>
          )}
          <ChatView state={state} onSend={(body) => state.send(body)} closedNote={chat?.closed ? 'The landlord closed this conversation.' : ''} />
        </section>
        <p className="text-xs text-ink-muted">This page is private. Keep the link to come back, and don’t share it. Never send a deposit before you’ve seen the home and signed a contract.</p>
      </div>
    </PublicPage>
  );
};
