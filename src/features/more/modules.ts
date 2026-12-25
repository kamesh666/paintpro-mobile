import type { Href } from 'expo-router';
import type { Capability } from '@/auth/permissions';
import type { IconName } from '@/components/Icon';

export type ModuleKey =
  | 'attendance-sheet'
  | 'painters' | 'work-entry' | 'advances' | 'crew-plan' | 'materials' | 'material-list' | 'equipment' | 'quality'
  | 'engineers' | 'reports' | 'estimation' | 'calculators' | 'profit-planner' | 'daily-report' | 'shades' | 'studio' | 'visualiser' | 'colour-ideas';

export type ModuleTile = {
  key: ModuleKey; label: string; icon: IconName; phase: number; needs?: Capability; items: string[];
  /** Tile colour from the More artboard; the icon is white on top. */
  color: string;
  /** Set once the module is built; otherwise the tile opens the "coming in phase N" page. */
  route?: Href;
};

/** The More grid from the Mobile app artboards: three tiles a row, each with its own colour. */
export const moduleGroups: { name: string; tiles: ModuleTile[] }[] = [
  { name: 'Work', tiles: [
    { key: 'painters', label: 'Workers', icon: 'painters', color: '#34C759', phase: 2, needs: 'painters.view', route: '/more/painters', items: ['Search and role filter', 'Tap to call or WhatsApp', 'Wage, balance due, advances'] },
    { key: 'work-entry', label: 'Work entries', icon: 'workEntry', color: '#AF52DE', phase: 5, route: '/more/work-entry', items: ['Piece-rate quantity by stage', 'Rate × quantity added to the week'] },
    { key: 'advances', label: 'Advances', icon: 'advances', color: '#FF9F0A', phase: 2, needs: 'advances.view', route: '/more/advances', items: ['Grouped by painter with outstanding total', 'Give an advance offline'] },
    { key: 'attendance-sheet', label: 'Attendance sheet', icon: 'attendance', color: '#0A84FF', phase: 2, needs: 'payroll.view', route: '/more/attendance-sheet', items: ['Who marked each entry', 'Who changed it and when', 'Share as PDF'] },
    { key: 'crew-plan', label: 'Crew plan', icon: 'crewPlan', color: '#30B0C7', phase: 2, needs: 'crew.plan', route: '/more/crew-plan', items: ['Week grid', 'Copy last week'] },
    { key: 'materials', label: 'Materials', icon: 'box', color: '#5E5CE6', phase: 3, route: '/more/materials', items: ['Cross-site inventory', 'Overrun alerts'] },
    { key: 'material-list', label: 'Material list', icon: 'doc', color: '#5856D6', phase: 3, needs: 'field.add', route: '/more/material-list', items: ['Saved kits sized to the job', 'Send on WhatsApp', 'Tick off what arrives'] },
    { key: 'equipment', label: 'Equipment', icon: 'equipment', color: '#8E8E93', phase: 3, route: '/more/equipment', items: ['Dispatch and receive transfers', 'Daily check-in / check-out', 'QR labels'] },
    { key: 'quality', label: 'Quality', icon: 'quality', color: '#F08A00', phase: 5, route: '/more/quality', items: ['Stage checklists to approve', 'Snags with photos'] },
    { key: 'daily-report', label: 'Daily report', icon: 'report', color: '#30B0C7', phase: 5, route: '/more/daily-report', items: ['Weather, work done, issues', 'Attach today’s photos'] },
    { key: 'engineers', label: 'Engineers & builders', icon: 'engineers', color: '#0A84FF', phase: 3, needs: 'engineers.view', route: '/more/engineers', items: ['Directory and referred sites', 'Commission totals'] },
    { key: 'reports', label: 'Reports', icon: 'reports', color: '#FF375F', phase: 4, needs: 'profitability.view', route: '/more/reports', items: ['Labour cross-site weekly', 'Payment mode breakdown', 'Site profitability'] },
  ] },
  { name: 'Tools', tiles: [
    { key: 'estimation', label: 'Estimation', icon: 'estimate', color: '#0071E3', phase: 5, needs: 'clientPayments.manage', route: '/more/estimates', items: ['Quote a client without a project', 'Quotation PDF to share'] },
    { key: 'profit-planner', label: 'Profit planner', icon: 'billing', color: '#34C759', phase: 5, needs: 'profitability.view', route: '/more/profit-planner', items: ['Labour budget that keeps your margin', 'Man-shifts and crew size', 'What-if margins'] },
    { key: 'calculators', label: 'Calculators', icon: 'steel', color: '#C25E00', phase: 5, route: '/more/calculators', items: ['Painting sq ft by room', 'Steel weight', 'Tiles and boxes', 'Concrete mix'] },
  ] },
  { name: 'Colour', tiles: [
    { key: 'shades', label: 'Shade book', icon: 'shades', color: '#0A84FF', phase: 4, route: '/more/shades', items: ['Search 10,500 brand shades', 'Closest match in other brands', 'Save shades per site'] },
    { key: 'colour-ideas', label: 'Colour ideas', icon: 'sparkle', color: '#AF52DE', phase: 4, route: '/more/colour-ideas', items: ['Colour schemes from a room photo', 'Matched to real brand shades', 'Works offline'] },
    { key: 'studio', label: 'Texture studio', icon: 'studio', color: '#6F767B', phase: 4, items: ['Texture catalogue', 'Estimate and proposal PDF'] },
    { key: 'visualiser', label: 'Colour visualiser', icon: 'visualiser', color: '#FF375F', phase: 4, route: '/more/visualiser', items: ['Recolour sample rooms', 'Share or save to a site'] },
  ] },
];

export const findModule = (key: string) => moduleGroups.flatMap((g) => g.tiles).find((t) => t.key === key);
