import { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { format, parseISO } from 'date-fns';
import { useRole } from '@/auth/AuthProvider';
import { initials } from '@/auth/workspace';
import { useTodayData } from '@/data/repositories/fieldRepos';
import { useBankDetails, useSetLabourState } from '@/data/repositories/peopleRepos';
import { useSync } from '@/data/SyncProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { formatINR } from '@shared/lib/algorithms/site-budget-calculator';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Banner, NavBar, Screen } from '@/components/Chrome';
import { Avatar, Card, Chip, EmptyState, FigureGrid, ListGroup, ListRow, SectionTitle } from '@/components/Surfaces';
import { hasBankDetails } from '@/features/painters/bank';
import { isActivePainter, maskAccount, painterLedger, phoneLinks, shiftsInMonth } from '@/features/painters/logic';
import { ScreenSkeleton, Skeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';

/** Painter — the "Painter" artboard. Money and bank details are contractor-only. */
export default function PainterDetailScreen() {
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { can } = useRole();
  const { online } = useSync();
  const data = useTodayData();
  const bank = useBankDetails(id, can('bank.view'));
  const setState = useSetLabourState();
  const [showAccount, setShowAccount] = useState(false);
  const today = format(new Date(), 'yyyy-MM-dd');

  const labour = data.data?.labours.find((l) => l.id === id);
  const seesMoney = can('payroll.view') && !!data.data?.payments;
  const ledger = useMemo(() => labour && data.data && seesMoney
    ? painterLedger({ labour, today, weeks: 4, attendance: data.data.attendance, advances: data.data.advances, payments: data.data.payments! })
    : null, [data.data, labour, seesMoney, today]);

  if (!labour) {
    return (
      <Screen>
        <NavBar transparent />
        {data.isPending ? <ScreenSkeleton /> : <EmptyState title="Painter not found" />}
      </Screen>
    );
  }

  const links = phoneLinks(labour.phone_number);
  const advancesOut = (data.data?.advances ?? []).filter((a) => a.labour_id === id && !a.is_settled).reduce((s, a) => s + Number(a.amount), 0);
  const monthShifts = shiftsInMonth(data.data?.attendance ?? [], id, today);
  const active = isActivePainter(labour);

  const b = hasBankDetails(bank.data) ? bank.data : null;
  const bankRows: [string, string][] = !b ? [] : ([
    ['Name', b.account_number ? b.account_holder : null], ['IFSC', b.ifsc], ['Bank', [b.bank_name, b.branch].filter(Boolean).join(', ')], ['UPI', b.upi_id],
  ] as [string, string | null][]).filter((r): r is [string, string] => !!r[1]);
  const editBank = () => router.push({ pathname: '/more/painters/bank', params: { id } });

  const open = (url: string) => Linking.openURL(url).catch(() => toast.error("Couldn't open", 'No app on this phone can open that link.'));

  const changeState = (change: 'delete' | 'restore' | 'deactivate' | 'activate') => {
    const run = () => setState.mutate({ id, change }, { onError: (e) => toast.error("Couldn't update", (e as Error).message) });
    if (change === 'delete') {
      // No "Are you sure?": remove now and offer Undo (it only hides them; past records stay).
      setState.mutate({ id, change }, {
        onSuccess: () => toast.ok(`${labour.name} removed`, {
          body: 'Past attendance and payments stay.',
          undo: () => setState.mutateAsync({ id, change: 'restore' }),
        }),
        onError: (e) => toast.error("Couldn't update", (e as Error).message),
      });
    } else run();
  };

  return (
    <Screen>
      <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line }}>
        <NavBar transparent right={can('painters.manage') ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Edit painter" style={styles.ib}
            onPress={() => router.push({ pathname: '/more/painters/edit', params: { id } })}>
            <Icon name="edit" size={20} color={colors.ink} />
          </Pressable>
        ) : undefined} />
        <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 14 }}>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            <Avatar label={initials(labour.name)} size={56} />
            <View style={{ flex: 1 }}>
              <AppText variant="largeTitle" style={{ fontSize: 24, lineHeight: 30 }} accessibilityRole="header">{labour.name}</AppText>
              <AppText variant="caption">{labour.role} · since {format(parseISO(labour.joined_date), 'MMM yyyy')}</AppText>
            </View>
            {!active ? <Chip label={labour.is_deleted ? 'Removed' : 'Inactive'} tone="mute" /> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Call" variant="secondary" compact style={{ flex: 1, minHeight: 40 }} disabled={!links.valid} onPress={() => open(links.tel)} />
            <Button title="WhatsApp" variant="secondary" compact style={{ flex: 1, minHeight: 40 }} disabled={!links.valid} onPress={() => open(links.whatsapp)} />
            <Button title="Advance" variant="secondary" compact style={{ flex: 1, minHeight: 40 }} disabled={!can('advances.give') || !active}
              onPress={() => router.push({ pathname: '/more/advances', params: { give: id } })} />
          </View>
        </View>
      </View>

      <FigureGrid figures={[
        { label: 'Shift rate', value: formatINR(labour.daily_wage) },
        seesMoney ? { label: 'Owed now', value: ledger ? formatINR(ledger.owedNow) : '—' } : { label: 'Phone', value: labour.phone_number.slice(-10) },
        { label: 'Advances out', value: formatINR(advancesOut), tone: advancesOut > 0 ? 'warn' : undefined },
        { label: 'Shifts this month', value: String(monthShifts) },
      ]} />

      {ledger ? (
        <View style={{ gap: 8 }}>
          <SectionTitle title="Last 4 weeks" />
          <ListGroup>
            {ledger.lines.map((w) => (
              <ListRow key={w.weekStart} title={w.label} subtitle={`${w.shifts} ${w.shifts === 1 ? 'shift' : 'shifts'}`}
                right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <AppText variant="title3" numeric>{formatINR(w.amount)}</AppText>
                  <Chip label={w.status} tone={w.tone} />
                </View>} />
            ))}
          </ListGroup>
        </View>
      ) : null}

      {can('bank.view') ? (
        <View style={{ gap: 8 }}>
          <SectionTitle title="Bank details · only you can see" />
          <Card padded style={{ paddingVertical: 4 }}>
            {bank.isPending ? <View style={{ paddingVertical: 10, gap: 8 }}><Skeleton width="60%" /><Skeleton width="40%" height={11} /></View>
              : bank.isError && !bank.data ? <AppText variant="caption" style={{ paddingVertical: 8 }}>Couldn’t load. Bank details need internet.</AppText>
              : !b ? <AppText variant="caption" style={{ paddingVertical: 8 }}>No bank details yet.</AppText>
              : <>
                  {b.account_number ? (
                    <View style={[styles.kv, { alignItems: 'center' }, bankRows.length > 0 && { borderBottomWidth: 1, borderBottomColor: colors.rowLine }]}>
                      <AppText tone="ink2" style={{ fontSize: 14 }}>Account</AppText>
                      <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
                        <AppText numeric selectable={showAccount} style={{ fontSize: 14, flexShrink: 1 }}>{showAccount ? b.account_number : maskAccount(b.account_number)}</AppText>
                        <Pressable accessibilityRole="button" accessibilityLabel={showAccount ? 'Hide account number' : 'Show account number'}
                          onPress={() => setShowAccount((v) => !v)} hitSlop={4} style={styles.eye}>
                          <Icon name={showAccount ? 'eyeOff' : 'eye'} size={18} color={colors.ink2} />
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                  {bankRows.map(([k, v], i) => (
                    <View key={k} style={[styles.kv, i < bankRows.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.rowLine }]}>
                      <AppText tone="ink2" style={{ fontSize: 14 }}>{k}</AppText>
                      <AppText numeric selectable style={{ fontSize: 14, flexShrink: 1, textAlign: 'right' }}>{v}</AppText>
                    </View>
                  ))}
                </>}
          </Card>
          {bank.isError && !bank.data
            ? <Button title="Try again" variant="secondary" compact style={styles.bankBtn} onPress={() => { bank.refetch(); }} />
            : <Button title={b ? 'Edit bank details' : 'Add bank details'} variant="secondary" compact style={styles.bankBtn} disabled={bank.isPending} onPress={editBank} />}
        </View>
      ) : null}

      {labour.notes ? <Card padded><AppText variant="caption" style={{ fontSize: 14 }}>{labour.notes}</AppText></Card> : null}

      {can('painters.manage') ? (
        <View style={{ paddingHorizontal: 16, gap: 8 }}>
          {!online ? <Banner>Needs internet to change a painter.</Banner> : null}
          {labour.is_deleted
            ? <Button title="Restore painter" variant="secondary" disabled={!online} loading={setState.isPending} onPress={() => changeState('restore')} />
            : <>
                <Button title={active ? 'Mark inactive' : 'Mark active'} variant="secondary" disabled={!online} loading={setState.isPending}
                  onPress={() => changeState(active ? 'deactivate' : 'activate')} />
                <Button title="Remove painter" variant="ghost" disabled={!online} onPress={() => changeState('delete')} />
              </>}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  ib: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 8 },
  eye: { width: 40, height: 28, alignItems: 'flex-end', justifyContent: 'center' },
  bankBtn: { marginHorizontal: 16, minHeight: 44 },
});
