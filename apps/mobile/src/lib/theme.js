import { useColorScheme } from 'react-native';
import { light, dark } from './tokens';

export function useTokens() {
  return useColorScheme() === 'dark' ? dark : light;
}
