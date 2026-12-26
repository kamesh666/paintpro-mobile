export type LabourRole = 'Painter' | 'Helper' | 'Supervisor' | 'Master Painter' | 'Polisher' | 'Spray Specialist';

export type UserRole = 'Contractor' | 'Supervisor';

export type SiteStatus = 'Ongoing' | 'Completed' | 'On Hold';

export type SiteType = 'Contract' | 'Labour-Based';

export type ContractType = 'LABOUR_ONLY' | 'MATERIAL_AND_LABOUR';

export type PaymentMode = 'Cash' | 'PhonePe' | 'GPay';

export type PaymentStatus = 'Pending' | 'Paid';

export type ShiftCount = 0.5 | 1 | 1.5 | 2;

export interface Organization {
  id: string;
  name: string;
  org_code: string; // e.g. 'ORG-ANANDHAN-77' for easy supervisor joining
  owner_id: string; // Contractor user_id
  currency: string;
  created_at: string;
  phone_number?: string;
  address?: string;
}

export interface OrganizationMember {
  id: string;
  org_id: string;
  user_id: string;
  name: string;
  email: string;
  role: UserRole;
  phone_number?: string;
  assigned_site_ids?: string[]; // Optional site scoping for field supervisors
  is_active: boolean;
  created_at: string;
  /** Salted hash of the local (offline-mode) password. Never store plaintext. */
  password_hash?: string;
  /** @deprecated legacy plaintext; scrubbed on load by StorageService.migrateLegacyPasswords */
  initial_password?: string;
}

export interface Profile {
  id: string;
  full_name: string;
  business_name?: string;
  phone_number?: string;
  created_at: string;
  currency?: string;
  role?: UserRole; // 'Contractor' (Admin/Owner) | 'Supervisor' (Field Manager)
  org_id?: string; // Organization Tenant ID
  org_name?: string;
  org_code?: string;
  assigned_site_ids?: string[];
  avatar_url?: string; // Contractor Profile Avatar Image URL
  logo_url?: string; // Company / Business Logo Image URL
  trade_specialization?: string; // Trade Specialization (e.g., Residential & Commercial Painting, Texture, Epoxy)
  primary_operating_hub?: string; // Primary Operating Hub / City
  gstin?: string; // GSTIN Identification Number
  gst_number?: string; // Alternative GSTIN Identification Number
  contractor_license?: string; // Contractor License / Trade Registration Number
  depot_address?: string; // Depot / Yard Address
  address?: string; // Registered Business / Office Address
  pan_number?: string; // Permanent Account Number
  tagline?: string; // Slogan / Business Subtitle
  email?: string;
}

export interface User {
  id: string;
  email: string;
  profile?: Profile;
  role?: UserRole;
  org_id?: string;
}

export interface RegisteredUser {
  id: string;
  email: string;
  /** Salted hash of the local (offline-mode) password. Never store plaintext. */
  passwordHash?: string;
  /** @deprecated legacy plaintext; scrubbed on load by StorageService.migrateLegacyPasswords */
  password?: string;
  fullName: string;
  businessName: string;
  phoneNumber?: string;
  role: UserRole;
  orgId: string;
  profile: Profile;
  createdAt: string;
}

export interface Labour {
  id: string;
  user_id: string;
  org_id?: string;
  name: string;
  phone_number: string;
  role: LabourRole;
  daily_wage: number;
  is_active: boolean;
  is_deleted?: boolean;
  deleted_at?: string | null;
  joined_date: string;
  notes?: string;
  created_at: string;
}

export interface Site {
  id: string;
  user_id: string;
  org_id?: string;
  site_name: string;
  client_name: string;
  engineer_builder_id?: string | null; // Foreign key linking to EngineerBuilder parent entity
  engineer_builder_name?: string; // Cached/denormalized entity name for display
  address: string;
  site_type?: SiteType; // 'Contract' | 'Labour-Based', defaults to 'Contract'
  contract_type?: ContractType;
  target_margin_pct?: number;
  contingency_pct?: number;
  client_rate_per_shift?: number | null; // e.g. 900.00, required when site_type === 'Labour-Based'
  total_budget: number; // For Contract: total budget; for Labour-Based: 0 or optional
  estimated_material_budget?: number; // Estimated material budget (INR)
  start_date: string;
  end_date?: string | null;
  status: SiteStatus;
  notes?: string;
  created_at: string;
}

export interface Attendance {
  id: string;
  user_id: string;
  org_id?: string;
  labour_id: string;
  date: string; // YYYY-MM-DD
  site_id?: string | null; // Nullable for casual work
  stage_id?: string | null; // Linked Process Stage Milestone (Nullable for unassigned/casual)
  shift_count: ShiftCount;
  wage_for_day: number; // daily_wage * shift_count (or custom negotiated)
  is_casual_work: boolean; // true when site_id is null / casual
  notes?: string;
  created_at: string;
}

export interface DailyWorkerShiftEntry {
  attendanceId: string;
  labourId: string;
  labourName: string;
  role: LabourRole;
  shiftCount: ShiftCount;
  wageForDay: number;
  notes?: string;
}

export interface DailyShiftBreakdown {
  date: string; // YYYY-MM-DD
  dayName: string; // 'Monday', 'Tuesday', etc.
  formattedDate: string; // e.g. '23 Feb'
  shiftsCount: number; // sum of shift_count for this day
  headcount: number; // count of unique workers
  labourCost: number; // sum of wage_for_day
  billingAmount: number; // shiftsCount * clientRatePerShift
  dailyMargin: number; // billingAmount - labourCost
  workerEntries: DailyWorkerShiftEntry[];
}

