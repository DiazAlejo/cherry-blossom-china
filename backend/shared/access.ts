export type AccountKind = 'guest' | 'account';
export type Feature = 'walk' | 'bots' | 'hub' | 'store' | 'matchmaking';

// A guest gets the base game only (walking and playing bots, both in the browser); signing in opens the rest.
const FEATURES: Record<AccountKind, readonly Feature[]> = {
  guest: ['walk', 'bots'],
  account: ['walk', 'bots', 'hub', 'store', 'matchmaking'],
};

export const featuresOf = (kind: AccountKind): readonly Feature[] => FEATURES[kind];
export const can = (kind: AccountKind, feature: Feature): boolean => FEATURES[kind].includes(feature);
