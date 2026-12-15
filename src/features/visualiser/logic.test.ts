import { ROOMS, paintList, paintUniform, surfaceAt, usedColours } from './logic';

describe('visualiser rooms', () => {
  it('ships the five sample rooms with tap grids and wall references', () => {
    expect(ROOMS.map((r) => r.id).sort()).toEqual(['bedroom', 'bedroom-sage', 'house-exterior', 'living-room', 'living-sage']);
    for (const r of ROOMS) {
      expect(r.grid.cells).toHaveLength(r.grid.w * r.grid.h);
      for (const s of r.surfaces) expect(s.ref).toBeGreaterThan(0.05);
    }
  });

  it('finds a surface under a tap and nothing outside the photo', () => {
    const room = ROOMS.find((r) => r.id === 'living-room')!;
    const hits = new Set<string>();
    for (let y = 0.05; y < 1; y += 0.1) for (let x = 0.05; x < 1; x += 0.1) { const s = surfaceAt(room, x, y); if (s) hits.add(s.id); }
    expect(hits.size).toBeGreaterThanOrEqual(3);
    expect(surfaceAt(room, -0.1, 0.5)).toBeNull();
    expect(surfaceAt(room, 0.5, 1)).toBeNull();
  });

  it('turns hex into shader colour and lists the paints chosen', () => {
    expect(paintUniform('#FF8000')).toEqual([1, 128 / 255, 0]);
    const room = ROOMS.find((r) => r.id === 'bedroom-sage')!;
    const scheme = room.schemes![0];
    const lines = paintList(room, scheme.colours);
    expect(lines.length).toBe(Object.keys(scheme.colours).filter((k) => room.surfaces.some((s) => s.id === k)).length);
    expect(lines[0]).toContain(scheme.colours[room.surfaces[0].id].hex);
  });

  it('groups surfaces that share a paint on the share card', () => {
    const room = ROOMS.find((r) => r.id === 'bedroom-sage')!;
    const [a, b, c] = room.surfaces;
    const daybreak = { hex: '#f0e6d2', name: 'Daybreak', brand: 'Asian Paints', code: '0942' };
    const rows = usedColours(room, { [a.id]: daybreak, [b.id]: { hex: '#F28C28', name: 'Orange' }, [c.id]: daybreak });
    expect(rows).toEqual([
      { surfaces: [a.name, c.name], hex: '#F0E6D2', name: 'Daybreak', brand: 'Asian Paints', code: '0942' },
      { surfaces: [b.name], hex: '#F28C28', name: 'Orange', brand: undefined, code: undefined },
    ]);
  });
});
