import { useState } from 'react';
import {  } from 'react-native';
import { useWorkspace } from '@/auth/AuthProvider';
import { fetchBankAccounts, shareTextFile } from '@/data/repositories/payRepos';
import { generatePayrollCSV, type CsvExportFormat, type CsvFilterScope, type LabourBankDetails } from '@shared/utils/payrollExport';
import type { WorkerWeeklyStatement } from '@shared/types/payroll';
import { formatWeekLabel } from '@shared/utils/dateUtils';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { OptionRow } from '@/components/Controls';
import { Sheet } from '@/components/Sheet';
import { useToast } from '@/components/Toast';

const FORMATS: Record<string, CsvExportFormat> = { 'Bank bulk payout': 'bank_bulk_payout', 'Simple list': 'simple_payout', 'Full reconciliation': 'detailed_reconciliation' };
const SCOPES: Record<string, CsvFilterScope> = { All: 'all', 'Still to pay': 'pending_only', Paid: 'paid_only' };

/** Payroll export: the web's generatePayrollCSV (same columns), opened in Excel or sent on. */
export function ExportSheet({ visible, onClose, statements, weekStart, weekEnd }: {
  visible: boolean; onClose: () => void; statements: WorkerWeeklyStatement[]; weekStart: string; weekEnd: string;
}) {
  const toast = useToast();
  const ws = useWorkspace();
  const [format, setFormat] = useState('Bank bulk payout');
  const [scope, setScope] = useState('Still to pay');
  const [busy, setBusy] = useState(false);

  const go = async () => {
    setBusy(true);
    try {
      const banks = await fetchBankAccounts(ws.orgId).catch(() => []);
      const bankDetails: Record<string, LabourBankDetails> = {};
      for (const b of banks) {
        bankDetails[b.labour_id] = { labour_id: b.labour_id, account_holder: b.account_holder ?? '', account_number: b.account_number ?? '', ifsc: b.ifsc ?? '',
          bank_name: b.bank_name ?? undefined, branch: b.branch ?? undefined, upi_id: b.upi_id ?? undefined, updated_at: b.updated_at };
      }
      const csv = generatePayrollCSV(statements, {
        format: FORMATS[format], filterScope: SCOPES[scope], companyName: ws.org?.name ?? ws.displayName, orgCode: ws.org?.org_code ?? '',
        weekLabel: formatWeekLabel(weekStart, weekEnd), weekStartDate: weekStart, weekEndDate: weekEnd, bankDetails,
      });
      await shareTextFile(csv, `payroll-${weekStart}-${FORMATS[format]}.csv`, 'text/csv');
      onClose();
    } catch (e) {
      toast.error("Couldn't export", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Export payroll">
      <OptionRow label="Format" options={Object.keys(FORMATS)} value={format} onChange={setFormat} />
      <OptionRow label="Painters" options={Object.keys(SCOPES)} value={scope} onChange={setScope} />
      <AppText variant="caption">A CSV file with the same columns as the web export. Opens in Excel and Google Sheets. The bank format includes account numbers.</AppText>
      <Button title="Export and share" onPress={go} loading={busy} full />
    </Sheet>
  );
}
