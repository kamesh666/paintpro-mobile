import { Field } from '@/components/Field';

/** A one-time code box: number pad, filled from the email/SMS where the phone offers it. */
export function CodeField({ value, onChange, label = 'Code', error, onSubmit }: {
  value: string; onChange: (v: string) => void; label?: string; error?: string | null; onSubmit?: () => void;
}) {
  return (
    <Field label={label} icon="lock" value={value} onChangeText={(v) => onChange(v.replace(/\D/g, '').slice(0, 10))}
      keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={10}
      placeholder="123456" returnKeyType="done" onSubmitEditing={onSubmit} error={error}
      style={{ fontSize: 22, letterSpacing: 6 }} />
  );
}

/** Codes are 6 digits by default (Supabase can be set to 6–10). */
export const codeReady = (v: string) => /^\d{6,10}$/.test(v);
