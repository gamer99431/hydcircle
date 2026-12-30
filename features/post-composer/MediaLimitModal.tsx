'use client';

import { ComposerDialog } from './ComposerDialog';

export function MediaLimitModal({ onClose }: { onClose: () => void }) {
  return (
    <ComposerDialog modal label="Media limit" onClose={onClose}>
      <p className="text-center font-medium">You can&apos;t select more than 10 media files.</p>
      <button
        type="button"
        onClick={onClose}
        className="mt-5 min-h-11 w-full rounded-full bg-white text-sm font-bold text-black active:opacity-80"
      >
        OK
      </button>
    </ComposerDialog>
  );
}
