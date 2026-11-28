/**
 * zod schemas for every table the phone writes. A payload is validated on the
 * phone before it reaches the outbox or Supabase (guide §4 rule 3), so a bad
 * payload fails here and not in Postgres. Field lists follow the live schema
 * (src/shared/types/database.ts, generated 27 Nov 2026).
 */
import { z } from 'zod';

const id = z.string().min(1).max(120);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const money = z.number().finite().min(0).max(100_000_000);
const optText = z.string().max(2000).nullish();

export const paymentMode = z.enum(['Cash', 'PhonePe', 'GPay']);
export const shiftCount = z.union([z.literal(0.5), z.literal(1), z.literal(1.5), z.literal(2)]);

const owned = { id, org_id: id, user_id: id };

export const attendanceSchema = z.object({
  ...owned,
  labour_id: id,
  date: isoDate,
  site_id: id.nullable(),
  shift_count: shiftCount,
  wage_for_day: money,
  is_casual_work: z.boolean(),
  notes: optText,
  stage_id: id.nullish(),
  work_stage_id: id.nullish(),
  work_stage_name: optText,
});

export const advanceSchema = z.object({
  ...owned,
  labour_id: id,
  date: isoDate,
  amount: money.positive(),
  reason: optText,
  payment_mode: paymentMode,
  is_settled: z.boolean().default(false),
  settled_in_payment_id: id.nullish(),
});

export const crewAssignmentSchema = z.object({
  ...owned,
  labour_id: id,
  site_id: id,
  date: isoDate,
  shift_count: shiftCount,
  notes: optText,
});

export const siteExpenseSchema = z.object({
  ...owned,
  site_id: id,
  date: isoDate,
  category: z.string().min(1).max(80),
  item_description: z.string().min(1).max(500),
  amount: money.positive(),
  payment_mode: paymentMode,
  receipt_photo_url: optText,
  notes: optText,
});

export const materialSchema = z.object({
  ...owned,
  site_id: id,
  item_name: z.string().min(1).max(200),
  category: z.string().min(1).max(80),
  brand: z.string().min(1).max(80),
  quantity: z.number().finite().positive(),
  unit: z.string().min(1).max(20),
  color_type: z.string().min(1).max(40),
  shade_name: optText,
  color_code: optText,
  formula_base: optText,
  unit_price: money,
  total_cost: money,
  billing_status: z.string().min(1).max(40),
  is_reimbursed: z.boolean().default(false),
  dispatch_date: isoDate,
  vendor_store_name: optText,
  invoice_bill_number: optText,
  application_area: optText,
  notes: optText,
});

export const sitePhotoSchema = z.object({
  ...owned,
  site_id: id,
  photo_url: z.string().min(1), // storage path after upload
  caption: optText,
  taken_at: z.string().min(10),
  // Columns added by migration 20261127100100 (the app only sends them once it exists).
  stage_category: z.enum(['Before', 'During', 'After']).optional(),
  is_starred: z.boolean().optional(),
  location_tag: optText,
  captured_by_name: optText,
});

export const equipmentCheckEventSchema = z.object({
  ...owned,
  equipment_id: id,
  equipment_name: optText,
  site_id: id.nullish(),
  site_name: optText,
  labour_id: id.nullish(),
  labour_name: optText,
  date: isoDate,
  time: optText,
  event_type: z.string().min(1).max(40),
  condition: z.string().min(1).max(40),
  is_cleaned_and_secured: z.boolean(),
  issues_reported: optText,
  photo_url: optText,
  operating_hours: z.number().finite().min(0).nullish(),
  notes: optText,
});

export const siteStageStatusSchema = z.object({
  id,
  status: z.enum(['Pending', 'In Progress', 'Completed']),
  completion_date: isoDate.nullish(),
});

export const equipmentConditions = ['Brand New', 'Excellent', 'Good', 'Fair', 'Needs Repair', 'Damaged / Missing Parts'] as const;
export const equipmentLocationTypes = ['Warehouse', 'Site', 'Maintenance / Service Center', 'In-Transit'] as const;