export interface SiteWeeklyBilling {
  site: Site;
  weekStartDate: string; // YYYY-MM-DD (Monday)
  weekEndDate: string; // YYYY-MM-DD (Sunday)
  totalShiftsWorked: number; // Sum of shift_count for the week
  clientRatePerShift: number; // site.client_rate_per_shift || 0
  totalClientBilling: number; // totalShiftsWorked * clientRatePerShift
  totalLabourCost: number; // Sum of attendance.wage_for_day
  weeklyMargin: number; // totalClientBilling - totalLabourCost
  profitMarginPercent: number; // (weeklyMargin / totalClientBilling) * 100
  dailyBreakdown: DailyShiftBreakdown[];
  uniqueWorkersCount: number;
  totalDaysWorked: number;
  allTimeShifts: number;
  allTimeBilling: number;
  allTimeLabourCost: number;
  allTimeMargin: number;
}

export interface SalaryAdvance {
  id: string;
  user_id: string;
  org_id?: string;
  labour_id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  reason?: string;
  payment_mode: PaymentMode;
  is_settled: boolean;
  settled_in_payment_id?: string | null;
  /** Monday of the week it is taken back from pay. Empty = the week it was given. */
  deduct_week?: string | null;
  /** The advance this part was split from. Empty for a whole advance. */
  split_from?: string | null;
  created_at: string;
}

export interface WeeklyPayment {
  id: string;
  user_id: string;
  org_id?: string;
  labour_id: string;
  week_start_date: string; // YYYY-MM-DD
  week_end_date: string; // YYYY-MM-DD
  total_days_worked: number;
  total_shifts_worked: number;
  gross_salary: number;
  advances_deducted: number;
  previous_pending_balance?: number;
  total_payable_amount?: number;
  amount_paid?: number;
  remaining_pending_balance?: number;
  net_salary_paid: number;
  payment_mode: PaymentMode;
  payment_status: PaymentStatus;
  paid_date?: string | null; // YYYY-MM-DD
  notes?: string;
  created_at: string;
}

export interface ClientPayment {
  id: string;
  user_id: string;
  org_id?: string;
  site_id: string; // References sites.id (site_type === 'Contract' | 'Labour-Based')
  payment_date: string; // YYYY-MM-DD
  amount: number; // Amount received from client
  payment_mode: PaymentMode; // 'Cash' | 'PhonePe' | 'GPay'
  transaction_ref?: string; // UPI ref / transaction ID
  notes?: string; // Milestone / weekly installment note (e.g. "Week 1 shift invoice partial payment", "Advance")
  week_start_date?: string | null; // Optional: Link to specific billing week (e.g. '2026-02-02') for Labour-Based sites
  created_at: string;
}

export interface LabourSiteWeeklyStatement {
  weekStartDate: string; // Monday YYYY-MM-DD
  weekEndDate: string; // Sunday YYYY-MM-DD
  weekLabel: string; // e.g. "2 Feb – 8 Feb 2026"
  weekNumber: number; // 1, 2, 3... sequential
  totalShifts: number; // Sum of painter shifts in week
  clientRate: number; // site.client_rate_per_shift
  currentWeekInvoice: number; // totalShifts * clientRate
  openingBalance: number; // Unpaid balance carried forward from preceding weeks (Opening Arrears)
  totalDueThisWeek: number; // openingBalance + currentWeekInvoice (Gross billable obligation)
  totalPaidThisWeek: number; // Sum of client payments received during/allocated to this week cycle
  closingBalance: number; // totalDueThisWeek - totalPaidThisWeek (Positive = Unpaid Arrears carried forward; Negative = Excess Advance)
  status: 'Paid' | 'Partial' | 'Unpaid' | 'Overpaid';
  payments: ClientPayment[]; // Payments received in this week window
  labourWagesIncurred: number; // Total contractor worker wages incurred in week
  weeklyNetMargin: number; // currentWeekInvoice - labourWagesIncurred
}

export interface LabourSiteCumulativeBalance {
  site: Site;
  allTimeShifts: number;
  allTimeInvoiceTotal: number; // Total billed across all weeks
  allTimeReceived: number; // Total client payments received
  currentOutstandingBalance: number; // allTimeInvoiceTotal - allTimeReceived
  totalLabourCost: number; // Total wages paid to painters
  contractorNetCashInHand: number; // allTimeReceived - totalLabourCost (Real in-hand cash surplus/deficit)
  overallProfitMargin: number; // allTimeInvoiceTotal - totalLabourCost
  overallProfitMarginPercent: number;
  statements: LabourSiteWeeklyStatement[];
  totalWeeksCount: number;
  unpaidWeeksCount: number;
  isFullySettled: boolean;
}

export interface ContractSiteCashFlow {
  site: Site;
  totalBudget: number;
  totalReceived: number; // SUM(client_payments.amount)
  clientBalanceDue: number; // totalBudget - totalReceived
  collectionPercent: number; // (totalReceived / totalBudget) * 100
  totalLabourCost: number; // SUM(attendance.wage_for_day)
  netCashFlow: number; // totalReceived - totalLabourCost (Contractor In-Hand Surplus/Deficit)
  projectedProfit: number; // totalBudget - totalLabourCost
  projectedProfitMarginPercent: number;
  paymentsCount: number;
  isFullyCollected: boolean;
  isDeficit: boolean; // netCashFlow < 0
  totalSitePettyCash?: number;
  totalContractorMaterialCost?: number;
}

