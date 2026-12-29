import { describe, expect, test } from 'bun:test';
import {
  addLayer,
  createNavModel,
  DOUBLE_BACK_WINDOW_MS,
  getNavDepth,
  handleBackToDepth,
  navigateTab,
  removeLayer,
} from './app-history-core';

describe('mobile back-navigation stack model', () => {
  test('unwinds overlay -> sub-screen -> tab history -> Home', () => {
    let state = createNavModel();
    state = navigateTab(state, 'messages');
    state = addLayer(state, 'chat-thread');
    state = addLayer(state, 'gif-picker');
    expect(getNavDepth(state)).toBe(3);

    // Back closes the GIF picker overlay first.
    let step = handleBackToDepth(state, 2, 1000);
    expect(step.closedLayerIds).toEqual(['gif-picker']);
    expect(step.restoredTabs).toEqual([]);
    state = step.state;
    expect(state.activeTab).toBe('messages');
    expect(state.layers).toEqual(['chat-thread']);

    // Back closes the mobile chat thread -> stays in Messages inbox.
    step = handleBackToDepth(state, 1, 2000);
    expect(step.closedLayerIds).toEqual(['chat-thread']);
    expect(step.state.activeTab).toBe('messages');
    expect(step.state.layers).toEqual([]);

    // Back pops previous tab -> Home (For You).
    step = handleBackToDepth(step.state, 0, 3000);
    expect(step.restoredTabs).toEqual(['public']);
    expect(step.state.activeTab).toBe('public');
    expect(getNavDepth(step.state)).toBe(0);
  });

  test('deduplicates tab history and pops previous tabs in order', () => {
    let state = createNavModel();
    state = navigateTab(state, 'channels');
    state = navigateTab(state, 'channels'); // repeated tap is a no-op
    state = navigateTab(state, 'messages');
    state = navigateTab(state, 'profile');
    expect(state.tabHistory).toEqual(['public', 'channels', 'messages']);

    let step = handleBackToDepth(state, 2, 1000);
    expect(step.state.activeTab).toBe('messages');
    step = handleBackToDepth(step.state, 1, 2000);
    expect(step.state.activeTab).toBe('channels');
    step = handleBackToDepth(step.state, 0, 3000);
    expect(step.state.activeTab).toBe('public');
    expect(step.state.tabHistory).toEqual([]);
  });

  test('revisiting a tab removes its duplicate from tab history', () => {
    let state = createNavModel();
    state = navigateTab(state, 'channels');
    state = navigateTab(state, 'messages');
    state = navigateTab(state, 'channels');
    expect(state.activeTab).toBe('channels');
    expect(state.tabHistory).toEqual(['public', 'messages']);
    const step = handleBackToDepth(state, 1, 1000);
    expect(step.state.activeTab).toBe('messages');
    expect(step.state.tabHistory).toEqual(['public']);
  });

  test('non-Home tab with empty history returns to Home', () => {
    const state = createNavModel('messages');
    const step = handleBackToDepth(state, 0, 1000);
    expect(step.homeAction).toBe('go-home');
    expect(step.state.activeTab).toBe('public');
    expect(step.state.homeBackArmedUntil).toBeNull();
  });

  test('Home root requires two Back presses within 2s to exit', () => {
    const state = createNavModel();
    const first = handleBackToDepth(state, 0, 1000);
    expect(first.homeAction).toBe('toast');
    expect(first.state.homeBackArmedUntil).toBe(
      1000 + DOUBLE_BACK_WINDOW_MS
    );

    const second = handleBackToDepth(first.state, 0, 2500);
    expect(second.homeAction).toBe('exit');
    expect(second.state.homeBackArmedUntil).toBeNull();
  });

  test('expired double-back window shows toast again', () => {
    const state = createNavModel();
    const first = handleBackToDepth(state, 0, 1000);
    const late = handleBackToDepth(
      first.state,
      0,
      1000 + DOUBLE_BACK_WINDOW_MS + 1
    );
    expect(late.homeAction).toBe('toast');
    expect(late.state.homeBackArmedUntil).toBe(
      1000 + DOUBLE_BACK_WINDOW_MS + 1 + DOUBLE_BACK_WINDOW_MS
    );
  });

  test('in-app layer close removes only that layer without touching tabs', () => {
    let state = createNavModel();
    state = navigateTab(state, 'messages');
    state = addLayer(state, 'chat-thread');
    state = addLayer(state, 'chat-details');
    state = removeLayer(state, 'chat-details');
    expect(state.layers).toEqual(['chat-thread']);
    expect(getNavDepth(state)).toBe(2);

    const step = handleBackToDepth(state, 1, 1000);
    expect(step.closedLayerIds).toEqual(['chat-thread']);
    expect(step.state.activeTab).toBe('messages');
  });

  test('full chain: overlay close -> sub-screen back -> tab unwind -> Home double-back exit', () => {
    let state = createNavModel();
    state = navigateTab(state, 'channels');
    state = addLayer(state, 'channel-feed');
    state = addLayer(state, 'gif-picker');
    expect(getNavDepth(state)).toBe(3);

    let step = handleBackToDepth(state, 2, 1000);
    expect(step.closedLayerIds).toEqual(['gif-picker']);
    expect(step.state.layers).toEqual(['channel-feed']);
    expect(step.homeAction).toBe('none');

    step = handleBackToDepth(step.state, 1, 1100);
    expect(step.closedLayerIds).toEqual(['channel-feed']);
    expect(step.state.activeTab).toBe('channels');
    expect(step.state.layers).toEqual([]);

    step = handleBackToDepth(step.state, 0, 1200);
    expect(step.restoredTabs).toEqual(['public']);
    expect(step.state.activeTab).toBe('public');
    expect(getNavDepth(step.state)).toBe(0);

    const firstRootBack = handleBackToDepth(step.state, 0, 1300);
    expect(firstRootBack.homeAction).toBe('toast');
    expect(firstRootBack.state.homeBackArmedUntil).toBe(
      1300 + DOUBLE_BACK_WINDOW_MS
    );

    const secondRootBack = handleBackToDepth(
      firstRootBack.state,
      0,
      1500
    );
    expect(secondRootBack.homeAction).toBe('exit');
    expect(secondRootBack.state.homeBackArmedUntil).toBeNull();
  });

  test('forward navigation resets the Home exit arm window', () => {
    let state = createNavModel();
    const first = handleBackToDepth(state, 0, 1000);
    expect(first.state.homeBackArmedUntil).not.toBeNull();
    state = navigateTab(first.state, 'messages');
    expect(state.homeBackArmedUntil).toBeNull();
    state = addLayer(state, 'create-sheet');
    expect(state.homeBackArmedUntil).toBeNull();
  });
});
