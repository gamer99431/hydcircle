'use client';

import type { PostAudience } from './types';

const options = [
  ['public', 'Public'],
  ['both', '∞'],
  ['following', 'Following'],
] as const;

export function ComposerAudienceToggle({ value, onChange, disabled }: {
  value: PostAudience;
  onChange: (audience: PostAudience) => void;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label="Post audience" className="flex items-center rounded-full border border-white/15 bg-white/5 p-1">
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          aria-label={id === 'both' ? 'Both Public and Following' : label}
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`min-h-8 rounded-full px-2.5 font-semibold leading-none transition-[background-color,color] duration-180 motion-reduce:transition-none sm:px-4 ${
            id === 'both' ? 'min-w-9 text-xl' : 'text-xs'
          } ${value === id ? 'bg-white text-black' : 'text-white/70 hover:text-white'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
