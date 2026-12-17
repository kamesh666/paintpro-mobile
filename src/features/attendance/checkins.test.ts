import { awayCheckins, checkinLine, judge, sitesInSave, type CheckinRow } from './checkins';

const site = { lat: 11.0168, lng: 76.9558 };
const north = (m: number) => site.lat + m / 111_195; // metres north of the pin

describe('judge', () => {
  it('is ok inside the radius and away beyond it', () => {
    expect(judge(site, { ok: true, lat: north(150), lng: site.lng, accuracy: 10 }, 200)).toMatchObject({ status: 'ok', distance_m: 150, accuracy_m: 10 });
    expect(judge(site, { ok: true, lat: north(1400), lng: site.lng, accuracy: 12 }, 200)).toMatchObject({ status: 'away', distance_m: 1400, radius_m: 200 });
  });
  it('gives a rough reading the benefit of the doubt, up to 100 m', () => {
    expect(judge(site, { ok: true, lat: north(250), lng: site.lng, accuracy: 80 }, 200).status).toBe('ok');
    expect(judge(site, { ok: true, lat: north(450), lng: site.lng, accuracy: 900 }, 200).status).toBe('away');
  });
  it('records why there is no location, and sites without a pin', () => {
    expect(judge(site, { ok: false, note: 'Location permission off' }, 200)).toMatchObject({ status: 'no_gps', latitude: null, gps_note: 'Location permission off' });
    expect(judge(null, { ok: true, lat: 1, lng: 2, accuracy: 5 }, 200)).toMatchObject({ status: 'no_pin', latitude: 1, distance_m: null });
  });
});

it('counts painters per site in a save, skipping casual work and zero shifts', () => {
  const m = sitesInSave([
    { site_id: 'a', shift_count: 1 }, { site_id: 'a', shift_count: 1.5 }, { site_id: 'b', shift_count: 0 },
    { site_id: null, is_casual_work: true, shift_count: 1 }, { site_id: 'c', shift_count: '0.5' },
  ]);
  expect([...m]).toEqual([['a', 2], ['c', 1]]);
});

it('describes a check-in', () => {
  expect(checkinLine({ status: 'away', distance_m: 1400, accuracy_m: 12, gps_note: null })).toBe('1.4 km from the site · GPS ±12 m');
  expect(checkinLine({ status: 'ok', distance_m: 40, accuracy_m: null, gps_note: null })).toBe('At the site (40 m)');
  expect(checkinLine({ status: 'no_gps', distance_m: null, accuracy_m: null, gps_note: 'GPS off' })).toBe('No location · GPS off');
});

it('picks away check-ins from today and yesterday by other people, newest first', () => {
  const c = (id: string, date: string, status: string, by = 'sup', at = `${date}T09:00:00Z`) => ({ id, date, status, marked_by: by, marked_at: at }) as CheckinRow;
  const rows = [c('1', '2026-12-17', 'away', 'sup', '2026-12-17T08:00:00Z'), c('2', '2026-12-17', 'ok'), c('3', '2026-12-16', 'away'),
    c('4', '2026-12-15', 'away'), c('5', '2026-12-17', 'away', 'me'), c('6', '2026-12-17', 'away', 'sup', '2026-12-17T10:00:00Z')];
  expect(awayCheckins(rows, '2026-12-17', '2026-12-16', 'me').map((x) => x.id)).toEqual(['6', '1', '3']);
});
