import { afterEach, beforeEach, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { CloudedBlackTick, PostActionMenu, ProfileFeed, ProfileHeader } from '../index';

const profile = {
  id: 'me', username: 'luffyxroy', avatar_url: '/avatar.png', avatar_icon: 'R',
  bio: 'Building in Hyderabad', role: 'founder', full_name: 'Display Name',
  interests: ['unwanted-tag'], presence: 'online', is_private: false,
};
const post = {
  id: 'text', author_id: 'me', post_type: 'text', visibility: 'public',
  content: 'A post', payload: {}, created_at: '2026-12-23T00:00:00Z', is_pinned: false,
};
let root;
beforeEach(() => {
  globalThis.window = new Window({ url: 'https://example.org/?tab=profile' });
  globalThis.document = window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.body);
});
afterEach(async () => {
  await act(() => root.unmount());
  window.close();
  delete globalThis.window;
  delete globalThis.document;
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});
const render = (Component, props) => act(async () => root.render(h(Component, props)));
const find = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const click = label => act(async () => {
  const target = all('button').find(b => b.textContent === label || b.getAttribute('aria-label') === label);
  target.click();
});

test('profile header is compact, role-free, and exposes only one handle, bio, stats and actions', async () => {
  let editing = false;
  await render(ProfileHeader, {
    profile, postCount: 4, followerCount: 12, followingCount: 7, onEdit: () => { editing = true; },
  });
  expect(find('h1').textContent).toBe('@luffyxroy');
  expect(find('img').getAttribute('src')).toBe('/avatar.png');
  expect(find('img').parentElement.className).toContain('size-[74px]!');
  expect(find('img').parentElement.className).toContain('rounded-full');
  expect(find('header p').textContent).toBe(profile.bio);
  expect(find('header p').className).toContain('text-[13px]');
  expect(document.body.innerHTML).not.toMatch(/founder|admin|online|display name|unwanted-tag|blue|verified/i);
  const box = find('[aria-label="Profile statistics"]');
  expect(box.textContent).toBe('4Posts12Followers7Following');
  for (const style of ['grid-cols-3', 'rounded-xl', 'border-white/12', 'bg-white/[0.04]', 'backdrop-blur-md']) {
    expect(box.classList.contains(style)).toBe(true);
  }
  const buttons = all('header button').filter(b => /profile$/.test(b.textContent));
  expect(buttons.map(b => b.textContent)).toEqual(['Edit profile', 'Share profile']);
  for (const button of buttons) {
    expect(button.parentElement.classList.contains('gap-2')).toBe(true);
    for (const style of ['h-7', 'flex-1', 'rounded-[8px]', 'border-0', 'bg-[#262626]',
      'hover:bg-[#333333]', 'text-[12px]', 'font-semibold', 'text-white']) {
      expect(button.classList.contains(style)).toBe(true);
    }
  }
  await click('Edit profile');
  expect(editing).toBe(true);
});

test('threshold is inclusive; a previously unlocked tick remains monochrome below 10K', async () => {
  for (const [followerCount, isBlackTickVerified, visible] of [
    [9999, false, false], [10000, false, true], [12000, false, true], [500, true, true], [0, false, false],
  ]) {
    await render(CloudedBlackTick, { followerCount, isBlackTickVerified });
    expect(!!find('svg[aria-label="Verified"]')).toBe(visible);
    if (visible) {
      expect(find('path').getAttribute('fill')).toBe('#0B0B0D');
      expect(find('path').getAttribute('stroke')).toBe('rgba(255,255,255,0.48)');
      expect(all('path')[1].getAttribute('stroke')).toBe('#fff');
      expect(document.body.innerHTML).not.toMatch(/blue/i);
    }
  }
});