/** A dispatch, or its receipt (update). Field names follow the web's EquipmentTransferLog. */
export const equipmentTransferSchema = z.object({
  ...owned,
  equipment_id: id,
  equipment_name: optText,
  transfer_date: isoDate,
  transfer_time: optText,
  transfer_type: z.enum(['Site to Site', 'Warehouse to Site', 'Site to Warehouse', 'Site to Maintenance', 'Maintenance to Warehouse/Site']),
  from_location_type: z.enum(equipmentLocationTypes),
  from_site_id: id.nullish(),
  from_site_name: optText,
  dispatched_by_labour_id: id.nullish(),
  dispatched_by_name: optText,
  condition_on_dispatch: z.enum(equipmentConditions),
  dispatch_notes: optText,
  dispatch_photo_url: optText,
  to_location_type: z.enum(equipmentLocationTypes),
  to_site_id: id.nullish(),
  to_site_name: optText,
  assigned_recipient_labour_id: id.nullish(),
  assigned_recipient_name: optText,
  transported_by_labour_id: id.nullish(),
  transported_by_name: optText,
  vehicle_or_mode: optText,
  status: z.enum(['In-Transit', 'Completed', 'Pending Verification']),
  received_at: z.string().nullish(),
  received_by_labour_id: id.nullish(),
  received_by_name: optText,
  condition_on_receipt: z.enum(equipmentConditions).nullish(),
  receipt_notes: optText,
  receipt_photo_url: optText,
});

/** Where an item is and its state. Only ever sent as an update. */
export const equipmentItemStateSchema = z.object({
  id,
  status: z.enum(['Available', 'Deployed', 'In-Transit', 'Under Maintenance', 'Decommissioned']),
  current_location_type: z.enum(equipmentLocationTypes),
  current_site_id: id.nullable(),
  current_site_name: z.string().nullable(),
  assigned_to_labour_id: id.nullable(),
  assigned_to_labour_name: z.string().nullable(),
  condition_status: z.enum(equipmentConditions),
  last_transfer_date: z.string().nullable(),
  last_inspected_date: isoDate.nullable(),
});

/** Trade Planner stage progress (web statuses use underscores). Update only. */
export const tradeStagePlanUpdateSchema = z.object({
  id,
  progress_pct: z.number().min(0).max(100),
  status: z.enum(['Pending', 'In_Progress', 'Completed']),
});

/** Entities that may be written offline (guide §9). Money and admin stay online-only. */
export const offlineEntities = {
  attendance: attendanceSchema,
  advances: advanceSchema,
  crew_assignments: crewAssignmentSchema,
  site_expenses: siteExpenseSchema,
  materials: materialSchema,
  site_photos: sitePhotoSchema,
  equipment_check_events: equipmentCheckEventSchema,
  site_stages: siteStageStatusSchema,
  equipment_transfers: equipmentTransferSchema,
  equipment_items: equipmentItemStateSchema,
  site_trade_stage_plans: tradeStagePlanUpdateSchema,
} as const;

export type OfflineEntity = keyof typeof offlineEntities;
export type OfflinePayload<E extends OfflineEntity> = z.input<(typeof offlineEntities)[E]>;

export function isOfflineEntity(name: string): name is OfflineEntity {
  return Object.prototype.hasOwnProperty.call(offlineEntities, name);
}

/** Painter add / edit (online-only: wages are admin, guide §9). */
export const labourRoles = ['Master Painter', 'Painter', 'Helper', 'Polisher', 'Spray Specialist', 'Supervisor'] as const;
export const labourSchema = z.object({
  ...owned,
  name: z.string().trim().min(2, 'Enter a name').max(80),
  phone_number: z.string().trim().regex(/^(\+?91)?[6-9]\d{9}$/, 'Enter a 10-digit mobile number'),
  role: z.enum(labourRoles),
  daily_wage: z.number({ message: 'Enter the wage for one shift' }).finite().positive('Wage must be more than 0').max(100_000),
  joined_date: isoDate,
  notes: optText,
  is_active: z.boolean(),
});
export type LabourInput = z.input<typeof labourSchema>;
