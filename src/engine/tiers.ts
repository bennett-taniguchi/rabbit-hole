import type { Tier } from './types';

export const TIERS: { id: Tier; label: string; color: string }[] = [
  { id: 'cardboard', label: 'Cardboard', color: '#a68a6a' },
  { id: 'wood', label: 'Wood', color: '#9a6b42' },
  { id: 'bronze', label: 'Bronze', color: '#c27f45' },
  { id: 'silver', label: 'Silver', color: '#b9c1cc' },
  { id: 'gold', label: 'Gold', color: '#e0b04a' },
  { id: 'diamond', label: 'Diamond', color: '#7fd3e8' },
  { id: 'expert', label: 'Expert', color: '#e0607e' },
];
