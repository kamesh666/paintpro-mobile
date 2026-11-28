/**
 * Indian Financial Year (April 1 – March 31) & Monthly Scoping Engine
 * Dual temporal controls bound to URL query strings (?fy=...&month=...)
 */

export interface FiscalMonthInfo {
  key: string; // e.g. "2026-09"
  monthNumber: number; // 1-12 (1 = Jan, 9 = Sep)
  fiscalIndex: number; // 0-11 (0 = Apr, 5 = Sep, 11 = Mar)
  year: number; // 2026 or 2027
  name: string; // "September"
  shortName: string; // "Sep"
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  startDate: string; // "2026-09-01"
  endDate: string; // "2026-09-30"
  label: string; // "Sep 2026"
}

export interface FiscalScope {
  fyKey: string; // "2026-27"
  fyStartYear: number; // 2026
  fyEndYear: number; // 2027
  fyLabel: string; // "FY 2026–27"
  fyStartDate: string; // "2026-04-01"
  fyEndDate: string; // "2027-03-31"
  monthKey: string; // "all" | "2026-09" | "Q1" | ...
  monthLabel: string; // "Full Financial Year" | "Sep 2026" | "Q2 (Jul–Sep 2026)"
  selectedQuarter?: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  startDate: string; // Effective reporting period start date "YYYY-MM-DD"
  endDate: string; // Effective reporting period end date "YYYY-MM-DD"
  formattedDualLabel: string; // e.g. "FY 2026–27 • Sep 2026" or "FY 2026–27 • Full Year"
  isFullYear: boolean;
  isCurrentFY: boolean;
  isCurrentMonth: boolean;
}

/**
 * Derives Indian Financial Year start year from a given date
 * (April 1 to Dec 31 -> Year Y; Jan 1 to Mar 31 -> Year Y-1)
 */
export function getFiscalStartYear(date: Date = new Date()): number {
  const year = date.getFullYear();
  const month = date.getMonth(); // 0 = Jan, 3 = Apr, 8 = Sep
  return month < 3 ? year - 1 : year;
}

/**
 * Returns formatted FY key (e.g. "2026-27") for a given start year (2026)
 */
