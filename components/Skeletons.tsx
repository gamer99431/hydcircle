export function StoriesSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-xs"
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="h-3.5 w-32 animate-pulse rounded-full bg-[var(--surface-2)]" />
        <div className="h-7 w-22 animate-pulse rounded-xl bg-[var(--surface-2)]" />
      </div>
      <div className="flex items-center gap-3 overflow-hidden">
        {[0, 1, 2, 3, 4].map((idx) => (
          <div key={idx} className="flex w-16 shrink-0 flex-col items-center gap-1.5">
            <div className="h-14 w-14 animate-pulse rounded-2xl bg-[var(--surface-2)]" />
            <div className="h-2.5 w-12 animate-pulse rounded-full bg-[var(--surface-2)]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function FeedSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading community feed"
      className="space-y-4"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs space-y-3.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 animate-pulse rounded-full bg-[var(--surface-2)]" />
              <div className="space-y-1.5">
                <div className="h-3.5 w-28 animate-pulse rounded-full bg-[var(--surface-2)]" />
                <div className="h-2.5 w-20 animate-pulse rounded-full bg-[var(--surface-2)]" />
              </div>
            </div>
            <div className="h-6 w-16 animate-pulse rounded-full bg-[var(--surface-2)]" />
          </div>
          <div className="space-y-2">
            <div className="h-3.5 w-full animate-pulse rounded-full bg-[var(--surface-2)]" />
            <div className="h-3.5 w-5/6 animate-pulse rounded-full bg-[var(--surface-2)]" />
            <div className="h-3.5 w-2/3 animate-pulse rounded-full bg-[var(--surface-2)]" />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <div className="h-8 w-18 animate-pulse rounded-xl bg-[var(--surface-2)]" />
            <div className="h-8 w-20 animate-pulse rounded-xl bg-[var(--surface-2)]" />
            <div className="h-8 w-16 animate-pulse rounded-xl bg-[var(--surface-2)]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MessagesSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading direct messages"
      className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xs"
    >
      <div className="grid min-h-[540px] grid-cols-1 md:grid-cols-[260px_1fr]">
        <div className="border-b md:border-b-0 md:border-r border-[var(--border)] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="h-4 w-32 animate-pulse rounded-full bg-[var(--surface-2)]" />
            <div className="h-3 w-16 animate-pulse rounded-full bg-[var(--surface-2)]" />
          </div>
          <div className="h-10 w-full animate-pulse rounded-xl bg-[var(--surface-2)]" />
          <div className="space-y-2.5 pt-2">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="flex items-center gap-3 rounded-xl p-2"
              >
                <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-[var(--surface-2)]" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-24 animate-pulse rounded-full bg-[var(--surface-2)]" />
                  <div className="h-2.5 w-32 animate-pulse rounded-full bg-[var(--surface-2)]" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="hidden md:flex flex-col justify-between p-5">
          <div className="flex items-center gap-3 border-b border-[var(--border)] pb-3.5">
            <div className="h-9 w-9 animate-pulse rounded-full bg-[var(--surface-2)]" />
            <div className="space-y-1.5">
              <div className="h-3.5 w-28 animate-pulse rounded-full bg-[var(--surface-2)]" />
              <div className="h-2.5 w-36 animate-pulse rounded-full bg-[var(--surface-2)]" />
            </div>
          </div>
          <div className="space-y-3 py-6">
            <div className="h-10 w-56 animate-pulse rounded-2xl bg-[var(--surface-2)]" />
            <div className="ml-auto h-10 w-48 animate-pulse rounded-2xl bg-[var(--surface-2)]" />
            <div className="h-10 w-64 animate-pulse rounded-2xl bg-[var(--surface-2)]" />
          </div>
          <div className="h-11 w-full animate-pulse rounded-xl bg-[var(--surface-2)]" />
        </div>
      </div>
    </div>
  );
}

export function AppShellSkeleton() {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]/92 safe-pt safe-px">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 animate-pulse rounded-xl bg-[var(--surface-2)]" />
            <div className="h-4 w-24 animate-pulse rounded-full bg-[var(--surface-2)]" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-24 animate-pulse rounded-xl bg-[var(--surface-2)]" />
            <div className="h-9 w-9 animate-pulse rounded-xl bg-[var(--surface-2)]" />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-3 sm:px-4 py-5 space-y-4">
        <StoriesSkeleton />
        <FeedSkeleton count={2} />
      </main>
    </div>
  );
}
