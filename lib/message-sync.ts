import type { Message } from './types';

export type MessagePatch = Partial<Message> & Pick<Message, 'id'>;

function isSameMessage(a: Message, b: Message): boolean {
  return (
    a.id === b.id &&
    a.sender_id === b.sender_id &&
    a.recipient_id === b.recipient_id &&
    a.content === b.content &&
    (a.media_url ?? null) === (b.media_url ?? null) &&
    (a.media_type ?? null) === (b.media_type ?? null) &&
    a.is_request === b.is_request &&
    (a.read_at ?? null) === (b.read_at ?? null) &&
    a.created_at === b.created_at
  );
}

function sortMessages(messages: Message[]): Message[] {
  return [...messages].sort((a, b) => {
    const timeA = Date.parse(a.created_at);
    const timeB = Date.parse(b.created_at);
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
      return timeA - timeB;
    }
    return a.id.localeCompare(b.id);
  });
}

function toCompleteMessage(patch: MessagePatch): Message | null {
  if (
    typeof patch.sender_id !== 'string' ||
    typeof patch.recipient_id !== 'string' ||
    typeof patch.content !== 'string' ||
    typeof patch.created_at !== 'string'
  ) {
    return null;
  }
  return {
    id: patch.id,
    sender_id: patch.sender_id,
    recipient_id: patch.recipient_id,
    content: patch.content,
    media_url: patch.media_url ?? null,
    media_type: patch.media_type ?? null,
    is_request: Boolean(patch.is_request),
    read_at: patch.read_at ?? null,
    created_at: patch.created_at,
  };
}

export function mergeMessageRecords(
  existing: Message,
  incoming: MessagePatch
): Message {
  const definedIncoming = Object.fromEntries(
    Object.entries(incoming).filter(([, value]) => value !== undefined)
  ) as Partial<Message>;

  const merged: Message = {
    ...existing,
    ...definedIncoming,
    // Read receipts are monotonic: once a message has been read, stale
    // snapshots or out-of-order events must never clear read_at.
    read_at: existing.read_at ?? incoming.read_at ?? null,
    // Accepted message requests only move true -> false, never back.
    is_request: Boolean(existing.is_request && (incoming.is_request ?? true)),
  };

  return isSameMessage(existing, merged) ? existing : merged;
}

export function mergeMessages(
  current: Message[],
  incoming: Message[]
): Message[] {
  if (incoming.length === 0) return current;

  const byId = new Map<string, Message>();
  let changed = false;

  for (const message of current) {
    if (!message?.id) continue;
    const existing = byId.get(message.id);
    if (existing) {
      changed = true;
      byId.set(message.id, mergeMessageRecords(existing, message));
    } else {
      byId.set(message.id, message);
    }
  }

  for (const message of incoming) {
    if (!message?.id) continue;
    const existing = byId.get(message.id);
    if (existing) {
      const merged = mergeMessageRecords(existing, message);
      if (merged !== existing) {
        byId.set(message.id, merged);
        changed = true;
      }
    } else {
      byId.set(message.id, message);
      changed = true;
    }
  }

  if (!changed) return current;
  return sortMessages([...byId.values()]);
}

export function upsertMessage(current: Message[], incoming: Message): Message[] {
  return mergeMessages(current, [incoming]);
}

export function applyMessageUpdate(
  current: Message[],
  patch: MessagePatch
): Message[] {
  const index = current.findIndex((message) => message.id === patch.id);
  if (index === -1) {
    const complete = toCompleteMessage(patch);
    return complete ? mergeMessages(current, [complete]) : current;
  }

  const existing = current[index];
  const merged = mergeMessageRecords(existing, patch);
  if (merged === existing) return current;

  return [...current.slice(0, index), merged, ...current.slice(index + 1)];
}

export function removeMessageById(
  current: Message[],
  messageId: string
): Message[] {
  const next = current.filter((message) => message.id !== messageId);
  return next.length === current.length ? current : next;
}
