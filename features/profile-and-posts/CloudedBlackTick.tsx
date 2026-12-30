interface TickProps {
  followerCount?: number;
  isBlackTickVerified?: boolean;
}

export function CloudedBlackTick({ followerCount = 0, isBlackTickVerified }: TickProps) {
  if (!(followerCount >= 10_000 || isBlackTickVerified === true)) return null;
  return (
    <svg role="img" aria-label="Verified" width="19" height="19" viewBox="0 0 24 24" className="shrink-0">
      <path
        fill="#0B0B0D" stroke="rgba(255,255,255,0.48)" strokeWidth="1.25"
        d="M8.5 3.5a4 4 0 0 1 7 0 4 4 0 0 1 5 5 4 4 0 0 1 0 7 4 4 0 0 1-5 5 4 4 0 0 1-7 0 4 4 0 0 1-5-5 4 4 0 0 1 0-7 4 4 0 0 1 5-5Z"
      />
      <path d="m7.3 12 3.1 3.1 6.4-6.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
