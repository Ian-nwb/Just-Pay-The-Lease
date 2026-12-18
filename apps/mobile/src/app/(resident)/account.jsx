import { Alert, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LogOut } from 'lucide-react-native';
import { Button, Card, Row, Text } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useTokens } from '../../lib/theme';

export default function Account() {
  const { user, signOut } = useAuth();
  const tokens = useTokens();

  const confirmSignOut = () =>
    Alert.alert('Sign out?', 'You’ll need your email and password to sign back in.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: signOut },
    ]);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: tokens.app }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
        <Text variant="page">Account</Text>
        <Card className="gap-3">
          <Row label="Name" value={[user?.firstName, user?.lastName].filter(Boolean).join(' ')} />
          <Row label="Email" value={user?.email} />
          {user?.phone ? <Row label="Phone" value={user.phone} /> : null}
        </Card>
        <View>
          <Button title="Sign out" variant="danger" icon={LogOut} onPress={confirmSignOut} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
