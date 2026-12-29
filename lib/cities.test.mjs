import { expect, test } from 'bun:test';
import { inCity, inFeed, joinedCities } from './cities';

test('legacy channels, public stories and members belong only to Hyderabad', () => {
  for (const city of ['hyderabad', 'bengaluru']) {
    expect(inCity({ slug: 'chai' }, city)).toBe(city === 'hyderabad');
    expect(inFeed({}, 'public', city)).toBe(city === 'hyderabad');
    expect(joinedCities({}).includes(city)).toBe(city === 'hyderabad');
  }
});

test('only the public half of a cross-post is scoped to its city', () => {
  const copies = ['public', 'private'].map(visibility => ({ visibility, city_slug: 'bengaluru' }));
  expect(copies.filter(row => inFeed(row, 'public', 'hyderabad'))).toEqual([]);
  expect(copies.filter(row => inFeed(row, 'public', 'bengaluru'))).toEqual([copies[0]]);
  for (const city of ['hyderabad', 'bengaluru']) {
    expect(copies.filter(row => inFeed(row, 'private', city))).toEqual([copies[1]]);
  }
});

test('channel identity includes the city and discovery uses joined rather than active city', () => {
  const channels = ['hyderabad', 'bengaluru'].map(city_slug => ({ city_slug, slug: 'tech' }));
  expect(channels.filter(channel => inCity(channel, 'bengaluru'))).toEqual([channels[1]]);
  const member = { active_city: 'hyderabad', joined_cities: ['hyderabad', 'pune'] };
  expect(joinedCities(member)).toContain('pune');
  expect(joinedCities(member)).not.toContain('bengaluru');
});
