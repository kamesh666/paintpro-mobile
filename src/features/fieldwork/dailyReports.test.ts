import { asWeather, linesOf, localToUpload, mergeReports, newReportId, shareText, toCached, toPayload, type DailyReportRow } from './dailyReports';

const who = { orgId: 'org1', userId: 'u1', name: 'Ravi' };
const input = { siteId: 's1', date: '2026-12-24', weather: 'Rain' as const, present: 4.4, lines: [' Putty first coat ', '', 'Primer'], issues: ' Late paint ' };

describe('daily reports (web table)', () => {
  it('reads the web weather and the old phone weather', () => {
    expect(asWeather('Heavy rain')).toBe('Heavy rain');
    expect(asWeather('sun')).toBe('Sunny');
    expect(asWeather(null)).toBeNull();
    expect(asWeather('Snow')).toBeNull();
  });

  it('saves work done as one text block and leaves photos and project to the server', () => {
    const p = toPayload(input, who);
    expect(p).toEqual({ id: 'dr_s1_2026-12-24', org_id: 'org1', site_id: 's1', date: '2026-12-24', weather: 'Rain',
      work_done: 'Putty first coat\nPrimer', workers_present: 4, issues: 'Late paint', created_by_name: 'Ravi' });
    expect(p).not.toHaveProperty('photo_paths');
    expect(p).not.toHaveProperty('project_id');
  });

  it('keeps the id, photos and first save of a report made on the web', () => {
    const web = { id: 'dr_web123', photo_paths: ['org/p.jpg'], project_id: 'p1', created_by: 'u9', created_at: '2026-12-24T08:00:00Z' } as DailyReportRow;
    const c = toCached({ ...input, present: null, issues: '' }, who, '2026-12-24T10:00:00Z', web);
    expect(c).toMatchObject({ id: 'dr_web123', photo_paths: ['org/p.jpg'], project_id: 'p1', created_by: 'u9', workers_present: null, issues: null });
  });

  it('splits work done into lines, dropping bullets', () => {
    expect(linesOf({ work_done: '• Putty\n- Primer\n\n  Sanding ' })).toEqual(['Putty', 'Primer', 'Sanding']);
    expect(linesOf({ work_done: null })).toEqual([]);
  });

  it('uploads only the newest phone report per site and day', () => {
    const base = { weather: 'sun' as const, present: 2, issues: '' };
    const up = localToUpload([
      { ...base, id: 'a', at: '2026-12-24T09:00:00Z', siteId: 's1', date: '2026-12-24', lines: ['old'] },
      { ...base, id: 'b', at: '2026-12-24T18:00:00Z', siteId: 's1', date: '2026-12-24', lines: ['new'] },
      { ...base, id: 'c', at: '2026-12-23T18:00:00Z', siteId: 's2', date: '2026-12-23', lines: ['other'] },
    ]);
    expect(up).toHaveLength(2);
    expect(up.find((r) => r.siteId === 's1')).toMatchObject({ lines: ['new'], weather: 'Sunny' });
  });

  it('matches by site and day, so a phone save lands on the web report', () => {
    const row = (id: string, date: string, upd: string, issues: string | null = null) =>
      ({ id, site_id: 's1', date, updated_at: upd, issues, photo_paths: [] } as unknown as DailyReportRow);
    const m = mergeReports([row('web1', '2026-12-23', '1'), row('web2', '2026-12-24', '1')], [row(newReportId('s1', '2026-12-23'), '2026-12-23', '2', 'edited')]);
    expect(m.map((r) => r.id)).toEqual(['web2', 'web1']);
    expect(m[1].issues).toBe('edited');
  });

  it('writes a WhatsApp message', () => {
    const t = shareText({ date: '2026-12-24', weather: 'Cloudy', workers_present: 6, work_done: 'Primer on east wall', issues: 'Rain at 3 pm', created_by_name: 'Ravi' },
      'Anna Nagar villa', 'SM Painting');
    expect(t).toContain('*Daily report · Anna Nagar villa*');
    expect(t).toContain('Thursday, 24 Dec 2026');
    expect(t).toContain('Weather: Cloudy');
    expect(t).toContain('• Primer on east wall');
    expect(t).toContain('— Ravi · SM Painting');
  });
});