export interface SiteProfitability {
  site: Site;
  totalLabourCost: number;
  totalMaterialCost?: number;
  totalContractorMaterialCost?: number;
  totalSitePettyCash?: number;
  remainingBudget: number; // For Contract: budget - labour cost; For Labour-Based: totalBilling - totalCost (net profit)
  netProfitWithMaterials?: number; // totalBudget - (totalLabourCost + totalContractorMaterialCost)
  profitMarginPercent: number;
  trueProfitMarginPercent?: number;
  totalShiftsWorked: number;
  totalWorkerDays: number;
  workersCount: number;
  uniqueWorkers?: number;
  isOverBudget: boolean;
  statusHealth: 'good' | 'warning' | 'critical';
  // Labour-Based specific metrics
  totalClientBilling?: number;
  totalNetMargin?: number;
  // Contract-specific client inflow & cash flow metrics
  totalReceivedFromClient?: number;
  clientBalanceDue?: number;
  netCashFlow?: number;
  trueNetProfit?: number;
  netCashInHand?: number;
}

export interface LabourReconciliation {
  labour: Labour;
  totalShifts: number;
  totalDays: number;
  grossEarned: number;
  totalAdvancesTaken: number;
  unsettledAdvances: number;
  totalNetPaid: number;
  pendingPaymentAmount: number;
}

export interface PaymentModeBreakdown {
  mode: PaymentMode;
  advancesTotal: number;
  salaryTotal: number;
  grandTotal: number;
  count: number;
}

export interface DailyCrossSiteShift {
  date: string; // YYYY-MM-DD
  dayName: string; // 'Monday', 'Tuesday', ...
  shortDay: string; // 'Mon', 'Tue', ...
  formattedDate: string; // e.g. '24 Aug'
  attendanceId?: string;
  siteId?: string | null;
  siteName: string;
  siteType?: SiteType | 'Casual' | null;
  shiftCount: number; // 0, 0.5, 1, 1.5, 2
  wageForDay: number;
  notes?: string;
  isRestDay: boolean;
  isCasual: boolean;
  isOvertime: boolean;
}

export interface LabourWeeklyCrossSiteReport {
  labour: Labour;
  weekStartDate: string; // YYYY-MM-DD (Monday)
  weekEndDate: string; // YYYY-MM-DD (Sunday)
  dailyShifts: DailyCrossSiteShift[];
  uniqueSitesCount: number;
  uniqueSiteNames: string[];
  totalDaysWorked: number;
  totalShiftsWorked: number;
  grossSalary: number;
  unsettledAdvances: SalaryAdvance[];
  totalAdvancesToDeduct: number;
  previousPendingBalance?: number;
  totalPayableAmount?: number;
  netSalaryPayable: number;
  carryOverAdvance: number;
  isPaid: boolean;
  paymentRecord?: WeeklyPayment | null;
}

export type MeasurementMode = 'summary' | 'detailed';

export interface MeasurementItem {
  id: string;
  category_id: string;
  name: string; // e.g. "Living Room 4 Walls", "Ceiling", "Balcony Grill", "Teak Main Door"
  length_ft: number; // e.g. 15.5
  height_ft: number; // e.g. 10.0 (or width)
  quantity: number; // e.g. 1, 2, 4
  sides_multiplier: number; // e.g. 1 for single side, 2 for both sides (e.g. grill/door), 2.5 for window grills, 3 for 3 coats, etc.
  deduction_sqft: number; // e.g. 35 sqft for doors/windows
  net_sqft: number; // ((length_ft * height_ft * quantity * sides_multiplier) - deduction_sqft)
  notes?: string; // e.g. "Putty + 2 Coats Premium Emulsion"
}

export interface MeasurementCategory {
  id: string;
  name: string; // e.g. "Interior Painting", "Exterior Painting", "Compound Wall", "Doors & Windows", "Grills & Gates", "Wood Polish & Melamyne", "Waterproofing"
  icon_name?: string;
  rate_per_sqft: number; // e.g. 18.00
  rate_unit?: 'sqft' | 'rft' | 'nos' | 'lumpsum'; // default 'sqft'
  mode?: MeasurementMode; // 'summary' (work specification & direct area) vs 'detailed' (itemized dimensions)
  specification?: string; // e.g. "Interior: Scrapping + 2 coats Putty + 1 coat Primer"
  summary_area_sqft?: number; // Total Area (Sqft) in Summary Mode
  multiplier_factor?: number; // Optional Multiplier Factor (e.g. 1.0, 1.25, 1.5, 2.0, 2.5) in Summary Mode
  items: MeasurementItem[];
  total_sqft: number; // sum of items net_sqft in detailed mode OR (summary_area_sqft * multiplier_factor) in summary mode
  subtotal_amount: number; // total_sqft * rate_per_sqft
  notes?: string;
}
export type SiteExpenseCategory = 'Scaffolding_Rent' | 'Transport_Auto' | 'Machinery_Fuel' | 'Tea_Snacks' | 'Hardware_Sundries' | 'Waste_Removal' | 'Miscellaneous';

