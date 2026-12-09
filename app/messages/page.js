'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function MessagesPage() {
  const router = useRouter();
  const [me, setMe] = useState(null);
  const [people, setPeople] = useState([]);
  const [friends, setFriends] = useState([]);
  const [messages, setMessages] = useState([]);
  const [subTab, setSubTab] = useState('inbox'); // 'inbox' or 'requests'
  const [activePeerId, setActivePeerId] = useState(null);
  const [text, setText] = useState('');

  const loadData = useCallback(async (uid) => {
    const [{ data: profs }, { data: frs }, { data: msgs }] = await Promise.all([
      supabase.from('profiles').select('id, username, avatar_emoji, dm_policy, account_privacy').neq('id', uid),
      supabase.from('friendships').select('*').eq('status', 'accepted').or(`requester_id.eq.${uid},addressee_id.eq.${uid}`),
      supabase.from('messages').select('*').or(`sender_id.eq.${uid},receiver_id.eq.${uid}`).order('created_at', { ascending: true })
    ]);

    const friendIds = (frs || []).map(f => (f.requester_id === uid ? f.addressee_id : f.requester_id));
    setPeople(profs || []);
    setFriends(friendIds);
    setMessages(msgs || []);
    if (profs?.length) {
      setActivePeerId(prev => prev || profs[0].id);
    }
  }, []);

  useEffect(() => {
    let channel;
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return router.push('/signup');
      setMe(user);
      loadData(user.id);

      // Listen for live incoming messages
      channel = supabase
        .channel('hydcircle-dms')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => {
          loadData(user.id);
        })
        .subscribe();
    });
    return () => { if (channel) supabase.removeChannel(channel); };
  }, [router, loadData]);

  const incomingRequests = messages.filter(m => m.receiver_id === me?.id && m.status === 'pending');

  async function handleSend(e) {
    e.preventDefault();
    if (!text.trim() || !activePeerId || !me) return;
    const peer = people.find(p => p.id === activePeerId);
    const isFriend = friends.includes(activePeerId);
    const hasAcceptedThread = messages.some(
      m => m.status === 'accepted' &&
        ((m.sender_id === me.id && m.receiver_id === activePeerId) ||
         (m.sender_id === activePeerId && m.receiver_id === me.id))
    );
    const needsRequest = !isFriend && !hasAcceptedThread && peer?.dm_policy !== 'everyone';

    await supabase.from('messages').insert({
      sender_id: me.id,
      receiver_id: activePeerId,
      content: text.trim(),
      is_request: needsRequest,
      status: needsRequest ? 'pending' : 'accepted'
    });
    setText('');
    loadData(me.id);
  }

  async function handleRequestAction(msgId, senderId, accept) {
    if (accept) {
      await supabase.from('messages').update({ status: 'accepted', is_request: false }).eq('id', msgId);
      setActivePeerId(senderId);
      setSubTab('inbox');
    } else {
      await supabase.from('messages').update({ status: 'declined' }).eq('id', msgId);
    }
    loadData(me.id);
  }

  const activePeer = people.find(p => p.id === activePeerId);
  const threadMessages = messages.filter(
    m => m.status !== 'declined' &&
      ((m.sender_id === me?.id && m.receiver_id === activePeerId) ||
       (m.sender_id === activePeerId && m.receiver_id === me?.id))
  );

  return (
    <main className="min-h-screen bg-[var(--hc-bg)] text-[var(--hc-text)] pb-[calc(2rem+env(safe-area-inset-bottom))] overflow-x-clip">
      <header className="sticky top-0 z-20 bg-[var(--hc-surface)]/95 backdrop-blur-md border-b border-[var(--hc-border)]">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center min-h-[40px] px-2 -ml-2 rounded-xl font-bold text-xs sm:text-sm text-[var(--hc-accent)] hover:bg-[var(--hc-surface-2)] transition"
          >
            &larr; Back to Feed
          </Link>
          <span className="font-bold text-sm">Messages</span>
          <Link
            href="/"
            className="inline-flex items-center min-h-[40px] px-2 -mr-2 rounded-xl text-xs font-semibold text-[var(--hc-muted)] hover:text-[var(--hc-accent)] hover:bg-[var(--hc-surface-2)] transition"
          >
            Home
          </Link>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-3 sm:px-4 py-4 sm:py-5">
        <div className="bg-[var(--hc-surface)] rounded-2xl border border-[var(--hc-border)] shadow-sm overflow-hidden grid grid-cols-1 sm:grid-cols-3 min-h-[460px]">
          {/* Sidebar: Inbox vs Requests */}
          <aside className="border-b sm:border-b-0 sm:border-r border-[var(--hc-border)] bg-[var(--hc-surface-2)]">
            <div className="p-1.5 grid grid-cols-2 gap-1 bg-[var(--hc-bg)] border border-[var(--hc-border)] m-3 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setSubTab('inbox')}
                className={`min-h-[36px] py-1.5 rounded-lg transition cursor-pointer ${
                  subTab === 'inbox'
                    ? 'bg-[var(--hc-accent)] text-white shadow-xs'
                    : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                }`}
              >
                Inbox
              </button>
              <button
                type="button"
                onClick={() => setSubTab('requests')}
                className={`min-h-[36px] py-1.5 rounded-lg transition cursor-pointer ${
                  subTab === 'requests'
                    ? 'bg-[var(--hc-accent)] text-white shadow-xs'
                    : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                }`}
              >
                Requests ({incomingRequests.length})
              </button>
            </div>

            {subTab === 'requests' ? (
              <div className="divide-y divide-[var(--hc-border)]">
                {incomingRequests.length === 0 ? (
                  <p className="p-4 text-xs text-[var(--hc-muted)] text-center">
                    No pending DM requests.
                  </p>
                ) : incomingRequests.map(req => {
                  const sender = people.find(p => p.id === req.sender_id);
                  return (
                    <div key={req.id} className="p-3 space-y-2">
                      <p className="text-xs font-bold">
                        {sender?.avatar_emoji || '🦊'} @{sender?.username || 'member'}
                      </p>
                      <p className="text-xs text-[var(--hc-muted)] bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-lg p-2">
                        {req.content}
                      </p>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleRequestAction(req.id, req.sender_id, true)}
                          className="flex-1 min-h-[36px] bg-[var(--hc-accent)] text-white text-xs font-semibold py-1.5 rounded-lg hover:opacity-90 cursor-pointer"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestAction(req.id, req.sender_id, false)}
                          className="flex-1 min-h-[36px] bg-[var(--hc-surface)] border border-[var(--hc-border)] text-[var(--hc-text)] text-xs font-semibold py-1.5 rounded-lg hover:border-rose-500/40 cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="divide-y divide-[var(--hc-border)] max-h-60 sm:max-h-[420px] overflow-y-auto">
                {people.map(p => (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => setActivePeerId(p.id)}
                    className={`w-full text-left px-3 py-2.5 min-h-[48px] flex items-center gap-2.5 transition cursor-pointer ${
                      activePeerId === p.id
                        ? 'bg-[var(--hc-accent-soft)] border-l-2 border-[var(--hc-accent)]'
                        : 'hover:bg-[var(--hc-surface)]'
                    }`}
                  >
                    <span className="w-8 h-8 rounded-full bg-[var(--hc-accent-soft)] border border-[var(--hc-accent-border)] flex items-center justify-center shrink-0">
                      {p.avatar_emoji || '🦊'}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">@{p.username}</p>
                      <p className="text-[11px] text-[var(--hc-muted)]">
                        {friends.includes(p.id) ? 'Friends' : 'Member'}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </aside>

          {/* Active Chat */}
          <section className="sm:col-span-2 flex flex-col justify-between min-w-0">
            <div className="px-4 py-3 border-b border-[var(--hc-border)] flex items-center justify-between gap-2">
              <span className="text-sm font-bold truncate">
                {activePeer ? `@${activePeer.username}` : 'Select a conversation'}
              </span>
              {activePeer && (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--hc-accent-soft)] text-[var(--hc-accent)] border border-[var(--hc-accent-border)] shrink-0">
                  {friends.includes(activePeer.id) ? 'Friends' : 'DM Request'}
                </span>
              )}
            </div>

            <div className="p-4 space-y-2 flex-1 max-h-80 overflow-y-auto">
              {threadMessages.map(m => {
                const isMe = m.sender_id === me?.id;
                return (
                  <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs sm:text-sm break-words ${
                        isMe
                          ? 'bg-[var(--hc-accent)] text-white'
                          : 'bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-[var(--hc-text)]'
                      }`}
                    >
                      {m.content}
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleSend}
              className="p-3 border-t border-[var(--hc-border)] flex gap-2 bg-[var(--hc-surface-2)]"
            >
              <input
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface)] text-[var(--hc-text)] px-3 py-2 text-xs sm:text-sm focus:border-[var(--hc-accent)] focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[40px] bg-[var(--hc-accent)] hover:opacity-90 text-white text-xs font-semibold px-4 py-2 rounded-xl transition cursor-pointer shrink-0"
              >
                Send
              </button>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}
