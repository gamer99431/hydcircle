import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test';
import { Window } from 'happy-dom';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { supabase } from '@/lib/supabase';
import { ComposerForm } from '../ComposePageClient';
import { takePublication } from '../composerService';

const session = { preview: true, userId: 'author', city: 'hyderabad' };
let root;
let published;

beforeEach(async () => {
  globalThis.window = new Window({ url: 'https://example.org/compose' });
  globalThis.document = window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  published = [];
  root = createRoot(document.body);
  await act(async () => root.render(h(ComposerForm, {
    session, initialContent: '', initialAudience: 'public',
    onPublished: audience => published.push(audience),
    onCancel() {},
  })));
});

afterEach(async () => {
  await act(() => root.unmount());
  takePublication();
  window.close();
  delete globalThis.document;
  delete globalThis.window;
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

const find = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const button = text => all('button').find(b => b.textContent === text);
const click = target => act(async () => {
  (typeof target === 'string' ? button(target) : target).click();
});
const escape = () => act(async () => {
  window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
});

async function search(value) {
  const input = find('dialog[open] input');
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  await act(async () => new Promise(resolve => window.setTimeout(resolve, 230)));
}

async function attach(count) {
  const input = find('input[type=file]');
  const files = Array.from({ length: count }, (_, i) =>
    new File(['photo'], `${i}.png`, { type: 'image/png' }));
  Object.defineProperty(input, 'files', { configurable: true, value: files });
  await act(async () => input.dispatchEvent(new window.Event('change', { bubbles: true })));
}

test('the centered audience group selects exactly one of Public, Both, and Following', async () => {
  const selected = () => all('[role=group] [aria-pressed=true]').map(b => b.textContent);
  expect(selected()).toEqual(['Public']);
  for (const label of ['∞', 'Following', 'Public']) {
    await click(label);
    expect(selected()).toEqual([label]);
  }
});

test('only Media, Voice, GIF and Tag are offered, without emoji, counters or hashtag UI', () => {
  const tools = all('[role=toolbar] button');
  expect(tools.map(b => b.textContent)).toEqual(['Media', 'Voice', 'GIF', 'Tag']);
  expect(tools[2].querySelector('.lucide-star, .lucide-sparkles')).toBeNull();
  expect(document.body.innerHTML).not.toMatch(/0\/10|emoji|hashtag|lucide-smile/i);
  expect(find('textarea')).not.toBeNull();
  expect(find('[aria-label=Post]').disabled).toBe(true);
});

test('an overflowing batch leaves prior attachments intact; the limit dialog supports all exits', async () => {
  await attach(2);
  expect(all('main img')).toHaveLength(2);
  for (const dismiss of [() => click('OK'), escape, () => click(find('dialog[open]'))]) {
    await attach(9);
    expect(find('dialog[open] p').textContent).toBe("You can't select more than 10 media files.");
    expect(all('dialog[open] button').map(b => b.textContent)).toEqual(['OK']);
    await dismiss();
    expect(find('dialog[open]')).toBeNull();
    expect(all('main img')).toHaveLength(2);
  }
  await attach(8);
  expect(all('main img')).toHaveLength(10);
  await click(find('[aria-label="Remove media 1"]'));
  expect(all('main img')).toHaveLength(9);
});

test('live search toggles multiple people and swaps or clears one promo by name or description', async () => {
  await click('Tag');
  await search('@ananya');
  expect(button('@karthik_dev')).toBeUndefined();
  await click('@ananya_ai');
  await search('karthik');
  await click('@karthik_dev');
  expect(all('dialog [aria-label^="Remove @"]')).toHaveLength(2);
  await click(find('dialog [aria-label="Remove @ananya_ai"]'));
  expect(all('dialog [aria-label^="Remove @"]')).toHaveLength(1);
  await click('Tag Circle');
  await search('Ananthagiri');
  await click(find('dialog [aria-pressed=false]'));
  expect(find('dialog [aria-label^="Remove circle"]').textContent).toContain('Deccan Weekend Riders');
  await search('Irani Chai');
  await click(find('dialog [aria-pressed=false]'));
  expect(all('dialog [aria-label^="Remove circle"]')).toHaveLength(1);
  expect(find('dialog [aria-label^="Remove circle"]').textContent).toContain('Old City chai');
  await click(find('dialog [aria-pressed=true]'));
  expect(find('dialog [aria-label^="Remove circle"]')).toBeNull();
  await click(find('dialog [aria-pressed=false]'));
  await click('Done');
  expect(find('[aria-label="Remove @karthik_dev"]')).not.toBeNull();
  await click('∞');
  await click('Post');
  const { previewPost } = takePublication();
  expect(published).toEqual(['both']);
  expect(previewPost.audience).toBe('both');
  expect(previewPost.visibility).toBe('public');
  expect(previewPost.post_user_tags).toHaveLength(1);
  expect(previewPost.tagged_circle.name).toContain('Irani Chai');
  expect(previewPost.tagged_circle_id).toBe(previewPost.tagged_circle.id);
});

test('publishing sends the following audience and selected tag IDs atomically', async () => {
  const { publishPost } = await import('../composerService');
  const rpc = spyOn(supabase, 'rpc').mockResolvedValue({ data: 'post-id', error: null });
  try {
    await publishPost({
      audience: 'following', content: '  hello  ', media: [], voice: null, gif: null,
      people: [{ id: 'one' }, { id: 'two' }], circle: { id: 'circle' },
    }, { ...session, preview: false });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('publish_tagged_post', {
      p_post: expect.objectContaining({
        audience: 'following', city_slug: 'hyderabad', content: 'hello', tagged_circle_id: 'circle',
      }),
      p_tagged_user_ids: ['one', 'two'],
    });
    expect(takePublication()).toEqual({ audience: 'following' });
  } finally {
    rpc.mockRestore();
  }
});

test('publishing preserves video duration_sec on media_items and payload', async () => {
  const { publishPost } = await import('../composerService');
  const rpc = spyOn(supabase, 'rpc').mockResolvedValue({ data: 'post-id', error: null });
  const clip = new File(['video-bytes'], 'clip.mp4', { type: 'video/mp4' });
  try {
    await publishPost({
      audience: 'public',
      content: 'Reel test',
      media: [{ file: clip, type: 'video', durationSec: 42 }],
      voice: null,
      gif: null,
      people: [],
      circle: null,
    }, { ...session, preview: true });
    const { previewPost } = takePublication();
    expect(previewPost.media_items[0]?.duration_sec).toBe(42);
    expect(previewPost.payload.duration_sec).toBe(42);
  } finally {
    rpc.mockRestore();
  }
});