export interface SiteExpense {
  id: string;
  org_id: string;
  site_id: string;
  user_id: string;
  date: string;
  category: SiteExpenseCategory;
  item_description: string;
  amount: number;
  payment_mode: PaymentMode;
  receipt_photo_url?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}


export interface SiteMeasurementEstimate {
  id: string;
  site_id: string;
  user_id: string;
  org_id?: string;
  categories: MeasurementCategory[];
  total_area_sqft: number;
  gross_amount: number;
  discount_amount: number;
  tax_percent: number; // e.g. 0% or 18% GST
  tax_amount: number;
  final_estimate_total: number; // (gross_amount - discount_amount + tax_amount)
  notes?: string;
  last_updated: string;
  synced_to_budget_amount?: number;
  synced_at?: string | null;
}

// Material Tracking & Inventory Types
export type MaterialCategory =
  | 'Primer'
  | 'Putty'
  | 'Interior Emulsion'
  | 'Exterior Emulsion'
  | 'Emulsion'
  | 'Distemper'
  | 'Texture'
  | 'Polish'
  | 'Polish / Wood Finish'
  | 'Enamel'
  | 'Thinners'
  | 'Thinners & Solvents'
  | 'Waterproofing'
  | 'Sealers/Waterproofing'
  | 'Rollers'
  | 'Brushes'
  | 'Rollers & Brushes'
  | 'Sandpaper'
  | 'Sandpaper & Abrasives'
  | 'Masking/Drop Cloths'
  | 'Masking & Protection'
  | 'Hardware & Tools'
  | 'Stainer'
  | 'Other';

export type MaterialUnit = 'L' | 'Kg' | 'Pkt' | 'Nos' | 'Rolls' | 'Sheets' | 'Box' | 'Bag';

export type MaterialBrand =
  | 'Asian Paints'
  | 'Berger'
  | 'Berger Paints'
  | 'Dulux'
  | 'Dulux (AkzoNobel)'
  | 'Birla White'
  | 'JK Cement'
  | 'Nerolac'
  | 'Nerolac (Kansai)'
  | 'Birla Opus'
  | 'Nippon'
  | 'Indigo'
  | 'Indigo Paints'
  | 'Shalimar'
  | 'Pidilite'
  | 'Pidilite (Dr. Fixit)'
  | 'MRF'
  | 'MRF Vapocure'
  | 'Sirca'
  | 'Sirca / ICA'
  | '3M'
  | 'Champion'
  | 'Local/Unbranded'
  | 'Generic / Hardware Store'
  | 'Other';

export type ColorType = 'Standard White/Base' | 'White/Base' | 'Tinted/Color';

export type BillingResponsibility =
  | 'Contractor Expense'
  | 'Client-Reimbursed Material'
  | 'Client-Supplied Material';

export interface SiteMaterialItem {
  id: string;
  user_id?: string;
  org_id?: string;
  site_id: string;
  item_name: string;
  category: MaterialCategory;
  brand: string;
  quantity: number;
  unit: MaterialUnit;
  color_type: ColorType;
  shade_name?: string;
  color_code?: string;
  formula_base?: string;
  unit_price: number;
  total_cost: number;
  billing_status: BillingResponsibility;
  is_reimbursed?: boolean;
  reimbursement_date?: string | null;
  reimbursement_ref?: string;
  dispatch_date: string; // YYYY-MM-DD
  vendor_store_name?: string;
  supplier_store?: string;
  bill_number?: string;
  invoice_bill_number?: string;
  application_area?: string;
  applied_location?: string;
  notes?: string;
  created_at?: string;
}

export interface MaterialCategorySummary {
  category: MaterialCategory;
  totalCost: number;
  contractorCost: number;
  clientReimbursedCost: number;
  clientSuppliedCost: number;
  itemCount: number;
  quantityBreakdown?: string;
  count?: number;
  totalQuantity?: number;
  unit?: string;
  clientReimbursableCost?: number;
  clientSuppliedCount?: number;
}

export interface ShadeCatalogItem {
  shade_name: string;
  color_code?: string;
  formula_base?: string;
  brand: string;
  category: MaterialCategory;
  total_quantity: number;
  unit: MaterialUnit;
  total_cost: number;
  item_count: number;
  totalQuantity?: number;
  application_areas?: string[];
  itemIds?: string[];
}

export interface SiteMaterialSummary {
  site?: Site;
  siteId?: string;
  totalMaterialItemsCount: number;
  totalGrossMaterialCost: number;
  contractorMaterialCost: number;
  clientReimbursedCost: number;
  clientReimbursedPending: number;
  clientReimbursedSettled: number;
  clientSuppliedMaterialValue: number;
  categoryBreakdown: MaterialCategorySummary[];
  shadeCatalog: ShadeCatalogItem[];
  totalItems?: number;
  totalMaterialCost?: number;
  contractorExpenseTotal?: number;
  clientReimbursableTotal?: number;
  clientReimbursedTotal?: number;
  pendingClientReimbursement?: number;
  clientSuppliedCount?: number;
}

export interface SiteMaterialAlert {
  site: Site;
  siteId: string;
  siteName: string;
  clientName: string;
  siteStatus: SiteStatus;
  siteType: SiteType;
  totalContractBudget: number;
  /** What margins are measured against: contract value, or billed-to-date (shifts × rate) for labour-based sites. */
  revenueBasis: number;
  /** False when there is nothing to measure against yet (no contract value / nothing billed). */
  marginAssessable: boolean;
  totalShiftsWorked: number;

