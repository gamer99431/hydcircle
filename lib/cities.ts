import { DEFAULT_CITY } from './constants';
import type { PostVisibility, PublicProfile } from './types';

export function inCity(row: { city_slug?: string }, city: string) {
  return (row.city_slug ?? DEFAULT_CITY) === city;
}

export function inFeed(
  row: { city_slug?: string; visibility?: PostVisibility },
  visibility: PostVisibility,
  city: string
) {
  return (row.visibility ?? 'public') === visibility &&
    (visibility === 'private' || inCity(row, city));
}

export function joinedCities(profile: Pick<PublicProfile, 'joined_cities'>) {
  return profile.joined_cities ?? [DEFAULT_CITY];
}