test('profile stream orders pins by pin time, preserves full text, inline video, photos and promo links', async () => {
  const opened = [];
  const posts = [
    post,
    { ...post, id: 'old-pin', is_pinned: true, pinned_at: '2026-12-24', post_type: 'image', media_url: '/photo.jpg' },
    { ...post, id: 'other-user', author_id: 'another' },
    { ...post, id: 'recent', created_at: '2026-12-26', content: 'First line\nSecond line',
      post_user_tags: [{ tagged_user_id: 'tag' }], tagged_circle: { id: 'circle', name: 'Riders', description: 'Day rides' } },
    { ...post, id: 'latest-pin', created_at: '2026-12-21', is_pinned: true, pinned_at: '2026-12-25',
      post_type: 'video', media_url: '/clip.webm', payload: { duration_sec: 65 } },
  ];
  await render(ProfileFeed, {
    posts, currentUserId: 'viewer', author: profile, profilesById: { tag: { id: 'tag', username: 'tag' } },
    nowMs: Date.now(), onSelectCircle: id => opened.push(id), onSelectPerson: id => opened.push(id),
  });
  expect(all('article').map(node => node.dataset.postId)).toEqual(['latest-pin', 'old-pin', 'recent', 'text']);
  expect(posts[0].id).toBe('text');
  for (const article of all('article')) {
    expect(article.className).toContain('border-b border-white/10');
    expect(article.className).not.toMatch(/rounded|border-[xlr]/);
  }
  expect(find('article').textContent).toContain('Pinned');
  expect(find('article').textContent).toContain('1:05');
  expect(find('article video').hasAttribute('playsinline')).toBe(true);
  expect(find('img[src="/photo.jpg"]')).toBeTruthy();
  expect(document.body.textContent).toContain('First line\nSecond line');
  expect(find('[aria-label="Post actions"]')).toBeNull();
  let plays = 0;
  find('video').play = async () => { plays++; };
  await click('Play video');
  expect(plays).toBe(1);
  await click('Open @tag');
  await click('Open circle Riders');
  expect(opened).toEqual(['tag', 'circle']);
});

test('owner menu pins, unpins, saves an edit and requires in-app confirmation for deletion', async () => {
  const deleted = [];
  let updated = post;
  let dialogs = 0;
  window.confirm = window.alert = () => { dialogs++; };
  const mount = () => render(PostActionMenu, {
    post: updated, currentUserId: 'me', isLocalPreview: true,
    onPostUpdated: next => { updated = next; }, onPostDeleted: id => deleted.push(id),
  });
  const monochrome = () => expect(find('dialog[open]').outerHTML).not.toMatch(/red-|rose-|danger|crimson|#f00/i);
  await mount();
  await click('Post actions');
  expect(all('dialog button').map(b => b.textContent)).toEqual(['Pin', 'Edit', 'Delete']);
  monochrome();
  await click('Pin');
  expect(updated.is_pinned).toBe(true);
  expect(Date.parse(updated.pinned_at)).toBeGreaterThan(0);
  await mount();
  await click('Post actions');
  await click('Unpin');
  expect(updated.pinned_at).toBeNull();
  await mount();
  await click('Post actions');
  await click('Edit');
  monochrome();
  await act(async () => {
    find('textarea').value = '  Edited #chai  ';
    find('textarea').dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  await click('Save');
  expect(updated.content).toBe('Edited #chai');
  expect(updated.hashtags).toEqual(['chai']);
  await click('Post actions');
  await click('Delete');
  monochrome();
  expect(deleted).toEqual([]);
  await click('Cancel');
  expect(deleted).toEqual([]);
  await click('Post actions');
  await click('Delete');
  await click('Delete');
  expect(deleted).toEqual(['text']);
  expect(dialogs).toBe(0);
});

test('a different viewer can report or block but cannot mutate a post', async () => {
  await render(PostActionMenu, { post, currentUserId: 'staff', onReport() {}, onBlock() {} });
  await click('Post actions');
  expect(all('dialog button').map(b => b.textContent)).toEqual(['Report post', 'Block user']);
});