  // Material Budget & Actuals
  estimatedMaterialBudget: number;
  actualContractorMaterialCost: number;
  totalGrossMaterialCost: number;
  clientReimbursedCost: number;
  clientSuppliedValue: number;
  materialOverrunAmount: number; // actualContractorMaterialCost - estimatedMaterialBudget
  overrunPercentage: number; // ((actual - est) / est) * 100
  isOverBudget: boolean;
  isAlertTriggered: boolean; // Overrun > 10%
  alertSeverity: 'critical' | 'warning' | 'normal'; // critical: >10%, warning: 0-10%, normal: <=0

  // Profitability Impact
  totalLabourCost: number;
  totalPettyCashCost: number;
  totalCostToDate: number; // labour + contractor materials + petty cash
  remainingContractBudget: number;
  originalProjectedProfit: number;
  originalProjectedMarginPct: number;
  currentRealizedProfit: number;
  currentRealizedMarginPct: number;
  marginErosionPct: number; // originalProjectedMarginPct - currentRealizedMarginPct
  potentialProfitLoss: number;
  profitRiskLevel: 'Critical Risk' | 'Moderate Risk' | 'Healthy';

  // Material Category Drivers
  categoryBreakdown: {
    category: MaterialCategory;
    cost: number;
    percentageOfTotal: number;
    itemsCount: number;
  }[];
  topDriverCategory?: MaterialCategory;
  topDriverCost?: number;
  materialItemsCount: number;
  pendingClientReimbursements: number;

  // Diagnostic & Recommended Mitigations
  rootCauses: string[];
  recommendedActions: string[];
}

// ==============================================================================
// High-Value Equipment & Tool Inventory Transfer Log Types
// ==============================================================================

export type EquipmentCategory =
  | 'Airless Paint Sprayer'
  | 'Wall / Ceiling Sander'
  | 'High-Pressure Washer'
  | 'Ladder / Access Equipment'
  | 'Scaffolding Set'
  | 'Texture / Hopper Gun'
  | 'Industrial Vacuum'
  | 'Moisture Meter & Inspection'
  | 'Generator & Power Equipment'
  | 'Hand Power Tool'
  | 'Other Equipment';

export type EquipmentCondition =
  | 'Brand New'
  | 'Excellent'
  | 'Good'
  | 'Fair'
  | 'Needs Repair'
  | 'Damaged / Missing Parts';

export type EquipmentStatus =
  | 'Available'
  | 'Deployed'
  | 'In-Transit'
  | 'Under Maintenance'
  | 'Decommissioned';

export type EquipmentLocationType =
  | 'Warehouse'
  | 'Site'
  | 'Maintenance / Service Center'
  | 'In-Transit';

export type EquipmentTransferType =
  | 'Site to Site'
  | 'Warehouse to Site'
  | 'Site to Warehouse'
  | 'Site to Maintenance'
  | 'Maintenance to Warehouse/Site';

export type EquipmentTransferStatus =
  | 'In-Transit'
  | 'Completed'
  | 'Pending Verification';

export type EquipmentCheckType =
  | 'Shift Check-Out (Work Start)'
  | 'Shift Check-In (End of Day)'
  | 'Daily Condition Audit'
  | 'Maintenance & Cleaning';

export interface EquipmentItem {
  id: string; // TEXT primary key (e.g. 'eq-sprayer-01')
  org_id?: string;
  user_id: string;
  name: string; // e.g. "Graco Ultra Max II 495 PC Pro Sprayer"
  category: EquipmentCategory;
  brand: string; // e.g. "Graco", "Mirka", "Wagner", "Werner", "Kärcher", "Bosch"
  model_number?: string;
  serial_number: string; // e.g. "GRC-495-88320"
  purchase_date?: string; // YYYY-MM-DD
  purchase_cost: number; // e.g. 85000 (INR)
  current_location_type: EquipmentLocationType;
  current_site_id?: string | null; // References Site.id
  current_site_name?: string;
  assigned_to_labour_id?: string | null; // References Labour.id (lead painter/supervisor in custody)
  assigned_to_labour_name?: string;
  condition_status: EquipmentCondition;
  status: EquipmentStatus;
  photo_url?: string;
  last_inspected_date?: string; // YYYY-MM-DD
  last_transfer_date?: string;
  service_due_date?: string;
  specifications?: string; // e.g. "Max Tip: 0.025 in, Max GPM: 0.54, 3300 PSI"
  notes?: string;
  equipment_code?: string;
  created_at: string;
  updated_at?: string;
}

export interface EquipmentTransferLog {
  id: string; // TEXT primary key (e.g. 'trf-101')
  org_id?: string;
  user_id: string;
  equipment_id: string; // References EquipmentItem.id
  equipment_name?: string;
  transfer_date: string; // YYYY-MM-DD
  transfer_time?: string; // e.g. "08:30 AM"
  transfer_type: EquipmentTransferType;
  
  // Origin
  from_location_type: EquipmentLocationType;
  from_site_id?: string | null;
  from_site_name?: string;
  dispatched_by_labour_id?: string | null;
  dispatched_by_name?: string;
  condition_on_dispatch: EquipmentCondition;
  dispatch_notes?: string;
  dispatch_photo_url?: string;

  // Destination
  to_location_type: EquipmentLocationType;
  to_site_id?: string | null;
  to_site_name?: string;
  assigned_recipient_labour_id?: string | null;
  assigned_recipient_name?: string;
  
