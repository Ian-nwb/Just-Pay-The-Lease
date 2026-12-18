import { useState } from 'react';
import { Linking, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Mail, Phone } from 'lucide-react-native';
import { Badge, Button, Card, Notice, Row, Text } from '../../components/ui';
import { residentApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { calendarDate, humanize, peso, shortDate } from '../../lib/format';
import { useTokens } from '../../lib/theme';

const CLOSED = ['resolved', 'cancelled'];

export default function Home() {
  const { user } = useAuth();
  const tokens = useTokens();
  const [pulling, setPulling] = useState(false);
  const dash = useQuery({ queryKey: ['resident', 'dashboard'], queryFn: residentApi.dashboard });
  const data = dash.data;
  const unit = data?.unit;
  // Full ledger: the balance card lists each unpaid invoice, which the dashboard doesn't return.
  const payments = useQuery({ queryKey: ['resident', 'payments'], queryFn: residentApi.payments, enabled: Boolean(unit) });

  const refresh = async () => {
    setPulling(true);
    await Promise.allSettled([dash.refetch(), unit ? payments.refetch() : null]);
    setPulling(false);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: tokens.app }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} tintColor={tokens['ink-muted']} colors={[tokens['cta-fill']]} progressBackgroundColor={tokens.surface} />}
      >
        <View className="gap-0.5">
          <Text variant="page">Hi, {user?.firstName}</Text>
          {unit ? <Text variant="muted">{[unit.label, data.property?.name].filter(Boolean).join(' · ')}</Text> : null}
        </View>

        {dash.isError && data ? <Notice tone="warning">Couldn’t refresh. Showing the last loaded details.</Notice> : null}
        {dash.isError && !data ? (
          <Card className="gap-3">
            <Text variant="card">Couldn’t load your home</Text>
            <Text variant="muted">{dash.error.message}</Text>
            <Button title="Try again" variant="secondary" loading={dash.isFetching} onPress={() => dash.refetch()} />
          </Card>
        ) : null}
        {dash.isPending ? <Skeleton /> : null}

        {data ? (
          <>
            {unit
              ? <><Balance query={payments} /><Lease data={data} /></>
              : <Notice tone="warning" title="Waiting for a unit">Your landlord hasn’t assigned your unit yet. Rent and lease details will show here once they do.</Notice>}
            <Repairs tickets={data.tickets} />
            <Announcements items={data.announcements} />
            <Contact landlord={data.landlord} />
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Balance({ query }) {
  if (query.isPending) return <Card className="h-32 opacity-60" accessibilityLabel="Loading balance" />;
  if (!query.data) {
    return (
      <Card className="gap-3">
        <Text variant="card">Couldn’t load your balance</Text>
        <Button title="Try again" variant="secondary" loading={query.isFetching} onPress={() => query.refetch()} />
      </Card>
    );
  }
  const { summary, history = [] } = query.data;
  const due = history.filter((p) => p.outstandingBalance > 0).sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
  const owed = summary?.outstandingBalance ?? 0;
  const overdue = due.some((p) => p.isOverdue);
  return (
    <Card className="gap-3">
      <View className="flex-row items-center justify-between">
        <Text variant="label">Balance due</Text>
        {overdue ? <Badge tone="danger">Overdue</Badge> : owed > 0 ? <Badge tone="warning">Unpaid</Badge> : <Badge tone="success">All paid</Badge>}
      </View>
      <Text selectable className="font-semibold text-[34px] leading-[42px] text-ink-strong">{peso(owed)}</Text>
      {due.length ? (
        <View className="gap-3 border-t border-line pt-3">
          {due.map((p) => (
            <View key={p.paymentId} className="flex-row items-center justify-between gap-4">
              <View className="flex-1">
                <Text className="font-medium">{String(p.period || 'Rent').replace(/^Rent Due /, '')}</Text>
                <Text variant="muted">
                  Due {calendarDate(p.dueDate)}{p.paidAmount > 0 ? ` · ${peso(p.paidAmount)} paid` : ''}
                  {p.reviewStatus === 'pending' ? ' · Receipt in review' : ''}
                </Text>
              </View>
              <Text className="font-medium">{peso(p.outstandingBalance)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

function Lease({ data: { lease, property } }) {
  const codes = property?.accessCodes || {};
  return (
    <Card className="gap-3">
      <Text variant="card">Your lease</Text>
      <Row label="Monthly rent" value={peso(lease.monthlyRent)} />
      <Row label="Lease ends" value={lease.leaseEnd ? calendarDate(lease.leaseEnd) : 'No end date'} />
      {lease.hasParking ? <Row label="Parking" value={lease.parkingSpot || 'Assigned'} /> : null}
      {codes.gateCode ? <Row label="Gate code" value={codes.gateCode} /> : null}
      {codes.wifiSsid ? <Row label="Wi-Fi" value={codes.wifiPassword ? `${codes.wifiSsid}\n${codes.wifiPassword}` : codes.wifiSsid} /> : null}
    </Card>
  );
}

function Repairs({ tickets }) {
  const open = (tickets?.recent || []).filter((t) => !CLOSED.includes(t.status));
  return (
    <Card className="gap-3">
      <Text variant="card">Repairs</Text>
      {open.length ? open.map((t) => (
        <View key={t.id} className="flex-row items-center justify-between gap-3">
          <View className="flex-1">
            <Text className="font-medium">{t.title}</Text>
            <Text variant="muted">{humanize(t.category)}</Text>
          </View>
          <Badge tone="warning">{humanize(t.status)}</Badge>
        </View>
      )) : <Text variant="muted">No open repairs.</Text>}
    </Card>
  );
}

function Announcements({ items = [] }) {
  if (!items.length) return null;
  return (
    <View className="gap-3">
      <Text variant="section">Announcements</Text>
      {items.slice(0, 3).map((a) => (
        <Card key={a.id} className="gap-2">
          <View className="flex-row items-center justify-between">
            <Badge tone="info">{humanize(a.category)}</Badge>
            <Text variant="muted">{shortDate(a.createdAt)}</Text>
          </View>
          <Text variant="card">{a.title}</Text>
          <Text>{a.content}</Text>
        </Card>
      ))}
    </View>
  );
}

function Contact({ landlord }) {
  if (!landlord?.phone && !landlord?.email) return null;
  return (
    <Card className="gap-3">
      <View>
        <Text variant="card">{landlord.name}</Text>
        <Text variant="muted">{landlord.company || 'Your landlord'}</Text>
      </View>
      <View className="flex-row gap-3">
        {landlord.phone ? <Button title="Call" variant="secondary" icon={Phone} className="flex-1" onPress={() => Linking.openURL(`tel:${landlord.phone}`)} /> : null}
        {landlord.email ? <Button title="Email" variant="secondary" icon={Mail} className="flex-1" onPress={() => Linking.openURL(`mailto:${landlord.email}`)} /> : null}
      </View>
    </Card>
  );
}

function Skeleton() {
  return (
    <View accessibilityLabel="Loading" className="gap-4 opacity-60">
      <Card className="h-32" />
      <Card className="h-40" />
      <Card className="h-24" />
    </View>
  );
}
