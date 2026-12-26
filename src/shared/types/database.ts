export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      attendance_checkins: {
        Row: {
          accuracy_m: number | null
          created_at: string
          date: string
          distance_m: number | null
          gps_note: string | null
          id: string
          latitude: number | null
          longitude: number | null
          marked_at: string
          marked_by: string
          marked_by_name: string | null
          org_id: string
          painters: number
          radius_m: number | null
          site_id: string
          status: string
          updated_at: string
        }
        Insert: {
          accuracy_m?: number | null
          created_at?: string
          date: string
          distance_m?: number | null
          gps_note?: string | null
          id: string
          latitude?: number | null
          longitude?: number | null
          marked_at?: string
          marked_by: string
          marked_by_name?: string | null
          org_id: string
          painters?: number
          radius_m?: number | null
          site_id: string
          status: string
          updated_at?: string
        }
        Update: {
          accuracy_m?: number | null
          created_at?: string
          date?: string
          distance_m?: number | null
          gps_note?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          marked_at?: string
          marked_by?: string
          marked_by_name?: string | null
          org_id?: string
          painters?: number
          radius_m?: number | null
          site_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      daily_reports: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          date: string
          id: string
          issues: string | null
          org_id: string
          photo_paths: string[]
          project_id: string | null
          site_id: string
          updated_at: string
          weather: string | null
          work_done: string | null
          workers_present: number | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          date: string
          id: string
          issues?: string | null
          org_id: string
          photo_paths?: string[]
          project_id?: string | null
          site_id: string
          updated_at?: string
          weather?: string | null
          work_done?: string | null
          workers_present?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          date?: string
          id?: string
          issues?: string | null
          org_id?: string
          photo_paths?: string[]
          project_id?: string | null
          site_id?: string
          updated_at?: string
          weather?: string | null
          work_done?: string | null
          workers_present?: number | null
        }
        Relationships: []
      }
      advances: {
        Row: {
          amount: number
          created_at: string
          date: string
          deduct_week: string | null
          id: string
          is_settled: boolean
          labour_id: string
          org_id: string | null
          payment_mode: string
          reason: string | null
          settled_in_payment_id: string | null
          split_from: string | null
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          date?: string
          deduct_week?: string | null
          id: string
          is_settled?: boolean
          labour_id: string
          org_id?: string | null
          payment_mode?: string
          reason?: string | null
          settled_in_payment_id?: string | null
          split_from?: string | null
          user_id?: string
        }
        Update: {
          amount?: number
          created_at?: string
          date?: string
          deduct_week?: string | null
          id?: string
          is_settled?: boolean
          labour_id?: string
          org_id?: string | null
          payment_mode?: string
          reason?: string | null
          settled_in_payment_id?: string | null
          split_from?: string | null
          user_id?: string
        }
        Relationships: []
      }
      attendance: {
        Row: {
          created_at: string
          date: string
          id: string
          is_casual_work: boolean
          labour_id: string
          notes: string | null
          org_id: string | null
          shift_count: number
          site_id: string | null
          stage_id: string | null
          user_id: string
          wage_for_day: number
          work_stage_id: string | null
          work_stage_name: string | null
        }
        Insert: {
          created_at?: string
          date?: string
          id: string
          is_casual_work?: boolean
          labour_id: string
          notes?: string | null
          org_id?: string | null
          shift_count: number
          site_id?: string | null
          stage_id?: string | null
          user_id: string
          wage_for_day: number
          work_stage_id?: string | null
          work_stage_name?: string | null
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          is_casual_work?: boolean
          labour_id?: string
          notes?: string | null
          org_id?: string | null
          shift_count?: number
          site_id?: string | null
          stage_id?: string | null
          user_id?: string
          wage_for_day?: number
          work_stage_id?: string | null
          work_stage_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_labour_id_fkey"
            columns: ["labour_id"]
            isOneToOne: false
            referencedRelation: "labours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      client_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          notes: string | null
          org_id: string | null
          payment_date: string
          payment_mode: string
          site_id: string
          transaction_ref: string | null
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id: string
          notes?: string | null
          org_id?: string | null
          payment_date?: string
          payment_mode?: string
          site_id: string
          transaction_ref?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          notes?: string | null
          org_id?: string | null
          payment_date?: string
          payment_mode?: string
          site_id?: string
          transaction_ref?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_payments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_payments_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      crew_assignments: {
        Row: {
          created_at: string
          date: string
          id: string
          labour_id: string
          notes: string | null
          org_id: string | null
          shift_count: number
          site_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          date: string
          id: string
          labour_id: string
          notes?: string | null
          org_id?: string | null
          shift_count?: number
          site_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          labour_id?: string
          notes?: string | null
          org_id?: string | null
          shift_count?: number
          site_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      engineers_builders: {
        Row: {
          address: string | null
          commission_rate_percent: number
          company_name: string | null
          created_at: string
          email: string | null
          entity_type: string
          id: string
          name: string
          notes: string | null
          org_id: string | null
          phone_number: string
          total_projects_referred: number
          updated_at: string
          user_id: string
        }
        Insert: {
          address?: string | null
          commission_rate_percent?: number
          company_name?: string | null
          created_at?: string
          email?: string | null
          entity_type?: string
          id: string
          name: string
          notes?: string | null
          org_id?: string | null
          phone_number: string
          total_projects_referred?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          address?: string | null
          commission_rate_percent?: number
          company_name?: string | null
          created_at?: string
          email?: string | null
          entity_type?: string
          id?: string
          name?: string
          notes?: string | null
          org_id?: string | null
          phone_number?: string
          total_projects_referred?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "engineers_builders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_check_events: {
        Row: {
          condition: string
          created_at: string
          date: string
          equipment_id: string
          equipment_name: string | null
          event_type: string
          id: string
          is_cleaned_and_secured: boolean
          issues_reported: string | null
          labour_id: string | null
          labour_name: string | null
          notes: string | null
          operating_hours: number | null
          org_id: string | null
          photo_url: string | null
          site_id: string | null
          site_name: string | null
          time: string | null
          user_id: string
        }
        Insert: {
          condition?: string
          created_at?: string
          date?: string
          equipment_id: string
          equipment_name?: string | null
          event_type?: string
          id: string
          is_cleaned_and_secured?: boolean
          issues_reported?: string | null
          labour_id?: string | null
          labour_name?: string | null
          notes?: string | null
          operating_hours?: number | null
          org_id?: string | null
          photo_url?: string | null
          site_id?: string | null
          site_name?: string | null
          time?: string | null
          user_id: string
        }
        Update: {
          condition?: string
          created_at?: string
          date?: string
          equipment_id?: string
          equipment_name?: string | null
          event_type?: string
          id?: string
          is_cleaned_and_secured?: boolean
          issues_reported?: string | null
          labour_id?: string | null
          labour_name?: string | null
          notes?: string | null
          operating_hours?: number | null
          org_id?: string | null
          photo_url?: string | null
          site_id?: string | null
          site_name?: string | null
          time?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_check_events_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_check_events_labour_id_fkey"
            columns: ["labour_id"]
            isOneToOne: false
            referencedRelation: "labours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_check_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_check_events_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_items: {
        Row: {
          assigned_to_labour_id: string | null
          assigned_to_labour_name: string | null
          brand: string
          category: string
          condition_status: string
          created_at: string
          current_location_type: string
          current_site_id: string | null
          current_site_name: string | null
          equipment_code: string
          id: string
          last_inspected_date: string | null
          last_transfer_date: string | null
          model_number: string | null
          name: string
          notes: string | null
          org_id: string | null
          photo_url: string | null
          purchase_cost: number
          purchase_date: string | null
          serial_number: string
          service_due_date: string | null
          specifications: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          assigned_to_labour_id?: string | null
          assigned_to_labour_name?: string | null
          brand: string
          category: string
          condition_status?: string
          created_at?: string
          current_location_type?: string
          current_site_id?: string | null
          current_site_name?: string | null
          equipment_code: string
          id: string
          last_inspected_date?: string | null
          last_transfer_date?: string | null
          model_number?: string | null
          name: string
          notes?: string | null
          org_id?: string | null
          photo_url?: string | null
          purchase_cost?: number
          purchase_date?: string | null
          serial_number: string
          service_due_date?: string | null
          specifications?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_to_labour_id?: string | null
          assigned_to_labour_name?: string | null
          brand?: string
          category?: string
          condition_status?: string
          created_at?: string
          current_location_type?: string
          current_site_id?: string | null
          current_site_name?: string | null
          equipment_code?: string
          id?: string
          last_inspected_date?: string | null
          last_transfer_date?: string | null
          model_number?: string | null
          name?: string
          notes?: string | null
          org_id?: string | null
          photo_url?: string | null
          purchase_cost?: number
          purchase_date?: string | null
          serial_number?: string
          service_due_date?: string | null
          specifications?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_items_assigned_to_labour_id_fkey"
            columns: ["assigned_to_labour_id"]
            isOneToOne: false
            referencedRelation: "labours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_items_current_site_id_fkey"
            columns: ["current_site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_transfers: {
        Row: {
          assigned_recipient_labour_id: string | null
          assigned_recipient_name: string | null
          condition_on_dispatch: string
          condition_on_receipt: string | null
          created_at: string
          dispatch_notes: string | null
          dispatch_photo_url: string | null
          dispatched_by_labour_id: string | null
          dispatched_by_name: string | null
          equipment_id: string
          equipment_name: string | null
          from_location_type: string
          from_site_id: string | null
          from_site_name: string | null
          id: string
          org_id: string | null
          receipt_notes: string | null
          receipt_photo_url: string | null
          received_at: string | null
          received_by_labour_id: string | null
          received_by_name: string | null
          status: string
          to_location_type: string
          to_site_id: string | null
          to_site_name: string | null
          transfer_date: string
          transfer_time: string | null
          transfer_type: string
          transported_by_labour_id: string | null
          transported_by_name: string | null
          user_id: string
          vehicle_or_mode: string | null
        }
        Insert: {
          assigned_recipient_labour_id?: string | null
          assigned_recipient_name?: string | null
          condition_on_dispatch?: string
          condition_on_receipt?: string | null
          created_at?: string
          dispatch_notes?: string | null
          dispatch_photo_url?: string | null
          dispatched_by_labour_id?: string | null
          dispatched_by_name?: string | null
          equipment_id: string
          equipment_name?: string | null
          from_location_type?: string
          from_site_id?: string | null
          from_site_name?: string | null
          id: string
          org_id?: string | null
          receipt_notes?: string | null
          receipt_photo_url?: string | null
          received_at?: string | null
          received_by_labour_id?: string | null
          received_by_name?: string | null
          status?: string
          to_location_type?: string
          to_site_id?: string | null
          to_site_name?: string | null
          transfer_date?: string
          transfer_time?: string | null
          transfer_type?: string
          transported_by_labour_id?: string | null
          transported_by_name?: string | null
          user_id: string
          vehicle_or_mode?: string | null
        }
        Update: {
          assigned_recipient_labour_id?: string | null
          assigned_recipient_name?: string | null
          condition_on_dispatch?: string
          condition_on_receipt?: string | null
          created_at?: string
          dispatch_notes?: string | null
          dispatch_photo_url?: string | null
          dispatched_by_labour_id?: string | null
          dispatched_by_name?: string | null
          equipment_id?: string
          equipment_name?: string | null
          from_location_type?: string
          from_site_id?: string | null
          from_site_name?: string | null
          id?: string
          org_id?: string | null
          receipt_notes?: string | null
          receipt_photo_url?: string | null
          received_at?: string | null
          received_by_labour_id?: string | null
          received_by_name?: string | null
          status?: string
          to_location_type?: string
          to_site_id?: string | null
          to_site_name?: string | null
          transfer_date?: string
          transfer_time?: string | null
          transfer_type?: string
          transported_by_labour_id?: string | null
          transported_by_name?: string | null
          user_id?: string
          vehicle_or_mode?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "equipment_transfers_assigned_recipient_labour_id_fkey"
            columns: ["assigned_recipient_labour_id"]
            isOneToOne: false
            referencedRelation: "labours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_transfers_dispatched_by_labour_id_fkey"
            columns: ["dispatched_by_labour_id"]
            isOneToOne: false
            referencedRelation: "labours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_transfers_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_transfers_from_site_id_fkey"
            columns: ["from_site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_transfers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_transfers_received_by_labour_id_fkey"
            columns: ["received_by_labour_id"]
            isOneToOne: false
            referencedRelation: "labours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_transfers_to_site_id_fkey"
            columns: ["to_site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_transfers_transported_by_labour_id_fkey"
            columns: ["transported_by_labour_id"]
            isOneToOne: false
            referencedRelation: "labours"
            referencedColumns: ["id"]
          },
        ]
      }
      labour_bank_accounts: {
        Row: {
          account_holder: string | null
          account_number: string | null
          bank_name: string | null
          branch: string | null
          ifsc: string | null
          labour_id: string
          org_id: string | null
          updated_at: string
          upi_id: string | null
          user_id: string
        }
        Insert: {
          account_holder?: string | null
          account_number?: string | null
          bank_name?: string | null
          branch?: string | null
          ifsc?: string | null
          labour_id: string
          org_id?: string | null
          updated_at?: string
          upi_id?: string | null
          user_id: string
        }
        Update: {
          account_holder?: string | null
          account_number?: string | null
          bank_name?: string | null
          branch?: string | null
          ifsc?: string | null
          labour_id?: string
          org_id?: string | null
          updated_at?: string
          upi_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      labours: {
        Row: {
          created_at: string
          daily_wage: number
          deleted_at: string | null
          id: string
          is_active: boolean
          is_deleted: boolean
          joined_date: string
          name: string
          notes: string | null
          org_id: string | null
          phone_number: string
          role: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          daily_wage?: number
          deleted_at?: string | null
          id: string
          is_active?: boolean
          is_deleted?: boolean
          joined_date?: string
          name: string
          notes?: string | null
          org_id?: string | null
          phone_number: string
          role?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          daily_wage?: number
          deleted_at?: string | null
          id?: string
          is_active?: boolean
          is_deleted?: boolean
          joined_date?: string
          name?: string
          notes?: string | null
          org_id?: string | null
          phone_number?: string
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "labours_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      legacy_site_profit_plans_archive: {
        Row: {
          allocated_material_budget: number
          blended_daily_wage: number
          contingency_buffer_amount: number
          contingency_buffer_pct: number
          created_at: string
          feasibility_score: string
          helper_count: number
          helper_wage: number
          id: string
          master_painter_count: number
          master_painter_wage: number
          max_allowable_labour_budget: number
          notes: string | null
          org_id: string
          painter_count: number
          painter_wage: number
          productivity_sqft_per_shift: number
          recommended_daily_crew_size: number
          site_id: string
          target_profit_amount: number
          target_profit_pct: number
          target_work_days: number
          total_allowable_shifts: number
          total_budget: number
          updated_at: string
          user_id: string
        }
        Insert: {
          allocated_material_budget?: number
          blended_daily_wage: number
          contingency_buffer_amount?: number
          contingency_buffer_pct?: number
          created_at?: string
          feasibility_score?: string
          helper_count?: number
          helper_wage?: number
          id?: string
          master_painter_count?: number
          master_painter_wage?: number
          max_allowable_labour_budget: number
          notes?: string | null
          org_id: string
          painter_count?: number
          painter_wage?: number
          productivity_sqft_per_shift?: number
          recommended_daily_crew_size?: number
          site_id: string
          target_profit_amount: number
          target_profit_pct?: number
          target_work_days?: number
          total_allowable_shifts: number
          total_budget: number
          updated_at?: string
          user_id: string
        }
        Update: {
          allocated_material_budget?: number
          blended_daily_wage?: number
          contingency_buffer_amount?: number
          contingency_buffer_pct?: number
          created_at?: string
          feasibility_score?: string
          helper_count?: number
          helper_wage?: number
          id?: string
          master_painter_count?: number
          master_painter_wage?: number
          max_allowable_labour_budget?: number
          notes?: string | null
          org_id?: string
          painter_count?: number
          painter_wage?: number
          productivity_sqft_per_shift?: number
          recommended_daily_crew_size?: number
          site_id?: string
          target_profit_amount?: number
          target_profit_pct?: number
          target_work_days?: number
          total_allowable_shifts?: number
          total_budget?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_profit_plans_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "site_profit_plans_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: true
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      materials: {
        Row: {
          application_area: string | null
          billing_status: string
          brand: string
          category: string
          color_code: string | null
          color_type: string
          created_at: string
          dispatch_date: string
          formula_base: string | null
          id: string
          invoice_bill_number: string | null
          is_reimbursed: boolean
          item_name: string
          notes: string | null
          org_id: string | null
          quantity: number
          reimbursement_date: string | null
          reimbursement_ref: string | null
          shade_name: string | null
          site_id: string
          total_cost: number
          unit: string
          unit_price: number
          user_id: string
          vendor_store_name: string | null
        }
        Insert: {
          application_area?: string | null
          billing_status?: string
          brand: string
          category: string
          color_code?: string | null
          color_type?: string
          created_at?: string
          dispatch_date?: string
          formula_base?: string | null
          id: string
          invoice_bill_number?: string | null
          is_reimbursed?: boolean
          item_name: string
          notes?: string | null
          org_id?: string | null
          quantity?: number
          reimbursement_date?: string | null
          reimbursement_ref?: string | null
          shade_name?: string | null
          site_id: string
          total_cost?: number
          unit?: string
          unit_price?: number
          user_id: string
          vendor_store_name?: string | null
        }
        Update: {
          application_area?: string | null
          billing_status?: string
          brand?: string
          category?: string
          color_code?: string | null
          color_type?: string
          created_at?: string
          dispatch_date?: string
          formula_base?: string | null
          id?: string
          invoice_bill_number?: string | null
          is_reimbursed?: boolean
          item_name?: string
          notes?: string | null
          org_id?: string | null
          quantity?: number
          reimbursement_date?: string | null
          reimbursement_ref?: string | null
          shade_name?: string | null
          site_id?: string
          total_cost?: number
          unit?: string
          unit_price?: number
          user_id?: string
          vendor_store_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "materials_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "materials_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          assigned_site_ids: string[] | null
          created_at: string
          email: string
          id: string
          is_active: boolean
          name: string
          org_id: string
          phone_number: string | null
          role: string
          user_id: string
        }
        Insert: {
          assigned_site_ids?: string[] | null
          created_at?: string
          email: string
          id: string
          is_active?: boolean
          name: string
          org_id: string
          phone_number?: string | null
          role?: string
          user_id: string
        }
        Update: {
          assigned_site_ids?: string[] | null
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean
          name?: string
          org_id?: string
          phone_number?: string | null
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          address: string | null
          attendance_radius_m: number
          created_at: string
          currency: string
          id: string
          name: string
          org_code: string
          org_type: string
          owner_id: string
          phone_number: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          attendance_radius_m?: number
          created_at?: string
          currency?: string
          id: string
          name: string
          org_code: string
          org_type?: string
          owner_id: string
          phone_number?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          attendance_radius_m?: number
          created_at?: string
          currency?: string
          id?: string
          name?: string
          org_code?: string
          org_type?: string
          owner_id?: string
          phone_number?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          address: string | null
          alt_phone_number: string | null
          bank_account_holder: string | null
          bank_account_number: string | null
          bank_branch: string | null
          bank_ifsc: string | null
          bank_name: string | null
          business_email: string | null
          quote_terms: string | null
          sac_code: string | null
          state: string | null
          upi_id: string | null
          website: string | null
          quote_validity_days: number | null
          avatar_url: string | null
          business_name: string | null
          contractor_license: string | null
          created_at: string
          currency: string | null
          depot_address: string | null
          full_name: string
          gst_number: string | null
          gstin: string | null
          id: string
          logo_url: string | null
          org_code: string | null
          org_id: string | null
          org_name: string | null
          pan_number: string | null
          phone_number: string | null
          primary_operating_hub: string | null
          role: string
          tagline: string | null
          trade_specialization: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          alt_phone_number?: string | null
          bank_account_holder?: string | null
          bank_account_number?: string | null
          bank_branch?: string | null
          bank_ifsc?: string | null
          bank_name?: string | null
          business_email?: string | null
          quote_terms?: string | null
          sac_code?: string | null
          state?: string | null
          upi_id?: string | null
          website?: string | null
          quote_validity_days?: number | null
          avatar_url?: string | null
          business_name?: string | null
          contractor_license?: string | null
          created_at?: string
          currency?: string | null
          depot_address?: string | null
          full_name: string
          gst_number?: string | null
          gstin?: string | null
          id: string
          logo_url?: string | null
          org_code?: string | null
          org_id?: string | null
          org_name?: string | null
          pan_number?: string | null
          phone_number?: string | null
          primary_operating_hub?: string | null
          role?: string
          tagline?: string | null
          trade_specialization?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          alt_phone_number?: string | null
          bank_account_holder?: string | null
          bank_account_number?: string | null
          bank_branch?: string | null
          bank_ifsc?: string | null
          bank_name?: string | null
          business_email?: string | null
          quote_terms?: string | null
          sac_code?: string | null
          state?: string | null
          upi_id?: string | null
          website?: string | null
          quote_validity_days?: number | null
          avatar_url?: string | null
          business_name?: string | null
          contractor_license?: string | null
          created_at?: string
          currency?: string | null
          depot_address?: string | null
          full_name?: string
          gst_number?: string | null
          gstin?: string | null
          id?: string
          logo_url?: string | null
          org_code?: string | null
          org_id?: string | null
          org_name?: string | null
          pan_number?: string | null
          phone_number?: string | null
          primary_operating_hub?: string | null
          role?: string
          tagline?: string | null
          trade_specialization?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_advances: {
        Row: {
          amount: number
          created_at: string
          date: string
          id: string
          is_settled: boolean
          labour_id: string
          org_id: string | null
          payment_mode: string
          reason: string | null
          settled_in_payment_id: string | null
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          date?: string
          id: string
          is_settled?: boolean
          labour_id: string
          org_id?: string | null
          payment_mode?: string
          reason?: string | null
          settled_in_payment_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          date?: string
          id?: string
          is_settled?: boolean
          labour_id?: string
          org_id?: string | null
          payment_mode?: string
          reason?: string | null
          settled_in_payment_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "salary_advances_labour_id_fkey"
            columns: ["labour_id"]
            isOneToOne: false
            referencedRelation: "labours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_advances_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_advances_settled_in_payment_id_fkey"
            columns: ["settled_in_payment_id"]
            isOneToOne: false
            referencedRelation: "weekly_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      site_expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          date: string
          id: string
          item_description: string
          notes: string | null
          org_id: string
          payment_mode: string
          receipt_photo_url: string | null
          site_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount: number
          category: string
          created_at?: string
          date?: string
          id: string
          item_description: string
          notes?: string | null
          org_id: string
          payment_mode?: string
          receipt_photo_url?: string | null
          site_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          date?: string
          id?: string
          item_description?: string
          notes?: string | null
          org_id?: string
          payment_mode?: string
          receipt_photo_url?: string | null
          site_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_expenses_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "site_expenses_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      site_measurements: {
        Row: {
          categories: Json
          created_at: string
          discount_amount: number
          final_estimate_total: number
          gross_amount: number
          id: string
          last_updated: string
          notes: string | null
          org_id: string | null
          site_id: string
          synced_at: string | null
          synced_to_budget_amount: number | null
          tax_amount: number
          tax_percent: number
          total_area_sqft: number
          user_id: string
        }
        Insert: {
          categories?: Json
          created_at?: string
          discount_amount?: number
          final_estimate_total?: number
          gross_amount?: number
          id: string
          last_updated?: string
          notes?: string | null
          org_id?: string | null
          site_id: string
          synced_at?: string | null
          synced_to_budget_amount?: number | null
          tax_amount?: number
          tax_percent?: number
          total_area_sqft?: number
          user_id: string
        }
        Update: {
          categories?: Json
          created_at?: string
          discount_amount?: number
          final_estimate_total?: number
          gross_amount?: number
          id?: string
          last_updated?: string
          notes?: string | null
          org_id?: string | null
          site_id?: string
          synced_at?: string | null
          synced_to_budget_amount?: number | null
          tax_amount?: number
          tax_percent?: number
          total_area_sqft?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_measurements_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "site_measurements_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      site_photos: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          org_id: string | null
          photo_url: string
          site_id: string
          taken_at: string
          user_id: string
        }
        Insert: {
          caption?: string | null
          created_at?: string
          id: string
          org_id?: string | null
          photo_url: string
          site_id: string
          taken_at?: string
          user_id?: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          org_id?: string | null
          photo_url?: string
          site_id?: string
          taken_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_photos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "site_photos_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      site_stages: {
        Row: {
          adjusted_weight_pct: number
          completion_date: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          notes: string | null
          order_index: number
          org_id: string | null
          site_condition: string
          site_id: string
          standard_weight_pct: number
          status: string
          target_labor_budget: number
          target_shifts: number
          updated_at: string
          user_id: string
        }
        Insert: {
          adjusted_weight_pct?: number
          completion_date?: string | null
          created_at?: string
          description?: string | null
          id: string
          name: string
          notes?: string | null
          order_index?: number
          org_id?: string | null
          site_condition?: string
          site_id: string
          standard_weight_pct?: number
          status?: string
          target_labor_budget?: number
          target_shifts?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          adjusted_weight_pct?: number
          completion_date?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          notes?: string | null
          order_index?: number
          org_id?: string | null
          site_condition?: string
          site_id?: string
          standard_weight_pct?: number
          status?: string
          target_labor_budget?: number
          target_shifts?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_stages_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      site_trade_stage_plans: {
        Row: {
          allocated_stage_budget: number
          consumed_shifts: number
          consumed_wage: number
          created_at: string
          estimation_section_id: string | null
          id: string
          org_id: string | null
          planned_sqft_per_shift: number
          progress_pct: number
          site_condition: string
          site_id: string
          stage_name: string
          stage_order: number
          stage_weight_pct: number
          status: string
          target_shift_ceiling: number
          total_area_sqft: number
          trade_category: string
          updated_at: string
        }
        Insert: {
          allocated_stage_budget?: number
          consumed_shifts?: number
          consumed_wage?: number
          created_at?: string
          estimation_section_id?: string | null
          id: string
          org_id?: string | null
          planned_sqft_per_shift?: number
          progress_pct?: number
          site_condition?: string
          site_id: string
          stage_name: string
          stage_order?: number
          stage_weight_pct?: number
          status?: string
          target_shift_ceiling?: number
          total_area_sqft?: number
          trade_category: string
          updated_at?: string
        }
        Update: {
          allocated_stage_budget?: number
          consumed_shifts?: number
          consumed_wage?: number
          created_at?: string
          estimation_section_id?: string | null
          id?: string
          org_id?: string | null
          planned_sqft_per_shift?: number
          progress_pct?: number
          site_condition?: string
          site_id?: string
          stage_name?: string
          stage_order?: number
          stage_weight_pct?: number
          status?: string
          target_shift_ceiling?: number
          total_area_sqft?: number
          trade_category?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_trade_stage_plans_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      sites: {
        Row: {
          address: string | null
          client_name: string
          client_rate_per_shift: number | null
          created_at: string
          end_date: string | null
          id: string
          latitude: number | null
          location_accuracy_m: number | null
          location_updated_at: string | null
          longitude: number | null
          notes: string | null
          org_id: string | null
          site_name: string
          site_type: string
          start_date: string
          status: string
          total_budget: number
          updated_at: string
          user_id: string
        }
        Insert: {
          address?: string | null
          client_name: string
          client_rate_per_shift?: number | null
          created_at?: string
          end_date?: string | null
          id: string
          latitude?: number | null
          location_accuracy_m?: number | null
          location_updated_at?: string | null
          longitude?: number | null
          notes?: string | null
          org_id?: string | null
          site_name: string
          site_type?: string
          start_date?: string
          status?: string
          total_budget?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string | null
          client_name?: string
          client_rate_per_shift?: number | null
          created_at?: string
          end_date?: string | null
          id?: string
          latitude?: number | null
          location_accuracy_m?: number | null
          location_updated_at?: string | null
          longitude?: number | null
          notes?: string | null
          org_id?: string | null
          site_name?: string
          site_type?: string
          start_date?: string
          status?: string
          total_budget?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sites_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          business_name: string | null
          created_at: string
          currency: string | null
          full_name: string
          id: string
          org_id: string | null
          phone_number: string | null
          role: string
          updated_at: string
        }
        Insert: {
          business_name?: string | null
          created_at?: string
          currency?: string | null
          full_name: string
          id: string
          org_id?: string | null
          phone_number?: string | null
          role?: string
          updated_at?: string
        }
        Update: {
          business_name?: string | null
          created_at?: string
          currency?: string | null
          full_name?: string
          id?: string
          org_id?: string | null
          phone_number?: string | null
          role?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_profiles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_payments: {
        Row: {
          advances_deducted: number
          amount_paid: number
          created_at: string
          gross_salary: number
          id: string
          labour_id: string
          net_salary_paid: number
          notes: string | null
          org_id: string | null
          paid_date: string | null
          payment_mode: string
          payment_status: string
          previous_pending_balance: number
          remaining_pending_balance: number
          total_days_worked: number
          total_payable_amount: number
          total_shifts_worked: number
          user_id: string
          week_end_date: string
          week_start_date: string
        }
        Insert: {
          advances_deducted?: number
          amount_paid?: number
          created_at?: string
          gross_salary?: number
          id: string
          labour_id: string
          net_salary_paid?: number
          notes?: string | null
          org_id?: string | null
          paid_date?: string | null
          payment_mode?: string
          payment_status?: string
          previous_pending_balance?: number
          remaining_pending_balance?: number
          total_days_worked?: number
          total_payable_amount?: number
          total_shifts_worked?: number
          user_id: string
          week_end_date: string
          week_start_date: string
        }
        Update: {
          advances_deducted?: number
          amount_paid?: number
          created_at?: string
          gross_salary?: number
          id?: string
          labour_id?: string
          net_salary_paid?: number
          notes?: string | null
          org_id?: string | null
          paid_date?: string | null
          payment_mode?: string
          payment_status?: string
          previous_pending_balance?: number
          remaining_pending_balance?: number
          total_days_worked?: number
          total_payable_amount?: number
          total_shifts_worked?: number
          user_id?: string
          week_end_date?: string
          week_start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_payments_labour_id_fkey"
            columns: ["labour_id"]
            isOneToOne: false
            referencedRelation: "labours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_payments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      move_advance_week: { Args: { p_advance_id: string; p_week: string }; Returns: Json }
      set_advance_take_back: {
        Args: { p_labour_id: string; p_week: string; p_take: number; p_now: number; p_rest_week?: string }
        Returns: Json
      }
      disburse_weekly_payroll: {
        Args: {
          p_advance_ids?: string[]
          p_advances_deducted: number
          p_amount_paid_now: number
          p_gross_salary: number
          p_labour_id: string
          p_notes?: string
          p_org_id: string
          p_payment_id: string
          p_payment_mode: string
          p_previous_pending_balance: number
          p_total_days_worked: number
          p_total_payable_amount: number
          p_total_shifts_worked: number
          p_user_id: string
          p_week_end_date: string
          p_week_start_date: string
        }
        Returns: Json
      }
      get_user_org_id: { Args: never; Returns: string }
      is_org_contractor: { Args: never; Returns: boolean }
    }
    Enums: {
      labour_role_enum:
        | "Painter"
        | "Helper"
        | "Supervisor"
        | "Master Painter"
        | "Polisher"
        | "Spray Specialist"
      payment_mode_enum: "Cash" | "PhonePe" | "GPay"
      payment_status_enum: "Pending" | "Paid"
      site_condition_enum: "New_Site" | "Repaint_Rework" | "Deep_Damage_Seepage"
      site_expense_category_enum:
        | "Scaffolding_Rent"
        | "Transport_Auto"
        | "Machinery_Fuel"
        | "Tea_Snacks"
        | "Hardware_Sundries"
        | "Waste_Removal"
        | "Miscellaneous"
      site_status_enum: "Ongoing" | "Completed" | "On Hold"
      site_type_enum: "Contract" | "Labour-Based"
      trade_category_enum:
        | "Interior"
        | "Exterior"
        | "Grill_Metal"
        | "Wood_Polish"
        | "Wood_Enamel"
        | "Texture"
        | "Waterproofing"
      user_role_enum: "Contractor" | "Supervisor"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      labour_role_enum: [
        "Painter",
        "Helper",
        "Supervisor",
        "Master Painter",
        "Polisher",
        "Spray Specialist",
      ],
      payment_mode_enum: ["Cash", "PhonePe", "GPay"],
      payment_status_enum: ["Pending", "Paid"],
      site_condition_enum: [
        "New_Site",
        "Repaint_Rework",
        "Deep_Damage_Seepage",
      ],
      site_expense_category_enum: [
        "Scaffolding_Rent",
        "Transport_Auto",
        "Machinery_Fuel",
        "Tea_Snacks",
        "Hardware_Sundries",
        "Waste_Removal",
        "Miscellaneous",
      ],
      site_status_enum: ["Ongoing", "Completed", "On Hold"],
      site_type_enum: ["Contract", "Labour-Based"],
      trade_category_enum: [
        "Interior",
        "Exterior",
        "Grill_Metal",
        "Wood_Polish",
        "Wood_Enamel",
        "Texture",
        "Waterproofing",
      ],
      user_role_enum: ["Contractor", "Supervisor"],
    },
  },
} as const
