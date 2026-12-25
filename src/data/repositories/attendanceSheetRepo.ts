import { useQuery } from '@tanstack/react-query';
import { supabase } from '../supabase';
import { fetchAll } from './fieldRepos';
import { useWorkspace } from '@/auth/AuthProvider';
import type { AttendanceRow } from '@/features/attendance/register';
import type { CheckinRow } from '@/features/attendance/checkins';
import type { HistoryRow } from '@/features/attendance/sheet';

// attendance_history isn't in the generated types yet.
const db = supabase as unknown as { from: (t: string) => any };

/** The table isn't there: the database update hasn't been run. */
const missingTable = (e: unknown) => ['42P01', 'PGRST205'].includes((e as { code?: string } | null)?.code ?? '');

/** Attendance, its history and location check-ins between two dates. `history` is null until the database update is run. */
export function useAttendanceSheet(from: string, to: string) {
  const ws = useWorkspace();
  return useQuery({
    queryKey: ['attendanceSheet', ws.orgId, from, to],
    enabled: ws.role === 'Contractor',
    staleTime: 0,
    queryFn: async () => {
      const read = <R,>(table: string) => fetchAll<R>((a, b) => db.from(table).select('*').eq('org_id', ws.orgId).gte('date', from).lte('date', to).order('id').range(a, b));
      const optional = <R,>(table: string) => read<R>(table).catch((e) => { if (missingTable(e)) return null; throw e; });
      const [rows, history, checkins] = await Promise.all([
        read<AttendanceRow>('attendance'), optional<HistoryRow>('attendance_history'), optional<CheckinRow>('attendance_checkins'),
      ]);
      return { rows, history, checkins: checkins ?? [] };
    },
  });
}
