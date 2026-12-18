import { useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Building2 } from 'lucide-react-native';
import { Button, Field, Notice, Text } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { authApi } from '../../lib/api';
import { useTokens } from '../../lib/theme';

export default function SignIn() {
  const tokens = useTokens();
  const [challenge, setChallenge] = useState(null);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.app }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
          <View className="w-full max-w-md gap-8 self-center">
            <View className="flex-row items-center gap-3">
              <View className="h-11 w-11 items-center justify-center rounded-control bg-brand">
                <Building2 size={22} color={tokens['brand-ink']} />
              </View>
              <Text variant="section">JPTL</Text>
            </View>
            {challenge
              ? <CodeForm challenge={challenge} onCancel={() => setChallenge(null)} />
              : <PasswordForm onChallenge={setChallenge} />}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function PasswordForm({ onChallenge }) {
  const { signIn } = useAuth();
  const passwordRef = useRef(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    const next = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = 'Enter a valid email address.';
    if (!password) next.password = 'Enter your password.';
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const challenge = await signIn(email.trim(), password);
      if (challenge) onChallenge({ ...challenge, email: email.trim() });
    } catch (error) {
      setErrors({ form: error.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="gap-5">
      <View className="gap-1">
        <Text variant="page">Resident sign in</Text>
        <Text variant="muted">Use the email your landlord invited you with.</Text>
      </View>
      {errors.form ? <Notice title="Couldn’t sign you in">{errors.form}</Notice> : null}
      <Field
        label="Email address"
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        placeholder="name@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="username"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <Field
        ref={passwordRef}
        secure
        label="Password"
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        placeholder="Enter your password"
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Button title={busy ? 'Signing in…' : 'Sign in'} variant="brand" loading={busy} onPress={submit} />
      <Text variant="muted" className="text-center">Forgot your password? Reset it from the JPTL website.</Text>
    </View>
  );
}

function CodeForm({ challenge, onCancel }) {
  const { verifyCode } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy || !code.trim()) return;
    setBusy(true);
    setError('');
    try {
      await verifyCode(challenge.challengeToken, code.trim());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError('');
    setNote('');
    try {
      await authApi.resendCode(challenge.challengeToken);
      setNote('A new code was sent.');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <View className="gap-5">
      <View className="gap-1">
        <Text variant="page">Enter your code</Text>
        <Text variant="muted">
          {challenge.method === 'email'
            ? `We emailed a 6-digit code to ${challenge.email}. It expires in 10 minutes.`
            : 'Open your authenticator app and enter the 6-digit code for JPTL.'}
          {' '}A recovery code works too.
        </Text>
      </View>
      {note ? <Notice tone="success">{note}</Notice> : null}
      <Field
        autoFocus
        label="Verification code"
        value={code}
        onChangeText={setCode}
        error={error}
        placeholder="123456"
        maxLength={11}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Button title="Verify and sign in" variant="brand" loading={busy} disabled={!code.trim()} onPress={submit} />
      {challenge.method === 'email' ? <Button title="Send a new code" variant="secondary" onPress={resend} /> : null}
      <Button title="Use a different account" variant="ghost" onPress={onCancel} />
    </View>
  );
}
