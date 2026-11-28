import { SiteStatus, SiteType } from './index';

/**
 * Engineer & Builder Profile and Multi-Site Portfolio Hub Types
 * Schema: engineers_builders, sites, client_payments
 * All IDs follow PaintPro TEXT convention.
 */

export type EngineerEntityType =
  | 'Civil Engineer'
  | 'Builder / Developer'
  | 'Architect'
  | 'Architect / Interior Designer'
  | 'General Contractor'
  | 'Interior Designer'
  | 'Project Management Consultant'
  | 'Promoter'
  | 'Individual Owner'
  | 'Individual Client'
  | 'Government / Institutional'
  | 'Other';

export interface EngineerBuilder {
  id: string; // TEXT primary key (e.g. 'eng-01' or UUID)
  user_id?: string;
  org_id?: string;
  name: string; // e.g. "Er. Arun"
  company_name?: string; // e.g. "Arun Constructions"
  entity_type?: EngineerEntityType;
  phone_number?: string;
  email?: string;
  office_address?: string;
  address?: string; // alias for office_address
  gst_number?: string;
  pan_number?: string;
  notes?: string;
  is_active?: boolean;
  avatar_url?: string;
  created_at?: string;
  updated_at?: string;
}

export interface EngineerSitePortfolioItem {
  id: string; // TEXT primary key of site
  site_id?: string; // alias
  name: string; // site name (e.g. "Vela Avenue Site 1")
  site_name?: string; // alias
  location: string; // site address / location
  address?: string; // alias
  status: SiteStatus | string; // 'Ongoing' | 'Completed' | 'On Hold' | 'ONGOING'
  start_date: string; // YYYY-MM-DD
  end_date?: string | null;
  site_type?: SiteType;
  client_name?: string;
  contract_budget: number; // numeric contract value
  total_paid: number; // sum of client_payments received
  balance_due: number; // contract_budget - total_paid
  
  // Shift metrics
  shifts_worked: number; // sum of attendance shift_count
  allowable_shifts_headroom: number; // target headroom / max allowable shifts
  shifts_remaining?: number;
  labour_cost_incurred: number; // sum of wage_for_day
  collection_rate_pct: number; // (total_paid / contract_budget) * 100
  runway_status: 'healthy' | 'warning' | 'critical';
  client_rate_per_shift?: number | null;
}

export interface EngineerCumulativeKPIs {
  total_sites_count: number;
  active_sites_count: number;
  completed_sites_count: number;
  on_hold_sites_count: number;
  cumulative_contract_value: number; // \sum(contract_budget)
  cumulative_received_inflow: number; // \sum(client_payments.amount)
  pending_receivable_balance: number; // cumulative_contract_value - cumulative_received_inflow
  total_shifts_worked: number;
  collection_percentage: number; // (cumulative_received_inflow / cumulative_contract_value) * 100
}

export interface EngineerProfileDetails {
  engineer: EngineerBuilder;
  kpis: EngineerCumulativeKPIs;
  sites: EngineerSitePortfolioItem[];
}
