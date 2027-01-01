'use client';

import type { DarkTitaniumDiamondButtonProps } from './types';

/**
 * Locked #3 Dark Titanium Diamond `+` button.
 *
 * The 34px titanium squircle is rotated 45deg, while the crisp 18px plus
 * glyph is counter-rotated -45deg so it stays perfectly upright.
 */
export function DarkTitaniumDiamondButton({
  onClick,
  onOpenCreate,
}: DarkTitaniumDiamondButtonProps) {
  const handleClick = onClick ?? onOpenCreate;

  return (
    <button
      type="button"
      aria-label="Create"
      aria-haspopup="dialog"
      data-testid="bottom-nav-create"
      onClick={handleClick}
      className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center justify-self-center self-center border-0 bg-transparent p-0 transition-transform duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100"
      style={{
        width: '44px',
        height: '44px',
        padding: 0,
        border: 0,
        backgroundColor: 'transparent',
      }}
    >
      <span
        aria-hidden="true"
        data-diamond="true"
        className="dark-titanium-diamond flex shrink-0 items-center justify-center"
        style={{
          width: '34px',
          height: '34px',
          borderRadius: '10px',
          transform: 'rotate(45deg)',
          background:
            'linear-gradient(135deg, #3f3f46 0%, #1c1c1f 48%, #09090b 100%)',
          border: '1px solid rgba(255, 255, 255, 0.24)',
          boxShadow:
            'inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 6px 16px rgba(0, 0, 0, 0.55)',
        }}
      >
        <span
          aria-hidden="true"
          className="flex items-center justify-center"
          style={{
            transform: 'rotate(-45deg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            lineHeight: 0,
          }}
        >
          <svg
            width={18}
            height={18}
            viewBox="0 0 18 18"
            fill="none"
            aria-hidden="true"
            style={{ display: 'block' }}
          >
            <path
              d="M9 3.25V14.75M3.25 9H14.75"
              stroke="#ffffff"
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          </svg>
        </span>
      </span>
    </button>
  );
}
