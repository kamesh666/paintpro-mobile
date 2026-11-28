import type { Capability } from '@/auth/permissions';
import type { IconName } from '@/components/Icon';
import { moduleChip } from '@/theme/tokens';

export type ModuleKey =
  | 'painters' | 'advances' | 'crew-plan' | 'materials' | 'equipment'
  | 'engineers' | 'reports' | 'shades' | 'studio' | 'visualiser';

export type ModuleTile = {
  key: ModuleKey; label: string; icon: IconName; phase: number; needs?: Capability; items: string[];
  /** Set once the module is built; otherwise the tile opens the "coming in phase N" page. */
  route?: '/more/painters' | '/more/advances' | '/more/crew-plan' | '/more/equipment' | '/more/engineers' | '/more/reports' | '/more/shades' | '/more/visualiser';
};

/** The More grid from the canvas, grouped and coloured by module chip. */
export const moduleGroups: { name: string; chip: string; tiles: ModuleTile[] }[] = [
  { name: 'Crew', chip: moduleChip.people, tiles: [
    { key: 'painters', label: 'Painters', icon: 'painters', phase: 2, needs: 'painters.view', route: '/more/painters', items: ['Search and role filter', 'Tap to call or WhatsApp', 'Wage, balance due, advances'] },
    { key: 'advances', label: 'Advances', icon: 'advances', phase: 2, needs: 'advances.view', route: '/more/advances', items: ['Grouped by painter with outstanding total', 'Give an advance offline'] },
    { key: 'crew-plan', label: 'Crew plan', icon: 'crewPlan', phase: 2, needs: 'crew.plan', route: '/more/crew-plan', items: ['Week grid', 'Copy last week'] },
  ] },
  { name: 'Stock', chip: moduleChip.stock, tiles: [
    { key: 'materials', label: 'Materials', icon: 'materials', phase: 3, items: ['Cross-site inventory', 'Overrun alerts'] },
    { key: 'equipment', label: 'Equipment', icon: 'equipment', phase: 3, route: '/more/equipment', items: ['Dispatch and receive transfers', 'Daily check-in / check-out', 'QR labels'] },
  ] },
  { name: 'Business', chip: moduleChip.sites, tiles: [
    { key: 'engineers', label: 'Engineers & builders', icon: 'engineers', phase: 3, needs: 'engineers.view', route: '/more/engineers', items: ['Directory and referred sites', 'Commission totals'] },
    { key: 'reports', label: 'Reports', icon: 'reports', phase: 4, needs: 'profitability.view', route: '/more/reports', items: ['Labour cross-site weekly', 'Payment mode breakdown', 'Site profitability'] },
  ] },
  { name: 'Colour', chip: moduleChip.colour, tiles: [
    { key: 'shades', label: 'Shade book', icon: 'shades', phase: 4, route: '/more/shades', items: ['Search 10,500 brand shades', 'Closest match in other brands', 'Save shades per site'] },
    { key: 'studio', label: 'Texture studio', icon: 'studio', phase: 4, items: ['Texture catalogue', 'Estimate and proposal PDF'] },
    { key: 'visualiser', label: 'Colour visualiser', icon: 'visualiser', phase: 4, route: '/more/visualiser', items: ['Recolour sample rooms', 'Share or save to a site'] },
  ] },
];

export const findModule = (key: string) => moduleGroups.flatMap((g) => g.tiles).find((t) => t.key === key);