  // Transport
  transported_by_labour_id?: string | null;
  transported_by_name?: string;
  vehicle_or_mode?: string; // e.g. "Pickup Van TN-09-CB-1234", "Auto Rickshaw", "Supervisor Two-Wheeler"

  // Receiving & Verification
  status: EquipmentTransferStatus;
  received_at?: string; // ISO string
  received_by_labour_id?: string | null;
  received_by_name?: string;
  condition_on_receipt?: EquipmentCondition;
  receipt_notes?: string;
  receipt_photo_url?: string;

  created_at: string;
}

export interface EquipmentCheckEvent {
  id: string; // TEXT primary key (e.g. 'chk-201')
  org_id?: string;
  user_id: string;
  equipment_id: string;
  equipment_name?: string;
  site_id?: string | null;
  site_name?: string;
  labour_id?: string | null; // Operator painter or inspecting supervisor
  labour_name?: string;
  date: string; // YYYY-MM-DD
  time?: string; // e.g. "09:15 AM"
  event_type: EquipmentCheckType;
  condition: EquipmentCondition;
  is_cleaned_and_secured: boolean;
  issues_reported?: string;
  photo_url?: string;
  operating_hours?: number;
  notes?: string;
  created_at: string;
}

export interface EquipmentSummary {
  totalAssetsCount: number;
  totalFleetValue: number;
  deployedCount: number;
  availableWarehouseCount: number;
  inTransitCount: number;
  underMaintenanceCount: number;
  needsRepairCount: number;
  categoryBreakdown: {
    category: EquipmentCategory;
    count: number;
    totalValue: number;
  }[];
}

// ==============================================================================
// Labour Profit Planner & Dynamic Crew Sizing Engine Types
// ==============================================================================

export type ProfitFeasibilityRating = 'Optimal' | 'Tight Margin' | 'High Risk';

export interface SiteProfitPlan {
  id: string; // TEXT primary key
  org_id?: string;
  site_id: string; // References sites.id
  user_id: string;
  total_budget: number;
  target_profit_pct: number; // e.g. 25.00
  target_profit_amount: number;
  allocated_material_budget: number;
  contingency_buffer_pct: number; // default 5.00
  contingency_buffer_amount: number;
  max_allowable_labour_budget: number;

  // Crew Composition
  master_painter_count: number;
  master_painter_wage: number;
  painter_count: number;
  painter_wage: number;
  helper_count: number;
  helper_wage: number;
  blended_daily_wage: number;

  // Simulation Outputs
  total_allowable_shifts: number;
  target_work_days: number;
  recommended_daily_crew_size: number;
  productivity_sqft_per_shift: number; // default 300.00
  feasibility_score: ProfitFeasibilityRating;

  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CrewTierConfig {
  count: number;
  dailyWage: number;
}

export interface MultiTierCrewComposition {
  masterPainter: CrewTierConfig;
  painter: CrewTierConfig;
  helper: CrewTierConfig;
}

export interface LabourPoolResult {
  totalBudget: number;
  targetProfitPct: number;
  targetProfitAmount: number;
  allocatedMaterialBudget: number;
  contingencyBufferPct: number;
  contingencyBufferAmount: number;
  maxAllowableLabourBudget: number;
  blendedDailyWage: number;
  totalAllowableShifts: number;
}

export interface FeasibilityEvaluation {
  totalAreaSqft: number;
  productivityBaseline: number;
  estimatedShiftsRequiredByArea: number;
  totalAllowableShifts: number;
  feasibilityScore: ProfitFeasibilityRating;
  ratio: number;
  bufferShifts: number;
  statusMessage: string;
  recommendations: string[];
}

export interface TimelineSimulationResult {
  mode: 'by_deadline' | 'by_crew';
  allowableShifts: number;
  targetDeadlineDays: number;
  requiredDailyCrew: number;
  fixedCrewSize: number;
  expectedWorkingDays: number;
  recommendedDeploymentSummary: string;
}

export interface ActiveBurnDownResult {
  siteId: string;
  totalBudget: number;
  targetProfitAmount: number;
  targetProfitPct: number;
  allocatedMaterialBudget: number;
  contingencyBufferAmount: number;
  maxAllowableLabourBudget: number;
  blendedDailyWage: number;
  totalAllowableShifts: number;

  // Mid-Project Consumed Aggregations
  shiftsSpent: number;
  labourSpent: number;
  materialsSpent: number;
  pettyCashSpent: number;
  totalActualSpend: number;

  // Mid-Project Balance & Safe Thresholds
  remainingLabourBudget: number;
  remainingSafeShifts: number;
  shiftsRemainingEstimated: number;
  projectedLabourAtCompletion: number;
  projectedTotalSpendAtCompletion: number;
  projectedCompletionMarginAmount: number;
  projectedCompletionMarginPct: number;

  // Breakdown Percentages of Total Budget
  labourSpentPctOfBudget: number;
  materialsSpentPctOfBudget: number;
  pettyCashSpentPctOfBudget: number;
  remainingSafeBudgetPctOfBudget: number;
  protectedProfitPctOfBudget: number;

