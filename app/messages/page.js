'use client';
import { useEffect, useState } from 'react';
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

  async function loadData(uid) {
    const [{ data: profs }, { data: frs }, { data: msgs }] = await Promise.all([
      supabase.from('profiles').select('id, username, avatar_emoji, dm_policy, account_privacy').neq('id', uid),
      supabase.from('friendships').select('*').eq('status', 'accepted').or(`requester_id.eq.${uid},addressee_id.eq.${uid}`),
      supabase.from('messages').select('*').or(`sender_id.eq.${uid},receiver_id.eq.${uid}`).order('created_at', { ascending: true })
    ]);

    const friendIds = (frs || []).map(f => (f.requester_id === uid ? f.addressee_id : f.requester_id));
    setPeople(profs || []);
    setFriends(friendIds);
    setMessages(msgs || []);
    if (!activePeerId && profs?.length) setActivePeerId(profs[0].id);
  }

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
  }, [router]);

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
    <main className="min-h-screen bg-[#f6f7fb] text-gray-900 pb-12">
      <header className="sticky top-0 bg-white border-b border-gray-200 px-4 h-14 flex items-center justify-between max-w-3xl mx-auto">
        <Link href="/" className="font-bold text-sm text-violet-700">&larr; Back to Feed</Link>
        <span className="font-bold text-sm">Messages</span>
        <Link href="/people" className="text-xs font-semibold text-gray-600 hover:text-violet-700">People</Link>
      </header>

      <div className="max-w-3xl mx-auto px-4 py-5">
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden grid grid-cols-1 sm:grid-cols-3 min-h-[460px]">
          {/* Sidebar: Inbox vs Requests */}
          <aside className="border-b sm:border-b-0 sm:border-r border-gray-200 bg-gray-50/60">
            <div className="p-3 border-b border-gray-200 grid grid-cols-2 gap-1 bg-gray-100 m-3 rounded-xl text-xs font-semibold">
              <button onClick={() => setSubTab('inbox')} className={`py-1.5 rounded-lg ${subTab === 'inbox' ? 'bg-white text-violet-700 shadow-sm' : 'text-gray-500'}`}>Inbox</button>
              <button onClick={() => setSubTab('requests')} className={`py-1.5 rounded-lg ${subTab === 'requests' ? 'bg-white text-violet-700 shadow-sm' : 'text-gray-500'}`}>Requests ({incomingRequests.length})</button>
            </div>

            {subTab === 'requests' ? (
              <div className="divide-y divide-gray-100">
                {incomingRequests.length === 0 ? (
                  <p className="p-4 text-xs text-gray-400 text-center">No pending DM requests.</p>
                ) : incomingRequests.map(req => {
                  const sender = people.find(p => p.id === req.sender_id);
                  return (
                    <div key={req.id} className="p-3 space-y-2">
                      <p className="text-xs font-bold">{sender?.avatar_emoji || '🦊'} @{sender?.username || 'member'}</p>
                      <p className="text-xs text-gray-600 bg-white border border-gray-200 rounded-lg p-2">{req.content}</p>
                      <div className="flex gap-1.5">
                        <button onClick={() => handleRequestAction(req.id, req.sender_id, true)} className="flex-1 bg-violet-700 text-white text-xs font-semibold py-1.5 rounded-lg">Accept</button>
                        <button onClick={() => handleRequestAction(req.id, req.sender_id, false)} className="flex-1 bg-gray-200 text-gray-700 text-xs font-semibold py-1.5 rounded-lg">Decline</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {people.map(p => (
                  <button
                    key={p.id}
                    onClick={() => setActivePeerId(p.id)}
                    className={`w-full text-left px-3 py-2.5 flex items-center gap-2.5 ${activePeerId === p.id ? 'bg-violet-50 border-l-2 border-violet-700' : 'hover:bg-gray-100'}`}
                  >
                    <span className="w-8 h-8 rounded-full bg-violet-100 flex items-center justify-center">{p.avatar_emoji || '🦊'}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">@{p.username}</p>
                      <p className="text-[11px] text-gray-400">{friends.includes(p.id) ? 'Friends' : 'Member'}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </aside>

          {/* Active Chat */}
          <section className="sm:col-span-2 flex flex-col justify-between">
            <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
              <span className="text-sm font-bold">{activePeer ? `@${activePeer.username}` : 'Select a conversation'}</span>
              {activePeer && (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-violet-50 text-violet-700">
                  {friends.includes(activePeer.id) ? 'Friends' : 'DM Request'}
                </span>
              )}
            </div>

            <div className="p-4 space-y-2 flex-1 max-h-80 overflow-y-auto">
              {threadMessages.map(m => {
                const isMe = m.sender_id === me?.id;
                return (
                  <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs sm:text-sm ${isMe ? 'bg-violet-700 text-white' : 'bg-gray-100 text-gray-800'}`}>
                      {m.content}
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleSend} className="p-3 border-t border-gray-100 flex gap-2 bg-gray-50/50">
              <input
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs sm:text-sm focus:border-violet-600 focus:outline-none"
              />
              <button type="submit" className="bg-violet-700 hover:bg-violet-800 text-white text-xs font-semibold px-4 py-2 rounded-xl">Send</button>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}
