import { distanceM, fmtDistance, isShortMapsLink, parseLocation, resolveShortLink, shareMessage, whatsappLink } from './location';

describe('parseLocation', () => {
  const pt = { lat: 11.0168, lng: 76.9558 };
  it.each([
    ['https://maps.google.com/?q=11.0168,76.9558'],
    ['https://www.google.com/maps/search/?api=1&query=11.0168%2C76.9558'],
    ['https://www.google.com/maps/place/Gandhipuram/@11.0100,76.9500,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d11.0168!4d76.9558'],
    ['https://www.google.com/maps/@11.0168,76.9558,18z'],
    ['geo:11.0168,76.9558?q=11.0168,76.9558'],
    ['11.0168, 76.9558'],
    ['https://www.google.com/maps/search/11.0168,+76.9558?entry=tts'],
  ])('%s', (s) => expect(parseLocation(s)).toEqual(pt));
  it('prefers the pin over the map centre', () => {
    expect(parseLocation('https://www.google.com/maps/place/X/@11.01,76.95,17z/data=!3d11.0168!4d76.9558')).toEqual(pt);
  });
  it('rejects text without a point, out-of-range numbers and 0,0', () => {
    expect(parseLocation('Near the bus stand')).toBeNull();
    expect(parseLocation('95.1, 76.9')).toBeNull();
    expect(parseLocation('0,0')).toBeNull();
    expect(parseLocation('')).toBeNull();
  });
});

describe('short links', () => {
  it('spots them', () => {
    expect(isShortMapsLink('https://maps.app.goo.gl/AbCd123')).toBe(true);
    expect(isShortMapsLink('maps.app.goo.gl/AbCd123')).toBe(true);
    expect(isShortMapsLink('https://maps.google.com/?q=1,2')).toBe(false);
  });
  it('follows the redirect, then falls back to the page', async () => {
    const f1 = jest.fn(async () => ({ url: 'https://www.google.com/maps/place/x/data=!3d11.0168!4d76.9558', text: async () => '' })) as unknown as typeof fetch;
    expect(await resolveShortLink('maps.app.goo.gl/x', f1)).toEqual({ lat: 11.0168, lng: 76.9558 });
    const f2 = jest.fn(async () => ({ url: 'https://consent.google.com/', text: async () => '<a href="x">!3d11.0168!4d76.9558</a>' })) as unknown as typeof fetch;
    expect(await resolveShortLink('https://maps.app.goo.gl/x', f2)).toEqual({ lat: 11.0168, lng: 76.9558 });
  });
});

it('builds the painters message and WhatsApp link', () => {
  const msg = shareMessage({ site_name: 'Sridhar palldam', client_name: 'Sridhar', address: 'Palladam' }, { lat: 11.0168, lng: 76.9558 }, 'Gate code 42');
  expect(msg).toBe('Site: Sridhar palldam\nClient: Sridhar\nAddress: Palladam\nLocation: https://www.google.com/maps/search/?api=1&query=11.0168,76.9558\nGate code 42');
  expect(whatsappLink('a b')).toBe('https://wa.me/?text=a%20b');
});

it('measures distance', () => {
  const d = distanceM({ lat: 11.0168, lng: 76.9558 }, { lat: 11.0268, lng: 76.9558 });
  expect(Math.round(d)).toBe(1112);
  expect(fmtDistance(d)).toBe('1.1 km');
  expect(fmtDistance(184)).toBe('180 m');
});