  // Health Status
  isOverBudget: boolean;
  isProfitCompromised: boolean;
  runwayMessage: string;
}

// ---------------------------------------------------------------------------
// Process-Stage Work Breakdown & Shift Allocation Types
// ---------------------------------------------------------------------------

export type SiteConditionType =
  | 'New Construction'
  | 'Old Repaint'
  | 'Damage / Crack Rework';

export type StageStatus = 'Pending' | 'In Progress' | 'Completed';

export interface SiteStage {
  id: string;
  site_id: string;
  org_id?: string;
  user_id?: string;
  order_index: number;
  name: string; // e.g., "Surface Cleaning & Washing", "1st Coat Putty"
  description?: string;
  site_condition: SiteConditionType;
  standard_weight_pct: number; // e.g. 20 (base distribution)
  adjusted_weight_pct: number; // e.g. 22.5 (after condition reweighting)
  target_shifts: number; // allowable man-shifts allocated to this milestone
  target_labor_budget: number; // target labor spend in INR
  status: StageStatus;
  completion_date?: string | null;
  notes?: string;
  created_at: string;
  updated_at?: string;
}

export interface StageBurnDownMetric {
  stage: SiteStage;
  shifts_consumed: number;
  labor_spent: number;
  variance_shifts: number; // target_shifts - shifts_consumed (negative means overburn)
  variance_amount: number; // target_labor_budget - labor_spent (negative means budget exceeded)
  burn_rate_pct: number; // (shifts_consumed / target_shifts) * 100
  is_overburn: boolean;
  overburn_shifts: number;
  assigned_workers_count: number;
  last_worked_date?: string | null;
}

export interface StageAllocationSummary {
  siteId: string;
  siteCondition: SiteConditionType;
  totalStages: number;
  completedStages: number;
  inProgressStages: number;
  pendingStages: number;
  totalAllocatedShifts: number;
  totalConsumedShifts: number;
  totalTargetLaborBudget: number;
  totalActualLaborSpent: number;
  overallProgressPct: number;
  hasOverburn: boolean;
  overburnStagesCount: number;
  currentActiveStage: SiteStage | null;
  stageMetrics: StageBurnDownMetric[];
}

export interface CompositeWorkPreset {
  id: string;
  name: string;
  category: 'Interior' | 'Exterior' | 'Repaint' | 'Waterproofing' | 'Wood & Metal';
  specification: string;
  defaultCondition: SiteConditionType;
  suggestedRatePerSqft: number;
  suggestedStages: Array<{
    name: string;
    description: string;
    baseWeightPct: number;
  }>;
}

// ---------------------------------------------------------------------------
// Unified Stage-Wise Labour Shift & Profit Allocator Engine Types
// ---------------------------------------------------------------------------

export type TradeCategoryType =
  | 'Interior'
  | 'Exterior'
  | 'Grill_Metal'
  | 'Wood_Polish'
  | 'Wood_Enamel'
  | 'Texture'
  | 'Waterproofing'
  | 'Compound_Wall'
  | 'Ceiling'
  | 'General';

export type TradeSiteCondition =
  | 'New_Site'
  | 'Repaint_Rework'
  | 'Deep_Damage_Seepage';

export type TradeStageStatus = 'Pending' | 'In_Progress' | 'Completed';

export interface SiteTradeStagePlan {
  id: string; // TEXT primary key
  org_id: string;
  site_id: string;
  estimation_section_id?: string | null;
  trade_category: TradeCategoryType | string;
  site_condition: TradeSiteCondition | string;
  stage_name: string;
  stage_order: number;
  total_area_sqft: number;
  stage_weight_pct: number;
  planned_sqft_per_shift: number;
  allocated_stage_budget: number;
  target_shift_ceiling: number;
  consumed_shifts: number;
  consumed_wage: number;
  progress_pct: number;
  status: TradeStageStatus | string;
  created_at?: string;
  updated_at?: string;
}

export interface TradeStageRiskEvaluation {
  stageId: string;
  stageName: string;
  targetShifts: number;
  consumedShifts: number;
  progressPct: number;
  varianceShifts: number; // targetShifts - consumedShifts
  isOverburn: boolean;
  overburnShifts: number;
  isProfitBleed: boolean;
  profitBleedAmount: number; // (consumedShifts - targetShifts) * blendedWage
  riskRating: 'Optimal' | 'Tight' | 'Profit Bleed Alert';
  statusMessage: string;
}

export interface TradeStagePresetDefinition {
  name: string;
  description: string;
  baseWeightPct: number;
  plannedSqftPerShift: number;
  repaintingMultiplier: number;
  deepDamageMultiplier: number;
}

export interface TradeShiftPlannerSummary {
  siteId: string;
  tradeCategory: string;
  siteCondition: string;
  siteBudget: number;
  targetProfitPct: number;
  targetProfitAmount: number;
  materialBudget: number;
  contingencyPct: number;
  contingencyAmount: number;
  maxAllowableLabourPool: number;
  blendedDailyWage: number;
  totalAllowableShifts: number;
  tradeBudget: number;
  tradeAllowableShifts: number;
  totalAreaSqft: number;
  stages: SiteTradeStagePlan[];
  totalConsumedShifts: number;
  totalConsumedWage: number;
  overallProgressPct: number;
  totalProfitBleedAmount: number;
  hasProfitBleed: boolean;
  evaluations: TradeStageRiskEvaluation[];
}

// ----------------------------------------------------
// Engineers & Builders Entity Directory (Parent Clients)
// ----------------------------------------------------

export type EngineerEntityType =
  | 'Civil Engineer'
  | 'Builder / Developer'
  | 'General Contractor'
  | 'Architect / Interior Designer'
  | 'Architect'
  | 'Interior Designer'
  | 'Project Management Consultant'
  | 'Promoter'
  | 'Individual Owner'
  | 'Individual Client'
  | 'Government / Institutional'
  | 'Other';

export interface EngineerBuilder {
  id: string;
  user_id: string;
  org_id?: string;
  name: string; // e.g. "Er. R. Arunachalam"
  company_name?: string; // e.g. "Arun Civil Constructions & Developers"
  entity_type: EngineerEntityType;
  phone_number: string;
  email?: string;
  address?: string;
  gst_number?: string;
  pan_number?: string;
  notes?: string;
  is_active: boolean;
  avatar_url?: string;
  created_at: string;
  updated_at?: string;
}

export interface EngineerPortfolioSiteStats {
  site_id: string;
  site_name: string;
  site_type: SiteType;
  status: SiteStatus;
  start_date: string;
  end_date?: string;
  total_budget: number;
  client_rate_per_shift?: number | null;
  total_shifts_worked: number;
  total_labour_cost: number;
  total_contract_or_billing: number;
  total_received: number;
  receivables_due: number;
  collection_percentage: number;
  
