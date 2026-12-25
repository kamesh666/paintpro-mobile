/** Kinds of work offered when adding to an estimate, with a starting rate per sq ft. */
export const WORK_PRESETS: { name: string; spec: string; rate: number }[] = [
  { name: 'Interior painting', spec: 'Putty, primer, 2 coats emulsion', rate: 22 },
  { name: 'Exterior painting', spec: 'Primer, 2 coats exterior emulsion', rate: 26 },
  { name: 'Ceiling', spec: '2 coats ceiling white', rate: 12 },
  { name: 'Texture wall', spec: 'Texture finish', rate: 65 },
  { name: 'Doors and windows', spec: 'Sanding, primer, 2 coats enamel', rate: 20 },
  { name: 'Grills and gates', spec: 'Red oxide, 2 coats enamel', rate: 18 },
  { name: 'Wood polish', spec: 'Sanding, sealer, PU', rate: 95 },
];

export const presetFor = (name: string) => WORK_PRESETS.find((p) => p.name === name);
