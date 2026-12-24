import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { format, parseISO } from 'date-fns';
import { newId } from '@/data/ids';
import { useSites } from '@/data/repositories/sitesRepo';
import { parseCategories, useEstimate, useSaveEstimate } from '@/data/repositories/phase3Repos';
import { useSync } from '@/data/SyncProvider';
import { useQuickEstimates } from '@/features/estimates/quickEstimates';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { FilterChips } from '@/components/Controls';
import { Sheet } from '@/components/Sheet';
import { useToast } from '@/components/Toast';
import { addToCategories, estimateLines, type SqftItem } from './sqft';

type Target = { to: 'new' } | { to: 'quote'; id: string } | { to: 'project' };

/**
 * Send a measurement into Estimation: a new quote, a quote already started, or a project's
 * estimate. Each room's walls and ceiling, each wall, door, window, grill and gate becomes its
 * own line (length × height × how many × sides − openings) under the right work, priced at the
 * usual rate until it's changed.
 */
export function SendToEstimate({ items, visible, onClose }: { items: SqftItem[]; visible: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const quotes = useQuickEstimates();
  const sites = useSites();
  const ongoing = (sites.data ?? []).filter((s) => s.status === 'Ongoing');
  const [target, setTarget] = useState<Target>({ to: 'new' });
  const [siteId, setSiteId] = useState<string | null>(null);
  const site = ongoing.find((s) => s.id === siteId) ?? ongoing[0] ?? null;
  const lines = estimateLines(items).length;

  const option = (t: Target, title: string, sub: string) => {
    const on = t.to === target.to && (t.to !== 'quote' || (target.to === 'quote' && target.id === t.id));
    return (
      <Pressable key={t.to === 'quote' ? t.id : t.to} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setTarget(t)}
        style={[styles.opt, { borderColor: on ? colors.acc : colors.line, backgroundColor: on ? colors.accWash : colors.surface }]}>
        <View style={[styles.radio, { borderColor: on ? colors.acc : colors.line2 }]}>{on ? <View style={[styles.dot, { backgroundColor: colors.acc }]} /> : null}</View>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyMedium">{title}</AppText>
          <AppText variant="caption" numberOfLines={1}>{sub}</AppText>
        </View>
      </Pressable>
    );
  };

  const toQuote = (id?: string) => {
    const q = id ? quotes.list.find((x) => x.id === id) : null;
    const base = q ?? quotes.create();
    quotes.save({ ...base, categories: addToCategories(base.categories, items, newId) });
    onClose();
    router.push({ pathname: '/more/estimates/[id]', params: { id: base.id } });
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Send to estimate" scroll>
      <AppText variant="caption">
        {lines} {lines === 1 ? 'line' : 'lines'}, each with its size, how many, sides and openings taken off, under Interior painting, Ceiling, Exterior painting and so on. Rates start at your usual ones; change them in the estimate.
      </AppText>
      <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Send to">
        {option({ to: 'new' }, 'New quote', 'Estimation · for a client without a project')}
        {quotes.list.slice(0, 4).map((q) => option({ to: 'quote', id: q.id }, `${q.number}${q.client ? ` · ${q.client}` : ''}`, `Add to this quote · ${format(parseISO(q.updatedAt), 'd MMM')}`))}
        {ongoing.length ? option({ to: 'project' }, 'A project’s estimate', 'Saved to the project, online') : null}
      </View>
      {target.to === 'project' && site ? (
        <>
          {ongoing.length > 1 ? <FilterChips label="Project" value={site.id} onChange={setSiteId} options={ongoing.map((s) => ({ value: s.id, label: s.site_name }))} /> : null}
          <ProjectSend key={site.id} siteId={site.id} siteName={site.site_name} items={items} onDone={onClose} />
        </>
      ) : (
        <Button title={target.to === 'new' ? 'Make the quote' : 'Add to the quote'} onPress={() => toQuote(target.to === 'quote' ? target.id : undefined)} disabled={!lines} full />
      )}
    </Sheet>
  );
}

/** Adds the lines to the project's saved estimate, keeping its discount and GST. */
function ProjectSend({ siteId, siteName, items, onDone }: { siteId: string; siteName: string; items: SqftItem[]; onDone: () => void }) {
  const toast = useToast();
  const { online } = useSync();
  const est = useEstimate(siteId);
  const save = useSaveEstimate(siteId);
  const send = () => save.mutate({
    existing: est.data ?? null,
    categories: addToCategories(parseCategories(est.data), items, newId),
    discount: Number(est.data?.discount_amount) || 0,
    tax: est.data ? Number(est.data.tax_percent) || 0 : 18,
  }, {
    onSuccess: () => {
      toast.ok(`Added to ${siteName}’s estimate`);
      onDone();
      router.push({ pathname: '/sites/[id]', params: { id: siteId, tab: 'Estimate' } });
    },
    onError: (e) => toast.error('Couldn’t save the estimate', (e as Error).message),
  });
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="caption">
        {est.isPending ? 'Loading the estimate…' : est.data ? 'Added to the estimate already there; nothing in it is changed.' : 'This project has no estimate yet; one is made.'}
      </AppText>
      <Button title={online ? `Add to ${siteName}` : 'Needs internet'} onPress={send} loading={save.isPending} disabled={!online || est.isPending || est.isError} full />
    </View>
  );
}

const styles = StyleSheet.create({
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1.5 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
