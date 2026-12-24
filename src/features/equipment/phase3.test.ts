import { calculateMeasurementTotals, quotationHtml } from '@/features/sites/estimate';
import { clockTime, equipmentChip, equipmentHistory, equipmentSummary, historyWhen, filterEquipment, stateAfterDispatch, stateAfterReceipt, transferType, whereLine, type EquipmentRow, type TransferRow } from './logic';
import { linkedSites, portfolio, type EngineerRow } from '@/features/engineers/logic';
import type { MeasurementCategory } from '@shared/types';
import type { SiteRow } from '@/features/sites/logic';

describe('calculateMeasurementTotals (port of web)', () => {
  const cats = [
    { id: 'a', name: 'Interior', mode: 'summary', summary_area_sqft: 1000, multiplier_factor: 1.5, rate_per_sqft: 18, items: [] },
    { id: 'b', name: 'Grills', mode: 'detailed', rate_per_sqft: 25, items: [
      { id: 'i', category_id: 'b', name: 'Gate', length_ft: 10, height_ft: 6, quantity: 2, sides_multiplier: 2, deduction_sqft: 10, net_sqft: 0 },
    ] },
  ] as unknown as MeasurementCategory[];
  it('summary area × multiplier, detailed L×H×qty×sides − deduction, then discount and GST', () => {
    const e = calculateMeasurementTotals({ categories: cats, discount_amount: 1000, tax_percent: 18 });
    expect(e.categories[0].total_sqft).toBe(1500);
    expect(e.categories[1].items[0].net_sqft).toBe(230);
    expect(e.total_area_sqft).toBe(1730);
    expect(e.gross_amount).toBe(27000 + 5750);
    expect(e.tax_amount).toBe(Math.round(((32750 - 1000) * 18) / 100));
    expect(e.final_estimate_total).toBe(31750 + 5715);
  });
  it('quotation lists work with amounts', () => {
    const html = quotationHtml({ site_name: 'Kumar', client_name: 'Mr K' } as SiteRow, calculateMeasurementTotals({ categories: cats, tax_percent: 0 }), { name: 'Sri Maha' }, 'Q-1');
    expect(html).toContain('Interior');
    expect(html).toContain('Grand total');
  });
});

const eq = (over: Partial<EquipmentRow>): EquipmentRow => ({
  id: 'e', equipment_code: 'LD-04', name: 'Ladder', category: 'Ladder / Access Equipment', brand: 'x', serial_number: '1', purchase_cost: 8400,
  current_location_type: 'Warehouse', current_site_id: null, current_site_name: null, assigned_to_labour_id: null, assigned_to_labour_name: null,
  condition_status: 'Good', status: 'Available', photo_url: null, service_due_date: null, last_inspected_date: null, last_transfer_date: null,
  model_number: null, purchase_date: null, specifications: null, notes: null, org_id: 'o', user_id: 'u', created_at: '', updated_at: '', ...over,
});

describe('equipment', () => {
  const items = [eq({ id: '1', status: 'Deployed', current_location_type: 'Site', current_site_name: 'Kumar', assigned_to_labour_name: 'Mani G' }),
    eq({ id: '2' }), eq({ id: '3', condition_status: 'Needs Repair' }), eq({ id: '4', status: 'In-Transit' }), eq({ id: '5', status: 'Decommissioned' })];
  it('summary skips decommissioned items', () => {
    expect(equipmentSummary(items)).toMatchObject({ total: 4, atSites: 1, inDepot: 2, moving: 1, needsCare: 1 });
    expect(filterEquipment(items, 'care').map((e) => e.id)).toEqual(['3']);
  });
  it('chips and where-lines read like the canvas', () => {
    expect(equipmentChip(items[0])).toEqual({ label: 'At site', tone: 'acc' });
    expect(equipmentChip(items[2]).label).toBe('Needs repair');
    expect(whereLine(items[0])).toBe('Kumar · with Mani G');
  });
  it('dispatch and receipt move the item the same way as the web', () => {
    expect(transferType('Warehouse', 'Site')).toBe('Warehouse to Site');
    const d = stateAfterDispatch(items[0], 'Good', 'now');
    expect(d).toMatchObject({ status: 'In-Transit', current_location_type: 'In-Transit', current_site_id: null, assigned_to_labour_id: null });
    const t = { to_location_type: 'Site', to_site_id: 's2', to_site_name: 'Velan', assigned_recipient_labour_id: 'l', assigned_recipient_name: 'Prakash' } as TransferRow;
    expect(stateAfterReceipt(items[0], t, 'Fair', 'now')).toMatchObject({ status: 'Deployed', current_site_name: 'Velan', assigned_to_labour_name: 'Prakash', condition_status: 'Fair' });
  });
});

