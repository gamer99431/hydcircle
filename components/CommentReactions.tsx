'use client';

import { useState } from 'react';
import { ArrowUp, Plus, Search, X } from 'lucide-react';
import { isSingleEmoji } from '@/lib/comments';
import CommentDialog from './CommentDialog';

const quick = ['❤️', '😂', '🔥', '👍', '😮'];
const categories = {
  Smileys: [
    '😀 grin',
    '😃 happy',
    '😄 smile',
    '😁 beam',
    '😆 laugh',
    '😅 sweat',
    '🤣 laugh',
    '😂 joy laugh',
    '🙂 smile',
    '😉 wink',
    '😊 blush',
    '🥰 love',
    '😍 heart eyes',
    '🤩 star',
    '😘 kiss',
    '😋 yummy',
    '🤪 silly',
    '😎 cool',
    '🥳 party',
    '🥹 tears',
    '🤔 think',
    '🫡 salute',
    '🫠 melt',
    '😮 wow',
    '🤯 mind blown',
    '😱 scream',
    '🥺 please',
    '😭 cry',
    '😤 angry',
    '😴 sleep',
    '💀 dead',
    '🤡 clown',
  ],
  Hands: [
    '👍 thumbs up',
    '👎 thumbs down',
    '👏 clap',
    '🙌 celebrate',
    '🫶 heart hands',
    '🙏 thanks pray',
    '🤝 handshake',
    '👋 wave',
    '💪 strong',
    '🤌 pinch',
    '👌 ok',
    '✌️ peace',
    '🤞 luck',
    '🤟 love',
    '🤘 rock',
    '🤙 call',
    '👊 fist',
    '🫰 heart',
    '👆 up',
    '👇 down',
    '👉 right',
    '✋ stop',
    '👐 open',
    '✍️ write',
  ],
  Hearts: [
    '❤️ red love',
    '🧡 orange',
    '💛 yellow',
    '💚 green',
    '💙 blue',
    '💜 purple',
    '🖤 black',
    '🤍 white',
    '🤎 brown',
    '🩷 pink',
    '🩵 light blue',
    '🩶 grey',
    '💔 broken',
    '❤️‍🔥 fire',
    '❤️‍🩹 heal',
    '💕 two',
    '💞 spin',
    '💓 beat',
    '💗 grow',
    '💖 sparkle',
    '💘 arrow',
    '💝 gift',
    '💟 decoration',
    '❣️ love',
  ],
  Vibes: [
    '🔥 fire',
    '✨ sparkle',
    '⚡ bolt',
    '💯 hundred',
    '🎉 party',
    '🚀 rocket',
    '🏆 trophy',
    '👀 eyes',
    '🌟 star',
    '🌈 rainbow',
    '🌙 moon',
    '☀️ sun',
    '🌻 flower',
    '🌹 rose',
    '🍀 luck',
    '🦋 butterfly',
    '🐐 goat',
    '🐾 paws',
    '☕ chai coffee',
    '🍕 pizza',
    '🍿 popcorn',
    '🎵 music',
    '🎮 game',
    '💎 gem',
    '✅ check',
    '❌ cross',
    '🫧 bubbles',
    '💥 boom',
    '👑 crown',
    '🧿 nazar',
    '🎯 target',
    '🪩 disco',
  ],
};

function EmojiPicker({
  onPick,
  onClose,
}: {
  onPick: (emoji: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<keyof typeof categories>('Smileys');
  const [input, setInput] = useState('');
  const query = input.trim().toLowerCase();
  const custom = isSingleEmoji(query);
  const results = query
    ? Object.values(categories)
        .flat()
        .filter((item) => item.includes(query))
    : categories[tab];

  return (
    <CommentDialog label="Choose a reaction" onClose={onClose}>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-base font-bold">Choose a reaction</h3>
        <button
          type="button"
          className="grid size-8 place-items-center rounded-full bg-[var(--thread-pill)]"
          aria-label="Close emoji picker"
          onClick={onClose}
        >
          <X size={17} />
        </button>
      </div>
      <form
        className="flex items-center gap-2 rounded-full bg-[var(--thread-pill)] py-1.5 pr-1.5 pl-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (custom) onPick(query);
        }}
      >
        <Search size={17} className="shrink-0 text-[var(--thread-muted)]" />
        <input
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--thread-muted)]"
          aria-label="Search or type an emoji"
          placeholder="Search or type an emoji"
          maxLength={48}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button
          type="submit"
          aria-label="Use custom emoji"
          disabled={!custom}
          className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--text)] text-[var(--thread-bg)] disabled:opacity-40"
        >
          <ArrowUp size={18} />
        </button>
      </form>
      <div className="my-3 flex justify-between gap-1 text-xs font-semibold">
        {(Object.keys(categories) as (keyof typeof categories)[]).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={!query && tab === name}
            onClick={() => {
              setTab(name);
              setInput('');
            }}
            className="min-h-9 flex-1 rounded-full text-[var(--thread-muted)] aria-pressed:bg-[var(--text)] aria-pressed:text-[var(--thread-bg)]"
          >
            {name}
          </button>
        ))}
      </div>
      <div
        key={query || tab}
        className="grid h-[min(12rem,35dvh)] grid-cols-7 content-start overflow-y-auto overscroll-contain"
      >
        {custom ? (
          <button
            type="button"
            className="col-span-full flex items-center justify-center gap-3 py-3 text-sm font-semibold"
            onClick={() => onPick(query)}
          >
            React with <span className="reaction-emoji text-2xl leading-none">{query}</span>
          </button>
        ) : (
          results.map((item) => {
            const symbol = item.split(' ')[0];
            return (
              <button
                key={symbol}
                type="button"
                onClick={() => onPick(symbol)}
                className="reaction-emoji grid h-12 place-items-center rounded-xl text-2xl leading-none hover:bg-[var(--thread-pill)]"
              >
                {symbol}
              </button>
            );
          })
        )}
        {!custom && !results.length && (
          <p
            role="status"
            className="col-span-full py-5 text-center text-sm text-[var(--thread-muted)]"
          >
            Try a different search or enter one emoji.
          </p>
        )}
      </div>
    </CommentDialog>
  );
}

export default function CommentReactions({
  anchor,
  onPick,
  onClose,
}: {
  anchor: HTMLElement;
  onPick: (emoji: string) => void;
  onClose: () => void;
}) {
  const [more, setMore] = useState(false);
  return (
    <>
      <CommentDialog label="Quick reactions" anchor={anchor} onClose={onClose}>
        <div className="grid grid-cols-6 items-center p-1.5">
          {quick.map((symbol) => (
            <button
              type="button"
              key={symbol}
              className="reaction-emoji grid h-11 place-items-center rounded-full text-2xl leading-none transition hover:scale-110 hover:bg-[var(--thread-pill)]"
              onClick={() => onPick(symbol)}
            >
              {symbol}
            </button>
          ))}
          <button
            type="button"
            aria-label="More emojis"
            className="grid h-11 place-items-center"
            onClick={() => setMore(true)}
          >
            <span className="grid size-9 place-items-center rounded-full bg-[var(--thread-divider)]">
              <Plus size={21} />
            </span>
          </button>
        </div>
      </CommentDialog>
      {more && <EmojiPicker onPick={onPick} onClose={() => setMore(false)} />}
    </>
  );
}
