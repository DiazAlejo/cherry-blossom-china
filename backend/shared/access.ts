export type AccountKind = 'guest' | 'account';
export type Feature = 'walk' | 'bots' | 'hub' | 'store' | 'matchmaking';

// Guests get everything except the store, which needs an account that outlasts the browser. Private games come with matchmaking.
const FEATURES: Record<AccountKind, readonly Feature[]> = {
  guest: ['walk', 'bots', 'hub', 'matchmaking'],
  account: ['walk', 'bots', 'hub', 'store', 'matchmaking'],
};

export const featuresOf = (kind: AccountKind): readonly Feature[] => FEATURES[kind];
export const can = (kind: AccountKind, feature: Feature): boolean => FEATURES[kind].includes(feature);
