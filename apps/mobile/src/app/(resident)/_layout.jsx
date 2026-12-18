import { NativeTabs } from 'expo-router/native-tabs';
import { useTokens } from '../../lib/theme';

/* Platform tab bar: UITabBar on iOS, Material bottom navigation on Android. */
export default function ResidentTabs() {
  const tokens = useTokens();
  return (
    <NativeTabs
      tintColor={tokens['tab-active']}
      backgroundColor={tokens.surface}
      indicatorColor={tokens['surface-hover']}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf="house.fill" md="home" />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="account">
        <NativeTabs.Trigger.Icon sf="person.fill" md="person" />
        <NativeTabs.Trigger.Label>Account</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
