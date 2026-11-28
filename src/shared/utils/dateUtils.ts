/**
 * Date calculation helpers for Monday-to-Sunday weekly cycles
 */

export function getMondayAndSundayOfWeek(d: Date | string = new Date()): {
  monday: string;
  sunday: string;
} {
  let date: Date;
  if (typeof d === 'string') {
    // Prevent timezone drift by appending noon or parsing parts
    const parts = d.split('-');
    if (parts.length === 3) {
      date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0);
    } else {
      date = new Date(d);
    }
  } else {
    date = new Date(d);
  }

  const day = date.getDay(); // 0 is Sunday, 1 is Monday, ..., 6 is Saturday
  // Distance to Monday:
  // If Sunday (0), Monday was 6 days ago (-6). If Monday (1), diff is 0. If Tuesday (2), diff is -1.
  const diffToMonday = day === 0 ? -6 : 1 - day;

  const mondayDate = new Date(date);
  mondayDate.setDate(date.getDate() + diffToMonday);

  const sundayDate = new Date(mondayDate);
  sundayDate.setDate(mondayDate.getDate() + 6);

  const format = (dt: Date) => {
    const year = dt.getFullYear();
    const month = String(dt.getMonth() + 1).padStart(2, '0');
    const dayOfMonth = String(dt.getDate()).padStart(2, '0');
    return `${year}-${month}-${dayOfMonth}`;
  };

  return {
    monday: format(mondayDate),
    sunday: format(sundayDate),
  };
}

export function getPreviousWeek(weekStartDate: string): {
  monday: string;
  sunday: string;
} {
  const parts = weekStartDate.split('-');
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0);
  dt.setDate(dt.getDate() - 7);
  return getMondayAndSundayOfWeek(dt);
}

export function getNextWeek(weekStartDate: string): {
  monday: string;
  sunday: string;
} {
  const parts = weekStartDate.split('-');
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0);
  dt.setDate(dt.getDate() + 7);
  return getMondayAndSundayOfWeek(dt);
}

export function isCurrentWeek(weekStartDate: string, weekEndDate?: string): boolean {
  const curr = getMondayAndSundayOfWeek(new Date());
  if (weekEndDate) {
    return curr.monday === weekStartDate && curr.sunday === weekEndDate;
  }
  return curr.monday === weekStartDate;
}

export function formatWeekLabel(weekStartDate: string, weekEndDate: string): string {
  try {
    const sParts = weekStartDate.split('-');
    const eParts = weekEndDate.split('-');
    const sDate = new Date(Number(sParts[0]), Number(sParts[1]) - 1, Number(sParts[2]), 12, 0, 0);
    const eDate = new Date(Number(eParts[0]), Number(eParts[1]) - 1, Number(eParts[2]), 12, 0, 0);

    const sDay = sDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
    const eDay = eDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
    return `${sDay} – ${eDay}`;
  } catch {
    return `${weekStartDate} – ${weekEndDate}`;
  }
}

/**
 * Safely parse a YYYY-MM-DD string into a local Date at 12:00:00 to avoid any timezone day shift
 */
export function parseDateSafe(dateStr: string): Date {
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0);
  }
  return new Date(dateStr);
}

/**
 * Format a YYYY-MM-DD date safely to short display (e.g., "16 Feb", "16 Feb 2026")
 */
export function formatDateDisplay(dateStr: string, includeYear = false): string {
  try {
    const dt = parseDateSafe(dateStr);
    return dt.toLocaleDateString('en-US', {
      day: 'numeric',
      month: 'short',
      ...(includeYear ? { year: 'numeric' } : {}),
    });
  } catch {
    return dateStr;
  }
}

/**
 * Generates the 7 days (Mon-Sun) info given a week start date (YYYY-MM-DD)
 */
export function getWeekDaysInfo(weekStartDate: string) {
  const todayParts = new Date();
  const todayStr = `${todayParts.getFullYear()}-${String(todayParts.getMonth() + 1).padStart(2, '0')}-${String(todayParts.getDate()).padStart(2, '0')}`;
  const startDt = parseDateSafe(weekStartDate);

  const dayLabels: ('Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun')[] = [
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
    'Sat',
    'Sun',
  ];

  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(startDt);
    d.setDate(startDt.getDate() + i);

    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const dayNum = String(d.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${dayNum}`;

    const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
    const fullDayName = d.toLocaleDateString('en-US', { weekday: 'long' });
    const formattedShort = d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });

    days.push({
      date: dateStr,
      dayKey: dayLabels[i],
      dayName,
      fullDayName,
      formattedShort,
      isToday: dateStr === todayStr,
    });
  }

  return days;
}