describe('engineers portfolio', () => {
  const eng = { id: 'eng1', name: 'Ramesh Kumar', company_name: 'RK Associates', commission_rate_percent: 3 } as EngineerRow;
  const sites = [
    { id: 's1', client_name: 'Mr Babu', site_type: 'Contract', total_budget: 400000, status: 'Ongoing', engineer_builder_id: 'eng1' },
    { id: 's2', client_name: 'RK Associates – Velan', site_type: 'Labour-Based', client_rate_per_shift: 1000, status: 'Completed' },
    { id: 's3', client_name: 'Other', site_type: 'Contract', total_budget: 9, engineer_builder_id: 'eng2' },
  ] as unknown as SiteRow[];
  it('links by id, falls back to name match only for unlinked sites', () => {
    expect(linkedSites(eng, sites).map((s) => s.id)).toEqual(['s1', 's2']);
  });
  it('totals value, received, commission', () => {
    const att = [{ site_id: 's2', shift_count: 20 }] as never[];
    const p = portfolio(eng, sites, att, [{ site_id: 's1', amount: 100000 }] as never[]);
    expect(p).toMatchObject({ value: 420000, received: 100000, due: 320000, active: 1, commission: 12600 });
  });
});

import { bankSheetHtml, bankSheetRows } from '@/features/pay/bankSheet';
describe('bank transfer sheet', () => {
  it('lists only what is still to pay, with bank or UPI details', () => {
    const st = (id: string, name: string, payable: number, paid: number) => ({ labour: { id, name }, totalPayableAmount: payable, amountPaid: paid }) as never;
    const rows = bankSheetRows([st('a', 'Selvam', 4800, 0), st('b', 'Arun', 3000, 3000), st('c', 'Murugan', 6000, 2000)],
      [{ labour_id: 'a', account_number: '1234567890', ifsc: 'SBIN0001', upi_id: null } as never]);
    expect(rows.map((r) => [r.s.labour.name, r.due])).toEqual([['Murugan', 4000], ['Selvam', 4800]]);
    const html = bankSheetHtml(rows, { business: 'Sri Maha', weekLabel: '23 – 29 Nov' });
    expect(html).toContain('1234567890');
    expect(html).toContain('1 without bank or UPI details');
  });
});

import { generatePayrollCSV, hasPayoutDetails } from '@shared/utils/payrollExport';
describe('payroll CSV (web generator)', () => {
  it('bank format marks painters with and without payout details', () => {
    expect(hasPayoutDetails({ labour_id: 'a', account_holder: 'S', account_number: '123456789012', ifsc: 'SBIN0001234', updated_at: '' })).toBe(true);
    expect(hasPayoutDetails({ labour_id: 'b', account_holder: 'S', account_number: '12', ifsc: 'x', upi_id: 'selvam@okaxis', updated_at: '' })).toBe(true);
    const st = (id: string, name: string, payable: number) => ({ labour: { id, name, phone_number: '9', role: 'Painter' }, totalPayableAmount: payable, amountPaid: 0,
      grossSalary: payable, totalAdvancesToDeduct: 0, previousPendingBalance: 0, isFullySettled: false, totalShiftsWorked: 5, totalDaysWorked: 5 }) as never;
    const csv = generatePayrollCSV([st('a', 'Selvam', 4000), st('b', 'Ravi', 3000)], {
      format: 'bank_bulk_payout', bankDetails: { a: { labour_id: 'a', account_holder: 'Selvam R', account_number: '123456789012', ifsc: 'SBIN0001234', updated_at: '' } },
    });
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('Beneficiary Name');
    expect(csv).toContain('Selvam R');
    expect(csv).toContain('MISSING - add in Labours');
  });
});

describe('equipment times from web and mobile', () => {
  it('reads 24-hour and 12-hour clock times', () => {
    expect(clockTime('20:05')).toBe('20:05');
    expect(clockTime('08:00 PM')).toBe('20:00');
    expect(clockTime('12:15 am')).toBe('00:15');
    expect(clockTime('12:30 PM')).toBe('12:30');
    expect(clockTime('9:07:33')).toBe('09:07');
    expect(clockTime(null)).toBe('00:00');
    expect(clockTime('soon')).toBe('00:00');
  });
  it('never throws on an unreadable date', () => {
    expect(historyWhen('2026-10-03T20:00')).toBe('3 Oct, 20:00');
    expect(historyWhen('2026-10-03')).toBe('3 Oct, 00:00');
    expect(historyWhen('not a date')).toBe('not a date');
  });
  it('builds history from a web transfer saved as "08:00 PM"', () => {
    const t = { equipment_id: 'e1', transfer_date: '2026-10-03', transfer_time: '08:00 PM', received_at: null,
      from_site_name: null, from_location_type: 'Warehouse', to_site_name: 'Villa', to_location_type: 'Site',
      dispatched_by_name: 'Ravi', condition_on_dispatch: 'Good' } as unknown as TransferRow;
    const h = equipmentHistory('e1', [t], []);
    expect(h[0].at).toBe('2026-10-03T20:00');
    expect(historyWhen(h[0].at)).toBe('3 Oct, 20:00');
  });
});
