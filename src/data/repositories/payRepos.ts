import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { supabase } from '../supabase';
import { newId } from '../ids';
import { useWorkspace } from '@/auth/AuthProvider';
import type { WorkerWeeklyStatement } from '@shared/types/payroll';
import type { PaymentRow } from '@/features/today/summary';
import { disburseArgs, priorArrearsUpdates } from '@/features/pay/logic';
import { paymentAmountPaid } from '@shared/lib/calculators/payroll-calculator';

export const newPaymentId = () => newId('pay');

/**
 * Pay a painter (online-only, guide §9). One RPC call writes the week's row and
 * settles the advances together; then earlier weeks cleared by this payment
 * are marked paid, as the web does.
 */
export function useDisburse() {
  const ws = useWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { statement: WorkerWeeklyStatement; payNow: number; mode: 'Cash' | 'PhonePe' | 'GPay'; paymentId: string; notes?: string; payments: PaymentRow[] }) => {
      // The running total must start from what the server has now, not a stale screen.
      const fresh = await supabase.from('weekly_payments').select('id, amount_paid, payment_status, net_salary_paid, total_payable_amount')
        .eq('labour_id', input.statement.labour.id).eq('week_start_date', input.statement.weekStartDate);
      if (fresh.error) throw new Error(fresh.error.message);
      // Same reading as the calculator (older rows keep the amount in net_salary_paid).
      const serverPaid = fresh.data.reduce((m, r) => Math.max(m, paymentAmountPaid(r as never)), 0);
      const knownIds = new Set(input.payments.filter((p) => p.labour_id === input.statement.labour.id && p.week_start_date === input.statement.weekStartDate).map((p) => p.id));
      if (Math.abs(serverPaid - input.statement.amountPaid) > 0.009 || fresh.data.some((r) => !knownIds.has(r.id) && r.id !== input.paymentId)) {
        qc.invalidateQueries({ queryKey: ['today', ws.orgId] });
        throw new Error('A payment for this week was recorded elsewhere since you opened this. The screen has been refreshed; check the amount and pay again.');
      }
      const args = disburseArgs(input.statement, input.payNow, input.mode, {
        paymentId: input.paymentId, orgId: ws.orgId, userId: ws.org?.owner_id ?? ws.userId, notes: input.notes,
      });
      const { data, error } = await supabase.rpc('disburse_weekly_payroll', args);
      if (error) throw new Error(error.message);

      const prior = priorArrearsUpdates(input.payments, input.statement.labour.id, input.statement.weekStartDate,
        args.p_amount_paid_now, input.statement.previousPendingBalance);
      for (const { id, ...patch } of prior) {
        // Status only; amounts are untouched, so a failure here leaves the money right.
        await supabase.from('weekly_payments').update(patch).eq('id', id);
      }
      return data as { payment_status: string; remaining_pending_balance: number } | null;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['today', ws.orgId] }),
  });
}

export async function shareHtmlAsPdf(html: string, title: string) {
  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: title, UTI: 'com.adobe.pdf' });
  } else {
    await Print.printAsync({ uri });
  }
}

/** All bank details for the org (contractor only; RLS blocks supervisors). */
export async function fetchBankAccounts(orgId: string) {
  const { data, error } = await supabase.from('labour_bank_accounts').select('*').eq('org_id', orgId);
  if (error) throw new Error(error.message);
  return data;
}

/** Write text to a cache file and open the share sheet (WhatsApp, email, Drive, Excel). */
export async function shareTextFile(content: string, fileName: string, mimeType: string) {
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  await file.write(content);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this phone.');
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: fileName, UTI: 'public.comma-separated-values-text' });
}