  // Optional camelCase aliases for interoperability
  site?: Site;
  siteType?: SiteType;
  totalContractOrBilling?: number;
  totalReceived?: number;
  receivablesBalanceDue?: number;
  totalShiftsWorked?: number;
  totalLabourCost?: number;
}

export interface EngineerPortfolioSummary {
  engineer: EngineerBuilder;
  sites: EngineerPortfolioSiteStats[];
  total_sites_count: number;
  active_sites_count: number;
  completed_sites_count: number;
  total_portfolio_contract_value: number;
  total_portfolio_received: number;
  total_portfolio_receivables_due: number;
  total_portfolio_shifts: number;
  total_portfolio_labour_cost: number;
  portfolio_profit_estimate: number;
  portfolio_collection_percentage: number;

  // Optional camelCase aliases
  siteStats?: EngineerPortfolioSiteStats[];
  totalSitesCount?: number;
  ongoingSitesCount?: number;
  completedSitesCount?: number;
  onHoldSitesCount?: number;
  totalContractValue?: number;
  totalReceived?: number;
  totalReceivablesDue?: number;
  totalShiftsLogged?: number;
  totalLabourCost?: number;
  collectionRatePercent?: number;
}

export type PaintBrandType =
  | 'Asian Paints'
  | 'Berger'
  | 'Dulux'
  | 'Nerolac'
  | 'Nippon'
  | 'Indigo'
  | 'JSW Paints'
  | 'Birla Opus'
  | 'MRF'
  | 'Other';

export type ColorFinishType =
  | 'Matt'
  | 'Eggshell'
  | 'Satin / Silk'
  | 'Semi-Gloss'
  | 'High Gloss'
  | 'PU Gloss'
  | 'Texture / Metallic'
  | 'Metallic'
  | 'Textured'
  | 'Sheen';

export type ColorFamilyType =
  | 'Whites & Off-Whites'
  | 'Warm Neutrals & Beiges'
  | 'Cool Greys & Charcoals'
  | 'Grays & Charcoals'
  | 'Cool Blues & Teals'
  | 'Warm Yellows & Ochres'
  | 'Yellows & Ochres'
  | 'Oranges & Peaches'
  | 'Earthy Browns & Terracotta'
  | 'Greens & Olives'
  | 'Reds, Pinks & Corals'
  | 'Reds, Pinks & Terracotta'
  | 'Purples & Violets'
  | 'Accent / Dark Bold'
  | 'Deep Accents';

export interface ColorantShot {
  colorant_code: string;
  colorant_name: string;
  shots: string;
  shots_numeric?: number;
  ml_equivalent?: number;
}

export interface ColorShadeFormula {
  id: string;
  site_id: string;
  site_name: string;
  room_location: string;
  brand: PaintBrandType | string;
  shade_code: string;
  shade_name: string;
  hex_code: string;
  color_family: ColorFamilyType | string;
  finish: ColorFinishType | string;
  base_product_name: string;
  base_product_code?: string;
  pack_size: string;
  colorant_recipe: ColorantShot[];
  dilution_ratio: string;
  primer_recommendation?: string;
  recommended_coats?: number;
  batch_date: string;
  tinting_store_name?: string;
  machine_dispenser_ref?: string;
  bill_ref?: string;
  touchup_notes?: string;
  sample_patch_approved: boolean;
  sample_approved_by?: string;
  is_starred?: boolean;
  created_at: string;
  updated_at?: string;
}

export type SitePhotoStageCategory = 'Before' | 'During' | 'After';

export interface SitePhoto {
  id: string;
  site_id: string;
  user_id: string;
  org_id?: string;
  photo_url: string; // Base64 data URL or remote image URL
  stage_category: SitePhotoStageCategory; // 'Before' | 'During' | 'After'
  location_tag?: string; // e.g. 'Living Room', 'Master Bedroom', 'Exterior Elevation', 'Kitchen Wall'
  caption?: string;
  notes?: string;
  stage_id?: string | null; // Optional linked SiteStage milestone
  stage_name?: string; // Denormalized stage milestone name
  taken_at: string; // YYYY-MM-DD or ISO timestamp
  captured_by_name?: string; // Name of contractor / supervisor
  is_starred?: boolean;
  tags?: string[];
  created_at: string;
}





