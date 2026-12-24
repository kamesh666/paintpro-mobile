import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { format, parseISO } from 'date-fns';
import { useSiteLedger } from '@/data/repositories/siteRepos';
import { useSites } from '@/data/repositories/sitesRepo';
import { useFieldLog, type CheckStatus, type SnagStatus } from '@/features/fieldwork/localLog';
import { useTheme } from '@/theme/ThemeProvider';
import { font } from '@/theme/tokens';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen, ScreenHeader, Segmented } from '@/components/Chrome';
import { Field } from '@/components/Field';
import { OptionRow } from '@/components/Controls';
import { Sheet } from '@/components/Sheet';
import { Card, Chip, EmptyState, type ChipTone } from '@/components/Surfaces';
import { ListSkeleton } from '@/components/Skeleton';

type View_ = 'checks' | 'snags';
const checkTone: Record<CheckStatus, ChipTone> = { Waiting: 'warn', Approved: 'ok', 'Sent back': 'bad' };

/**
 * Quality — the "Quality" artboard. Checklists are the stages marked complete,
 * waiting for the owner's OK; snags are reported here. Decisions stay on this phone.
 */
export default function QualityScreen() {
  const { colors } = useTheme();
  const sites = useSites();
  const ledger = useSiteLedger();
  const { logs, setCheck, addSnag, advanceSnag } = useFieldLog();
  const [view, setView] = useState<View_>('checks');
  const [adding, setAdding] = useState(false);

  const names = useMemo(() => new Map((sites.data ?? []).map((s) => [s.id, s.site_name])), [sites.data]);
  const checks = useMemo(() => (ledger.data?.stages ?? [])
    .filter((s) => s.status === 'Completed' && names.has(s.site_id))
    .sort((a, b) => (b.completion_date ?? b.updated_at).localeCompare(a.completion_date ?? a.updated_at))
    .slice(0, 30)
    .map((s) => ({ stage: s, status: logs.checks[s.id] ?? ('Waiting' as CheckStatus) })), [ledger.data, names, logs.checks]);
  const waiting = checks.filter((c) => c.status === 'Waiting').length;
  const open = logs.snags.filter((s) => s.status !== 'Verified').length;
  const snagColors: Record<SnagStatus, [string, string]> = {
    Open: [colors.chipBadBg, colors.chipBadFg], Fixed: [colors.chipWarnBg, colors.chipWarnFg], Verified: [colors.chipOkBg, colors.chipOkFg],
  };

  return (
    <Screen contentGap={12}>
      <ScreenHeader back="More" title="Quality" />
      <View style={{ paddingHorizontal: 16, paddingBottom: 4 }}>
        <Segmented<View_> label="View" value={view} onChange={setView}
          options={[{ value: 'checks', label: `Checklists · ${waiting}` }, { value: 'snags', label: `Snags · ${open}` }]} />
      </View>

      {view === 'checks' ? (
        checks.length === 0 ? (
          ledger.isPending ? <ListSkeleton rows={3} label="Loading stages" /> : <EmptyState title="Nothing to approve" body="Stages marked complete on a project show up here for your OK." />
        ) : checks.map(({ stage, status }) => {
          const when = stage.completion_date ?? stage.updated_at;
          return (
            <Card key={stage.id} padded style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="title3" style={{ fontSize: 16 }}>{stage.name}</AppText>
                  <AppText variant="caption">{names.get(stage.site_id)} · done {format(parseISO(when), 'd MMM')}</AppText>
                </View>
                <Chip label={status} tone={checkTone[status]} />
              </View>
              {status === 'Waiting' ? (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button title="Send back" variant="destructive" onPress={() => setCheck(stage.id, 'Sent back')} style={{ flex: 1, minHeight: 46 }} />
                  <Button title="Approve" onPress={() => setCheck(stage.id, 'Approved')} style={{ flex: 2, minHeight: 46 }} />
                </View>
              ) : (
                <Pressable accessibilityRole="button" onPress={() => setCheck(stage.id, 'Waiting')} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
                  <AppText variant="label" tone="acc">Undo</AppText>
                </Pressable>
              )}
            </Card>
          );
        })
      ) : (
        <>
          {logs.snags.length === 0 ? (
            <EmptyState title="No snags" body="Report cracks, leaks or patchy finish so they get fixed before handover." />
          ) : logs.snags.map((n) => (
            <Card key={n.id} padded style={styles.snag}>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <AppText variant="bodyMedium">{n.title}</AppText>
                <AppText variant="caption" style={{ fontSize: 12 }}>{[names.get(n.siteId), n.where].filter(Boolean).join(' · ')}</AppText>
              </View>
              <Pressable accessibilityRole="button" disabled={n.status === 'Verified'} onPress={() => advanceSnag(n.id)}
                accessibilityLabel={n.status === 'Verified' ? 'Verified' : `${n.status}. Mark ${n.status === 'Open' ? 'fixed' : 'verified'}`}
                style={[styles.snagBtn, { backgroundColor: snagColors[n.status][0] }]}>
                <AppText style={{ fontSize: 12, fontFamily: font.bold, color: snagColors[n.status][1] }}>
                  {n.status === 'Verified' ? 'Verified' : `${n.status} →`}
                </AppText>
              </Pressable>
            </Card>
          ))}
          <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={[styles.report, { borderColor: colors.line2 }]}>
            <AppText style={{ fontSize: 16, fontFamily: font.semibold, color: colors.accInk }}>+ Report a snag</AppText>
          </Pressable>
        </>
      )}
      <SnagSheet visible={adding} onClose={() => setAdding(false)} sites={(sites.data ?? []).filter((s) => s.status === 'Ongoing').map((s) => ({ id: s.id, name: s.site_name }))}
        onSave={(s) => { addSnag(s); setAdding(false); }} />
    </Screen>
  );
}

function SnagSheet({ visible, onClose, sites, onSave }: {
  visible: boolean; onClose: () => void; sites: { id: string; name: string }[];
  onSave: (s: { siteId: string; title: string; where: string }) => void;
}) {
  const [title, setTitle] = useState('');
  const [where, setWhere] = useState('');
  const [site, setSite] = useState<string | null>(null);
  const pick = sites.find((s) => s.name === site) ?? sites[0];
  return (
    <Sheet scroll visible={visible} onClose={onClose} title="Report a snag">
      {sites.length > 1 ? <OptionRow label="Project" options={sites.map((s) => s.name)} value={pick?.name ?? ''} onChange={setSite} /> : null}
      <Field label="What's wrong" value={title} onChangeText={setTitle} placeholder="Hairline crack above window" />
      <Field label="Where" value={where} onChangeText={setWhere} placeholder="First floor · bedroom 2" />
      <Button title="Save snag" disabled={!title.trim() || !pick} full
        onPress={() => { if (pick) { onSave({ siteId: pick.id, title: title.trim(), where: where.trim() }); setTitle(''); setWhere(''); } }} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  snag: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18 },
  snagBtn: { minHeight: 32, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center' },
  report: { marginHorizontal: 16, height: 50, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
});