export function formatFyKey(startYear: number): string {
  const nextShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${nextShort}`;
}

/**
 * Returns formatted FY display label (e.g. "FY 2026–27")
 */
export function formatFyLabel(startYear: number): string {
  const nextShort = String((startYear + 1) % 100).padStart(2, '0');
  return `FY ${startYear}–${nextShort}`;
}

/**
 * Parses a FY string like "2026-27" or "2026" into the start year 2026
 */
export function parseFyKey(fyStr?: string | null): number {
  if (!fyStr) return getFiscalStartYear();
  const clean = fyStr.trim().replace(/^fy/i, '').trim();
  const parts = clean.split(/[-–_]/);
  const first = parseInt(parts[0], 10);
  if (!isNaN(first) && first > 2000 && first < 2100) {
    return first;
  }
  return getFiscalStartYear();
}

/**
 * Returns the 12 fiscal months in sequential Indian fiscal order (Apr -> Mar)
 */
export function getFiscalMonthsForYear(startYear: number): FiscalMonthInfo[] {
  const months: FiscalMonthInfo[] = [
    { key: `${startYear}-04`, monthNumber: 4, fiscalIndex: 0, year: startYear, name: 'April', shortName: 'Apr', quarter: 'Q1', startDate: `${startYear}-04-01`, endDate: `${startYear}-04-30`, label: `Apr ${startYear}` },
    { key: `${startYear}-05`, monthNumber: 5, fiscalIndex: 1, year: startYear, name: 'May', shortName: 'May', quarter: 'Q1', startDate: `${startYear}-05-01`, endDate: `${startYear}-05-31`, label: `May ${startYear}` },
    { key: `${startYear}-06`, monthNumber: 6, fiscalIndex: 2, year: startYear, name: 'June', shortName: 'Jun', quarter: 'Q1', startDate: `${startYear}-06-01`, endDate: `${startYear}-06-30`, label: `Jun ${startYear}` },
    
    { key: `${startYear}-07`, monthNumber: 7, fiscalIndex: 3, year: startYear, name: 'July', shortName: 'Jul', quarter: 'Q2', startDate: `${startYear}-07-01`, endDate: `${startYear}-07-31`, label: `Jul ${startYear}` },
    { key: `${startYear}-08`, monthNumber: 8, fiscalIndex: 4, year: startYear, name: 'August', shortName: 'Aug', quarter: 'Q2', startDate: `${startYear}-08-01`, endDate: `${startYear}-08-31`, label: `Aug ${startYear}` },
    { key: `${startYear}-09`, monthNumber: 9, fiscalIndex: 5, year: startYear, name: 'September', shortName: 'Sep', quarter: 'Q2', startDate: `${startYear}-09-01`, endDate: `${startYear}-09-30`, label: `Sep ${startYear}` },
    
    { key: `${startYear}-10`, monthNumber: 10, fiscalIndex: 6, year: startYear, name: 'October', shortName: 'Oct', quarter: 'Q3', startDate: `${startYear}-10-01`, endDate: `${startYear}-10-31`, label: `Oct ${startYear}` },
    { key: `${startYear}-11`, monthNumber: 11, fiscalIndex: 7, year: startYear, name: 'November', shortName: 'Nov', quarter: 'Q3', startDate: `${startYear}-11-01`, endDate: `${startYear}-11-30`, label: `Nov ${startYear}` },
    { key: `${startYear}-12`, monthNumber: 12, fiscalIndex: 8, year: startYear, name: 'December', shortName: 'Dec', quarter: 'Q3', startDate: `${startYear}-12-01`, endDate: `${startYear}-12-31`, label: `Dec ${startYear}` },
    
    { key: `${startYear + 1}-01`, monthNumber: 1, fiscalIndex: 9, year: startYear + 1, name: 'January', shortName: 'Jan', quarter: 'Q4', startDate: `${startYear + 1}-01-01`, endDate: `${startYear + 1}-01-31`, label: `Jan ${startYear + 1}` },
    { key: `${startYear + 1}-02`, monthNumber: 2, fiscalIndex: 10, year: startYear + 1, name: 'February', shortName: 'Feb', quarter: 'Q4', startDate: `${startYear + 1}-02-01`, endDate: `${startYear + 1}-02-${(startYear + 1) % 4 === 0 ? '29' : '28'}`, label: `Feb ${startYear + 1}` },
    { key: `${startYear + 1}-03`, monthNumber: 3, fiscalIndex: 11, year: startYear + 1, name: 'March', shortName: 'Mar', quarter: 'Q4', startDate: `${startYear + 1}-03-01`, endDate: `${startYear + 1}-03-31`, label: `Mar ${startYear + 1}` },
  ];
  return months;
}

/**
 * Returns available FY options (e.g. 5-year sliding window around current year)
 */
export function getAvailableFiscalYears(): { key: string; startYear: number; label: string; isCurrent: boolean }[] {
  const currentStartYear = getFiscalStartYear();
  const years = [];
  for (let y = currentStartYear - 2; y <= currentStartYear + 2; y++) {
    years.push({
      key: formatFyKey(y),
      startYear: y,
      label: formatFyLabel(y),
      isCurrent: y === currentStartYear,
    });
  }
  return years;
}

/**
 * Constructs a full FiscalScope configuration object from FY key and Month key
 */
export function buildFiscalScope(fyInput?: string | null, monthInput?: string | null): FiscalScope {
  const currentFyStart = getFiscalStartYear();
  const fyStartYear = parseFyKey(fyInput);
  const fyEndYear = fyStartYear + 1;
  const fyKey = formatFyKey(fyStartYear);
  const fyLabel = formatFyLabel(fyStartYear);
  const fyStartDate = `${fyStartYear}-04-01`;
  const fyEndDate = `${fyEndYear}-03-31`;

  const isCurrentFY = fyStartYear === currentFyStart;
  const fiscalMonths = getFiscalMonthsForYear(fyStartYear);

  // Determine current month key
  const now = new Date();
  const nowYear = now.getFullYear();
  const nowMonth = String(now.getMonth() + 1).padStart(2, '0');
  const currentMonthKey = `${nowYear}-${nowMonth}`;

  let monthKey = (monthInput || '').trim().toLowerCase();
  
  // Default to current month if viewing current FY and no month specified, or 'all' if not
  if (!monthKey) {
    if (isCurrentFY) {
      monthKey = currentMonthKey;
    } else {
      monthKey = 'all';
    }
  }

  // Handle quarter aliases e.g. "q1", "q2", "q3", "q4"
  if (['q1', 'q2', 'q3', 'q4'].includes(monthKey)) {
    const q = monthKey.toUpperCase() as 'Q1' | 'Q2' | 'Q3' | 'Q4';
    let qStart = `${fyStartYear}-04-01`;
    let qEnd = `${fyStartYear}-06-30`;
    let qLabel = `Q1 (Apr–Jun ${fyStartYear})`;

    if (q === 'Q2') {
      qStart = `${fyStartYear}-07-01`;
      qEnd = `${fyStartYear}-09-30`;
      qLabel = `Q2 (Jul–Sep ${fyStartYear})`;
    } else if (q === 'Q3') {
      qStart = `${fyStartYear}-10-01`;
      qEnd = `${fyStartYear}-12-31`;
      qLabel = `Q3 (Oct–Dec ${fyStartYear})`;
    } else if (q === 'Q4') {
      qStart = `${fyEndYear}-01-01`;
      qEnd = `${fyEndYear}-03-31`;
      qLabel = `Q4 (Jan–Mar ${fyEndYear})`;
    }

    return {
      fyKey,
      fyStartYear,
      fyEndYear,
      fyLabel,
      fyStartDate,
      fyEndDate,
      monthKey: q,
      monthLabel: qLabel,
      selectedQuarter: q,
      startDate: qStart,
      endDate: qEnd,
      formattedDualLabel: `${fyLabel} • ${q}`,
      isFullYear: false,
      isCurrentFY,
      isCurrentMonth: false,
    };
  }

  // Check if monthKey is "all" or "full"
  if (monthKey === 'all' || monthKey === 'fullyear' || monthKey === 'full') {
    return {
      fyKey,
      fyStartYear,
      fyEndYear,
      fyLabel,
      fyStartDate,
      fyEndDate,
      monthKey: 'all',
      monthLabel: 'Full Fiscal Year',
      startDate: fyStartDate,
      endDate: fyEndDate,
      formattedDualLabel: `${fyLabel} • Full Year`,
      isFullYear: true,
      isCurrentFY,
      isCurrentMonth: false,
    };
  }

  // Try to match with one of the 12 fiscal months
  let matchedMonth = fiscalMonths.find(m => m.key.toLowerCase() === monthKey);
  
  // Also support short month name e.g. "sep", "09", "9"
  if (!matchedMonth) {
    matchedMonth = fiscalMonths.find(m => 
      m.shortName.toLowerCase() === monthKey ||
      String(m.monthNumber).padStart(2, '0') === monthKey.padStart(2, '0')
    );
  }

  // If still not matched, fallback to current month if in FY or April
  if (!matchedMonth) {
    if (isCurrentFY) {
      matchedMonth = fiscalMonths.find(m => m.key === currentMonthKey) || fiscalMonths[0];
    } else {
      matchedMonth = fiscalMonths[0]; // April of that FY
    }
  }

  const isCurrentMonth = isCurrentFY && matchedMonth.key === currentMonthKey;

  return {
    fyKey,
    fyStartYear,
    fyEndYear,
    fyLabel,
    fyStartDate,
    fyEndDate,
    monthKey: matchedMonth.key,
    monthLabel: matchedMonth.label,
    selectedQuarter: matchedMonth.quarter,
    startDate: matchedMonth.startDate,
    endDate: matchedMonth.endDate,
    formattedDualLabel: `${fyLabel} • ${matchedMonth.label}`,
    isFullYear: false,
    isCurrentFY,
    isCurrentMonth,
  };
}

/**
 * URL Query helper to read ?fy=...&month=... from location.search
 */
export function readFiscalScopeFromUrl(): FiscalScope {
  if (typeof window === 'undefined' || !window.location?.search) {
    return buildFiscalScope();
  }
  const params = new URLSearchParams(window.location.search);
  const fy = params.get('fy');
  const month = params.get('month');
  return buildFiscalScope(fy, month);
}

/**
 * URL Query helper to synchronize ?fy=...&month=... without page reload
 */
export function syncFiscalScopeToUrl(scope: FiscalScope, replace = true): void {
  if (typeof window === 'undefined' || !window.location?.href || !window.history) return;
  const url = new URL(window.location.href);
  url.searchParams.set('fy', scope.fyKey);
  url.searchParams.set('month', scope.monthKey);

  if (replace) {
    window.history.replaceState(null, '', url.toString());
  } else {
    window.history.pushState(null, '', url.toString());
  }
}

/**
 * Opening Balance & Carry-Forward Calculations Engine
 */
export interface ScopedOpeningClosingMetric {
  openingBalance: number; // Cumulative balance brought forward before startDate
  periodEarnedOrIncurred: number; // Gross In-Scope Activity
  periodSettledOrCollected: number; // Net Settlements/Payments In-Scope
  closingCarryForward: number; // Opening + Period Delta
}

/**
 * Evaluates whether a given ISO date (YYYY-MM-DD) falls within the fiscal scope window
 */
export function isDateInFiscalScope(dateStr: string, scope: FiscalScope): boolean {
  if (!dateStr) return false;
  return dateStr >= scope.startDate && dateStr <= scope.endDate;
}

/**
 * Evaluates whether a given date is strictly prior to the fiscal scope (for opening balance)
 */
export function isDatePriorToFiscalScope(dateStr: string, scope: FiscalScope): boolean {
  if (!dateStr) return false;
  return dateStr < scope.startDate;
}
