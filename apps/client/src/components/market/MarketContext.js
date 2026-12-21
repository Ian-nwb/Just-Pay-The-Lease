import { createContext, useContext } from 'react';

/** Shared Market state and actions, provided by MarketPage. */
export const MarketContext = createContext(null);

export function useMarket() {
  const value = useContext(MarketContext);
  if (!value) throw new Error('useMarket must be used inside MarketPage');
  return value;
}
