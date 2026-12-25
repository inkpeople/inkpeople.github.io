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
  private: {
    Tables: {
      ramzes_vk_agent_registry: {
        Row: {
          agent_id: number
          code: string
          enabled: boolean
          name: string
          priority: number
          purpose: string
          trigger_terms: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_id: number
          code: string
          enabled?: boolean
          name: string
          priority?: number
          purpose: string
          trigger_terms?: string[]
          updated_at?: string
        }
        Update: {
          agent_id?: number
          code?: string
          enabled?: boolean
          name?: string
          priority?: number
          purpose?: string
          trigger_terms?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      ramzes_vk_agent_runs: {
        Row: {
          community_id: string
          completed_at: string | null
          created_at: string
          error_code: string | null
          id: string
          peer_id: number
          provider: string | null
          selected_agents: string[]
          status: string
          studio_id: string
          vk_message_id: number
        }
        ComputedFields: never
        Insert: {
          community_id: string
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          id?: string
          peer_id: number
          provider?: string | null
          selected_agents?: string[]
          status?: string
          studio_id: string
          vk_message_id: number
        }
        Update: {
          community_id?: string
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          id?: string
          peer_id?: number
          provider?: string | null
          selected_agents?: string[]
          status?: string
          studio_id?: string
          vk_message_id?: number
        }
        Relationships: []
      }
      ramzes_vk_ai_test_results: {
        Row: {
          category: string
          created_at: string
          draft_reply: string | null
          error_code: string | null
          final_reply: string | null
          id: number
          passed: boolean | null
          provider: string | null
          review_decision: string | null
          review_issues: NonNullable<Json>
          review_provider: string | null
          run_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          draft_reply?: string | null
          error_code?: string | null
          final_reply?: string | null
          id?: number
          passed?: boolean | null
          provider?: string | null
          review_decision?: string | null
          review_issues?: NonNullable<Json>
          review_provider?: string | null
          run_id: string
        }
        Update: {
          category?: string
          created_at?: string
          draft_reply?: string | null
          error_code?: string | null
          final_reply?: string | null
          id?: number
          passed?: boolean | null
          provider?: string | null
          review_decision?: string | null
          review_issues?: NonNullable<Json>
          review_provider?: string | null
          run_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ramzes_vk_ai_test_results_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "ramzes_vk_ai_test_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      ramzes_vk_ai_test_runs: {
        Row: {
          completed_at: string | null
          created_at: string
          errors: number
          failed: number
          id: string
          passed: number
          requested_by: string
          status: string
          studio_id: string
          total: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          errors?: number
          failed?: number
          id: string
          passed?: number
          requested_by: string
          status?: string
          studio_id: string
          total?: number
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          errors?: number
          failed?: number
          id?: string
          passed?: number
          requested_by?: string
          status?: string
          studio_id?: string
          total?: number
        }
        Relationships: []
      }
      ramzes_vk_conversations: {
        Row: {
          client_id: string | null
          community_id: string
          consent_status: string
          created_at: string
          id: string
          import_status: string
          imported_through_id: number | null
          last_message_at: string | null
          metadata: NonNullable<Json>
          peer_id: number
          studio_id: string
          updated_at: string
          vk_user_id: number
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          community_id: string
          consent_status?: string
          created_at?: string
          id?: string
          import_status?: string
          imported_through_id?: number | null
          last_message_at?: string | null
          metadata?: NonNullable<Json>
          peer_id: number
          studio_id: string
          updated_at?: string
          vk_user_id: number
        }
        Update: {
          client_id?: string | null
          community_id?: string
          consent_status?: string
          created_at?: string
          id?: string
          import_status?: string
          imported_through_id?: number | null
          last_message_at?: string | null
          metadata?: NonNullable<Json>
          peer_id?: number
          studio_id?: string
          updated_at?: string
          vk_user_id?: number
        }
        Relationships: []
      }
      ramzes_vk_error_catalog: {
        Row: {
          category: string
          created_at: string
          error_key: string
          expected_behavior: string
          first_seen: string | null
          id: string
          last_seen: string | null
          observed_count: number
          regression_test_category: string | null
          sanitized_description: string
          severity: string
          source: string
          status: string
          studio_id: string
          suspected_fixed_in_version: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          error_key: string
          expected_behavior: string
          first_seen?: string | null
          id?: string
          last_seen?: string | null
          observed_count?: number
          regression_test_category?: string | null
          sanitized_description: string
          severity?: string
          source?: string
          status?: string
          studio_id: string
          suspected_fixed_in_version?: number | null
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          error_key?: string
          expected_behavior?: string
          first_seen?: string | null
          id?: string
          last_seen?: string | null
          observed_count?: number
          regression_test_category?: string | null
          sanitized_description?: string
          severity?: string
          source?: string
          status?: string
          studio_id?: string
          suspected_fixed_in_version?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      ramzes_vk_messages: {
        Row: {
          attachments: NonNullable<Json>
          community_id: string
          created_at: string
          direction: string
          from_id: number
          id: string
          message_text: string
          peer_id: number
          raw_metadata: NonNullable<Json>
          sent_at: string
          studio_id: string
          vk_message_id: number
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          community_id: string
          created_at?: string
          direction: string
          from_id: number
          id?: string
          message_text?: string
          peer_id: number
          raw_metadata?: NonNullable<Json>
          sent_at: string
          studio_id: string
          vk_message_id: number
        }
        Update: {
          attachments?: NonNullable<Json>
          community_id?: string
          created_at?: string
          direction?: string
          from_id?: number
          id?: string
          message_text?: string
          peer_id?: number
          raw_metadata?: NonNullable<Json>
          sent_at?: string
          studio_id?: string
          vk_message_id?: number
        }
        Relationships: []
      }
      ramzes_vk_sales_events: {
        Row: {
          client_intent: string | null
          community_id: string
          created_at: string
          funnel_stage: string
          handoff: boolean
          id: string
          lead_id: string | null
          objection_type: string | null
          peer_id: number
          provider: string | null
          qualification_data: NonNullable<Json>
          review_status: string | null
          studio_id: string
          vk_message_id: number
        }
        ComputedFields: never
        Insert: {
          client_intent?: string | null
          community_id: string
          created_at?: string
          funnel_stage: string
          handoff?: boolean
          id?: string
          lead_id?: string | null
          objection_type?: string | null
          peer_id: number
          provider?: string | null
          qualification_data?: NonNullable<Json>
          review_status?: string | null
          studio_id: string
          vk_message_id: number
        }
        Update: {
          client_intent?: string | null
          community_id?: string
          created_at?: string
          funnel_stage?: string
          handoff?: boolean
          id?: string
          lead_id?: string | null
          objection_type?: string | null
          peer_id?: number
          provider?: string | null
          qualification_data?: NonNullable<Json>
          review_status?: string | null
          studio_id?: string
          vk_message_id?: number
        }
        Relationships: []
      }
      ramzes_vk_takeover_state: {
        Row: {
          community_id: string
          peer_id: number
          state: string
          studio_id: string
          updated_at: string
          updated_by_telegram_user_id: number | null
        }
        ComputedFields: never
        Insert: {
          community_id: string
          peer_id: number
          state?: string
          studio_id: string
          updated_at?: string
          updated_by_telegram_user_id?: number | null
        }
        Update: {
          community_id?: string
          peer_id?: number
          state?: string
          studio_id?: string
          updated_at?: string
          updated_by_telegram_user_id?: number | null
        }
        Relationships: []
      }
      ramzes_vk_takeover_tokens: {
        Row: {
          community_id: string
          created_at: string
          desired_state: string
          expires_at: string
          peer_id: number
          studio_id: string
          token_hash: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          community_id: string
          created_at?: string
          desired_state: string
          expires_at: string
          peer_id: number
          studio_id: string
          token_hash: string
          used_at?: string | null
        }
        Update: {
          community_id?: string
          created_at?: string
          desired_state?: string
          expires_at?: string
          peer_id?: number
          studio_id?: string
          token_hash?: string
          used_at?: string | null
        }
        Relationships: []
      }
      ramzes_vk_training_examples: {
        Row: {
          active: boolean
          category: string
          created_at: string
          id: string
          ideal_response: string
          notes: string | null
          quality: string
          situation: string
          studio_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category: string
          created_at?: string
          id?: string
          ideal_response: string
          notes?: string | null
          quality?: string
          situation: string
          studio_id: string
        }
        Update: {
          active?: boolean
          category?: string
          created_at?: string
          id?: string
          ideal_response?: string
          notes?: string | null
          quality?: string
          situation?: string
          studio_id?: string
        }
        Relationships: []
      }
      tm_sales_stage_history: {
        Row: {
          change_source: string
          changed_at: string
          changed_by: string | null
          from_stage: string | null
          from_status: string | null
          id: string
          lead_id: string
          metadata: NonNullable<Json>
          note: string | null
          studio_id: string
          to_stage: string
          to_status: string
        }
        ComputedFields: never
        Insert: {
          change_source?: string
          changed_at?: string
          changed_by?: string | null
          from_stage?: string | null
          from_status?: string | null
          id?: string
          lead_id: string
          metadata?: NonNullable<Json>
          note?: string | null
          studio_id: string
          to_stage: string
          to_status: string
        }
        Update: {
          change_source?: string
          changed_at?: string
          changed_by?: string | null
          from_stage?: string | null
          from_status?: string | null
          id?: string
          lead_id?: string
          metadata?: NonNullable<Json>
          note?: string | null
          studio_id?: string
          to_stage?: string
          to_status?: string
        }
        Relationships: []
      }
      tm_social_oauth_states: {
        Row: {
          code_verifier: string | null
          consumed_at: string | null
          created_at: string
          expires_at: string
          provider: string
          state_hash: string
          studio_id: string
        }
        ComputedFields: never
        Insert: {
          code_verifier?: string | null
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          provider: string
          state_hash: string
          studio_id: string
        }
        Update: {
          code_verifier?: string | null
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          provider?: string
          state_hash?: string
          studio_id?: string
        }
        Relationships: []
      }
      tm_social_tokens: {
        Row: {
          access_token_ciphertext: string
          connection_id: string
          encryption_version: number
          refresh_token_ciphertext: string | null
          token_expires_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token_ciphertext: string
          connection_id: string
          encryption_version?: number
          refresh_token_ciphertext?: string | null
          token_expires_at?: string | null
          updated_at?: string
        }
        Update: {
          access_token_ciphertext?: string
          connection_id?: string
          encryption_version?: number
          refresh_token_ciphertext?: string | null
          token_expires_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      tm_social_vk_communities: {
        Row: {
          access_token_ciphertext: string
          community_id: string
          community_name: string | null
          connection_id: string
          created_at: string
          granted_scopes: string[]
          id: string
          last_checked_at: string | null
          last_error: string | null
          screen_name: string | null
          status: string
          studio_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token_ciphertext: string
          community_id: string
          community_name?: string | null
          connection_id: string
          created_at?: string
          granted_scopes?: string[]
          id?: string
          last_checked_at?: string | null
          last_error?: string | null
          screen_name?: string | null
          status?: string
          studio_id: string
          updated_at?: string
        }
        Update: {
          access_token_ciphertext?: string
          community_id?: string
          community_name?: string | null
          connection_id?: string
          created_at?: string
          granted_scopes?: string[]
          id?: string
          last_checked_at?: string | null
          last_error?: string | null
          screen_name?: string | null
          status?: string
          studio_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      tm_vk_callback_config: {
        Row: {
          community_id: string
          confirmation_code: string
          created_at: string
          enabled: boolean
          id: string
          secret_sha256: string
          studio_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          community_id: string
          confirmation_code: string
          created_at?: string
          enabled?: boolean
          id?: string
          secret_sha256: string
          studio_id: string
          updated_at?: string
        }
        Update: {
          community_id?: string
          confirmation_code?: string
          created_at?: string
          enabled?: boolean
          id?: string
          secret_sha256?: string
          studio_id?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      tm_ai_lead_messages: {
        Row: {
          created_at: string
          direction: string
          external_message_id: string
          id: string
          lead_id: string
          message_text: string
          metadata: NonNullable<Json>
          sent_at: string
          source_channel: string
          studio_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          direction: string
          external_message_id: string
          id?: string
          lead_id: string
          message_text?: string
          metadata?: NonNullable<Json>
          sent_at?: string
          source_channel: string
          studio_id: string
        }
        Update: {
          created_at?: string
          direction?: string
          external_message_id?: string
          id?: string
          lead_id?: string
          message_text?: string
          metadata?: NonNullable<Json>
          sent_at?: string
          source_channel?: string
          studio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_ai_lead_messages_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "tm_ai_leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_ai_lead_messages_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_ai_leads: {
        Row: {
          actual_value: number | null
          ai_draft: string | null
          ai_mode: string
          ai_summary: string | null
          booked_at: string | null
          client_id: string | null
          client_intent: string | null
          contact_name: string | null
          created_at: string
          expected_value: number | null
          external_thread_id: string
          external_user_id: string | null
          first_response_at: string | null
          followup_consent: boolean
          followup_count: number
          followup_reason: string | null
          funnel_stage: string
          id: string
          last_inbound_at: string | null
          last_message: string | null
          last_outbound_at: string | null
          last_sales_event_at: string | null
          lead_status: string
          linked_appointment_id: string | null
          lost_at: string | null
          lost_reason: string | null
          master_takeover: boolean
          next_action: string | null
          next_action_at: string | null
          next_followup_at: string | null
          objection_type: string | null
          qualification_data: NonNullable<Json>
          source_channel: string
          stage_changed_at: string
          studio_id: string
          updated_at: string
          won_at: string | null
        }
        ComputedFields: never
        Insert: {
          actual_value?: number | null
          ai_draft?: string | null
          ai_mode?: string
          ai_summary?: string | null
          booked_at?: string | null
          client_id?: string | null
          client_intent?: string | null
          contact_name?: string | null
          created_at?: string
          expected_value?: number | null
          external_thread_id: string
          external_user_id?: string | null
          first_response_at?: string | null
          followup_consent?: boolean
          followup_count?: number
          followup_reason?: string | null
          funnel_stage?: string
          id?: string
          last_inbound_at?: string | null
          last_message?: string | null
          last_outbound_at?: string | null
          last_sales_event_at?: string | null
          lead_status?: string
          linked_appointment_id?: string | null
          lost_at?: string | null
          lost_reason?: string | null
          master_takeover?: boolean
          next_action?: string | null
          next_action_at?: string | null
          next_followup_at?: string | null
          objection_type?: string | null
          qualification_data?: NonNullable<Json>
          source_channel: string
          stage_changed_at?: string
          studio_id: string
          updated_at?: string
          won_at?: string | null
        }
        Update: {
          actual_value?: number | null
          ai_draft?: string | null
          ai_mode?: string
          ai_summary?: string | null
          booked_at?: string | null
          client_id?: string | null
          client_intent?: string | null
          contact_name?: string | null
          created_at?: string
          expected_value?: number | null
          external_thread_id?: string
          external_user_id?: string | null
          first_response_at?: string | null
          followup_consent?: boolean
          followup_count?: number
          followup_reason?: string | null
          funnel_stage?: string
          id?: string
          last_inbound_at?: string | null
          last_message?: string | null
          last_outbound_at?: string | null
          last_sales_event_at?: string | null
          lead_status?: string
          linked_appointment_id?: string | null
          lost_at?: string | null
          lost_reason?: string | null
          master_takeover?: boolean
          next_action?: string | null
          next_action_at?: string | null
          next_followup_at?: string | null
          objection_type?: string | null
          qualification_data?: NonNullable<Json>
          source_channel?: string
          stage_changed_at?: string
          studio_id?: string
          updated_at?: string
          won_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tm_ai_leads_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_ai_leads_linked_appointment_id_fkey"
            columns: ["linked_appointment_id"]
            isOneToOne: false
            referencedRelation: "tm_appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_ai_leads_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_apple_calendar_connections: {
        Row: {
          account_email: string
          calendar_home_url: string
          connected_at: string
          created_at: string
          credentials_encrypted: string
          owner_telegram_user_id: number
          principal_url: string
          studio_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_email: string
          calendar_home_url: string
          connected_at?: string
          created_at?: string
          credentials_encrypted: string
          owner_telegram_user_id: number
          principal_url: string
          studio_id: string
          updated_at?: string
        }
        Update: {
          account_email?: string
          calendar_home_url?: string
          connected_at?: string
          created_at?: string
          credentials_encrypted?: string
          owner_telegram_user_id?: number
          principal_url?: string
          studio_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_apple_calendar_connections_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: true
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_appointment_client_actions: {
        Row: {
          action: string
          appointment_id: string
          client_id: string | null
          created_at: string
          handled_at: string | null
          id: string
          status: string
          studio_id: string
          vk_event_id: string
          vk_user_id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          appointment_id: string
          client_id?: string | null
          created_at?: string
          handled_at?: string | null
          id?: string
          status?: string
          studio_id: string
          vk_event_id: string
          vk_user_id: number
        }
        Update: {
          action?: string
          appointment_id?: string
          client_id?: string | null
          created_at?: string
          handled_at?: string | null
          id?: string
          status?: string
          studio_id?: string
          vk_event_id?: string
          vk_user_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "tm_appointment_client_actions_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "tm_appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_appointment_client_actions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_appointment_client_actions_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_appointments: {
        Row: {
          body_placement: string | null
          client_confirmation_channel: string | null
          client_confirmation_required: boolean
          client_contact: string | null
          client_id: string | null
          client_name: string
          client_proposed_date: string | null
          client_proposed_time: string | null
          client_telegram_user_id: number | null
          client_user_id: string | null
          client_username: string | null
          created_at: string
          deposit_amount: number
          deposit_paid_at: string | null
          deposit_rebooking_requested_at: string | null
          deposit_rebooking_required: boolean
          duration_minutes: number
          id: string
          idea: string | null
          instagram_link: string | null
          price: number | null
          project_type: string | null
          proposal_note: string | null
          proposal_previous_status: string | null
          proposed_date: string | null
          proposed_time: string | null
          requested_date: string
          requested_time: string
          reschedule_count: number
          status: string
          studio_id: string
          telegram_link: string | null
          threads_link: string | null
          updated_at: string
          vk_link: string | null
        }
        ComputedFields: never
        Insert: {
          body_placement?: string | null
          client_confirmation_channel?: string | null
          client_confirmation_required?: boolean
          client_contact?: string | null
          client_id?: string | null
          client_name: string
          client_proposed_date?: string | null
          client_proposed_time?: string | null
          client_telegram_user_id?: number | null
          client_user_id?: string | null
          client_username?: string | null
          created_at?: string
          deposit_amount?: number
          deposit_paid_at?: string | null
          deposit_rebooking_requested_at?: string | null
          deposit_rebooking_required?: boolean
          duration_minutes?: number
          id?: string
          idea?: string | null
          instagram_link?: string | null
          price?: number | null
          project_type?: string | null
          proposal_note?: string | null
          proposal_previous_status?: string | null
          proposed_date?: string | null
          proposed_time?: string | null
          requested_date: string
          requested_time: string
          reschedule_count?: number
          status?: string
          studio_id: string
          telegram_link?: string | null
          threads_link?: string | null
          updated_at?: string
          vk_link?: string | null
        }
        Update: {
          body_placement?: string | null
          client_confirmation_channel?: string | null
          client_confirmation_required?: boolean
          client_contact?: string | null
          client_id?: string | null
          client_name?: string
          client_proposed_date?: string | null
          client_proposed_time?: string | null
          client_telegram_user_id?: number | null
          client_user_id?: string | null
          client_username?: string | null
          created_at?: string
          deposit_amount?: number
          deposit_paid_at?: string | null
          deposit_rebooking_requested_at?: string | null
          deposit_rebooking_required?: boolean
          duration_minutes?: number
          id?: string
          idea?: string | null
          instagram_link?: string | null
          price?: number | null
          project_type?: string | null
          proposal_note?: string | null
          proposal_previous_status?: string | null
          proposed_date?: string | null
          proposed_time?: string | null
          requested_date?: string
          requested_time?: string
          reschedule_count?: number
          status?: string
          studio_id?: string
          telegram_link?: string | null
          threads_link?: string | null
          updated_at?: string
          vk_link?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tm_appointments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_appointments_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_bot_registration: {
        Row: {
          draft: NonNullable<Json>
          role: string
          step: string
          telegram_user_id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          draft?: NonNullable<Json>
          role: string
          step: string
          telegram_user_id: number
          updated_at?: string
        }
        Update: {
          draft?: NonNullable<Json>
          role?: string
          step?: string
          telegram_user_id?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_bot_registration_telegram_user_id_fkey"
            columns: ["telegram_user_id"]
            isOneToOne: true
            referencedRelation: "tm_user_profiles"
            referencedColumns: ["telegram_user_id"]
          },
        ]
      }
      tm_bot_settings: {
        Row: {
          setting_key: string
          setting_value: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          setting_key: string
          setting_value: string
          updated_at?: string
        }
        Update: {
          setting_key?: string
          setting_value?: string
          updated_at?: string
        }
        Relationships: []
      }
      tm_calendar_connections: {
        Row: {
          access_token_encrypted: string | null
          account_email: string | null
          connected_at: string | null
          created_at: string
          oauth_state_expires_at: string | null
          oauth_state_hash: string | null
          owner_telegram_user_id: number
          provider: string
          studio_id: string
          token_expires_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token_encrypted?: string | null
          account_email?: string | null
          connected_at?: string | null
          created_at?: string
          oauth_state_expires_at?: string | null
          oauth_state_hash?: string | null
          owner_telegram_user_id: number
          provider?: string
          studio_id: string
          token_expires_at?: string | null
          updated_at?: string
        }
        Update: {
          access_token_encrypted?: string | null
          account_email?: string | null
          connected_at?: string | null
          created_at?: string
          oauth_state_expires_at?: string | null
          oauth_state_hash?: string | null
          owner_telegram_user_id?: number
          provider?: string
          studio_id?: string
          token_expires_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_calendar_connections_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: true
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_calendar_events: {
        Row: {
          client_id: string | null
          created_at: string
          created_by_telegram_user_id: number
          duration_minutes: number | null
          event_date: string
          event_time: string | null
          event_type: string
          id: string
          name: string
          note: string
          price: number
          student_id: string | null
          studio_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          created_by_telegram_user_id: number
          duration_minutes?: number | null
          event_date: string
          event_time?: string | null
          event_type: string
          id?: string
          name: string
          note?: string
          price?: number
          student_id?: string | null
          studio_id: string
          updated_at?: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          created_by_telegram_user_id?: number
          duration_minutes?: number | null
          event_date?: string
          event_time?: string | null
          event_type?: string
          id?: string
          name?: string
          note?: string
          price?: number
          student_id?: string | null
          studio_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_calendar_events_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_calendar_events_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "tm_students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_calendar_events_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_client_gallery: {
        Row: {
          caption: string
          client_id: string | null
          created_at: string
          file_path: string
          id: string
          mime_type: string
          studio_id: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          client_id?: string | null
          created_at?: string
          file_path: string
          id?: string
          mime_type: string
          studio_id: string
        }
        Update: {
          caption?: string
          client_id?: string | null
          created_at?: string
          file_path?: string
          id?: string
          mime_type?: string
          studio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_client_gallery_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_client_gallery_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_client_link_tokens: {
        Row: {
          client_id: string | null
          created_at: string
          created_by_telegram_user_id: number
          expires_at: string
          id: string
          redeemed_by_telegram_user_id: number | null
          studio_id: string
          token_hash: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          created_by_telegram_user_id: number
          expires_at: string
          id?: string
          redeemed_by_telegram_user_id?: number | null
          studio_id: string
          token_hash: string
          used_at?: string | null
        }
        Update: {
          client_id?: string | null
          created_at?: string
          created_by_telegram_user_id?: number
          expires_at?: string
          id?: string
          redeemed_by_telegram_user_id?: number | null
          studio_id?: string
          token_hash?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tm_client_link_tokens_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_client_link_tokens_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_client_message_queue: {
        Row: {
          attempt_count: number
          channel: string | null
          client_id: string | null
          created_at: string
          id: string
          idempotency_key: string | null
          last_error: string | null
          message_text: string | null
          message_type: string
          scheduled_at: string
          sent_at: string | null
          status: string
          studio_id: string
          target_id: string
          target_type: string
          telegram_user_id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          channel?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          last_error?: string | null
          message_text?: string | null
          message_type: string
          scheduled_at: string
          sent_at?: string | null
          status?: string
          studio_id: string
          target_id: string
          target_type: string
          telegram_user_id: number
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          channel?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          idempotency_key?: string | null
          last_error?: string | null
          message_text?: string | null
          message_type?: string
          scheduled_at?: string
          sent_at?: string | null
          status?: string
          studio_id?: string
          target_id?: string
          target_type?: string
          telegram_user_id?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_client_message_queue_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_client_message_queue_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_client_references: {
        Row: {
          client_id: string | null
          comment: string
          created_at: string
          file_path: string
          id: string
          mime_type: string
          studio_id: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          comment?: string
          created_at?: string
          file_path: string
          id?: string
          mime_type: string
          studio_id: string
        }
        Update: {
          client_id?: string | null
          comment?: string
          created_at?: string
          file_path?: string
          id?: string
          mime_type?: string
          studio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_client_references_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_client_references_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_clients: {
        Row: {
          birthday: string | null
          blacklist_reason: string | null
          blacklisted_at: string | null
          created_at: string
          description: string
          full_name: string
          id: string
          instagram_link: string | null
          is_blacklisted: boolean
          last_seen_at: string | null
          notification_consent_at: string | null
          notification_consent_source: string | null
          notifications_enabled: boolean
          other_links: NonNullable<Json>
          phone: string | null
          preferred_notification_channel: string
          referral_code: string | null
          return_reminders_enabled: boolean
          review_requests_enabled: boolean
          source: string | null
          studio_id: string
          telegram_link: string | null
          telegram_user_id: number | null
          threads_link: string | null
          updated_at: string
          user_id: string | null
          vk_link: string | null
          vk_user_id: number | null
          website_link: string | null
        }
        ComputedFields: never
        Insert: {
          birthday?: string | null
          blacklist_reason?: string | null
          blacklisted_at?: string | null
          created_at?: string
          description?: string
          full_name: string
          id?: string
          instagram_link?: string | null
          is_blacklisted?: boolean
          last_seen_at?: string | null
          notification_consent_at?: string | null
          notification_consent_source?: string | null
          notifications_enabled?: boolean
          other_links?: NonNullable<Json>
          phone?: string | null
          preferred_notification_channel?: string
          referral_code?: string | null
          return_reminders_enabled?: boolean
          review_requests_enabled?: boolean
          source?: string | null
          studio_id: string
          telegram_link?: string | null
          telegram_user_id?: number | null
          threads_link?: string | null
          updated_at?: string
          user_id?: string | null
          vk_link?: string | null
          vk_user_id?: number | null
          website_link?: string | null
        }
        Update: {
          birthday?: string | null
          blacklist_reason?: string | null
          blacklisted_at?: string | null
          created_at?: string
          description?: string
          full_name?: string
          id?: string
          instagram_link?: string | null
          is_blacklisted?: boolean
          last_seen_at?: string | null
          notification_consent_at?: string | null
          notification_consent_source?: string | null
          notifications_enabled?: boolean
          other_links?: NonNullable<Json>
          phone?: string | null
          preferred_notification_channel?: string
          referral_code?: string | null
          return_reminders_enabled?: boolean
          review_requests_enabled?: boolean
          source?: string | null
          studio_id?: string
          telegram_link?: string | null
          telegram_user_id?: number | null
          threads_link?: string | null
          updated_at?: string
          user_id?: string | null
          vk_link?: string | null
          vk_user_id?: number | null
          website_link?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tm_clients_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_finance_installment_payments: {
        Row: {
          amount_due: number
          amount_paid: number
          created_at: string
          due_date: string
          id: string
          installment_number: number
          paid_at: string | null
          plan_id: string
          status: string
          studio_id: string
        }
        ComputedFields: never
        Insert: {
          amount_due: number
          amount_paid?: number
          created_at?: string
          due_date: string
          id?: string
          installment_number: number
          paid_at?: string | null
          plan_id: string
          status?: string
          studio_id: string
        }
        Update: {
          amount_due?: number
          amount_paid?: number
          created_at?: string
          due_date?: string
          id?: string
          installment_number?: number
          paid_at?: string | null
          plan_id?: string
          status?: string
          studio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_finance_installment_payments_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "tm_finance_installment_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_finance_installment_payments_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_finance_installment_plans: {
        Row: {
          client_id: string | null
          created_at: string
          down_payment: number
          frequency: string
          id: string
          installments_count: number
          notes: string | null
          start_date: string
          status: string
          studio_id: string
          title: string
          total_amount: number
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          down_payment?: number
          frequency: string
          id?: string
          installments_count: number
          notes?: string | null
          start_date: string
          status?: string
          studio_id: string
          title: string
          total_amount: number
        }
        Update: {
          client_id?: string | null
          created_at?: string
          down_payment?: number
          frequency?: string
          id?: string
          installments_count?: number
          notes?: string | null
          start_date?: string
          status?: string
          studio_id?: string
          title?: string
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "tm_finance_installment_plans_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_finance_installment_plans_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_finance_transactions: {
        Row: {
          amount: number
          appointment_id: string | null
          calendar_event_id: string | null
          category: string
          client_id: string | null
          created_at: string
          description: string | null
          id: string
          marketing_channel: string | null
          payment_method: string | null
          studio_id: string
          transaction_date: string
          transaction_type: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          appointment_id?: string | null
          calendar_event_id?: string | null
          category?: string
          client_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          marketing_channel?: string | null
          payment_method?: string | null
          studio_id: string
          transaction_date?: string
          transaction_type: string
        }
        Update: {
          amount?: number
          appointment_id?: string | null
          calendar_event_id?: string | null
          category?: string
          client_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          marketing_channel?: string | null
          payment_method?: string | null
          studio_id?: string
          transaction_date?: string
          transaction_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_finance_transactions_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "tm_appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_finance_transactions_calendar_event_id_fkey"
            columns: ["calendar_event_id"]
            isOneToOne: false
            referencedRelation: "tm_calendar_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_finance_transactions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_finance_transactions_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_inventory_items: {
        Row: {
          category: string
          created_at: string
          id: string
          min_quantity: number
          name: string
          quantity: number
          studio_id: string
          unit: string
          unit_cost: number
          updated_at: string
          usage_per_session: number
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          id?: string
          min_quantity?: number
          name: string
          quantity?: number
          studio_id: string
          unit?: string
          unit_cost?: number
          updated_at?: string
          usage_per_session?: number
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          min_quantity?: number
          name?: string
          quantity?: number
          studio_id?: string
          unit?: string
          unit_cost?: number
          updated_at?: string
          usage_per_session?: number
        }
        Relationships: [
          {
            foreignKeyName: "tm_inventory_items_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_inventory_movements: {
        Row: {
          appointment_id: string | null
          created_at: string
          created_by_telegram_user_id: number
          id: string
          item_id: string
          movement_type: string
          quantity: number
          reason: string
          studio_id: string
          unit_cost: number | null
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          created_at?: string
          created_by_telegram_user_id: number
          id?: string
          item_id: string
          movement_type: string
          quantity: number
          reason?: string
          studio_id: string
          unit_cost?: number | null
        }
        Update: {
          appointment_id?: string | null
          created_at?: string
          created_by_telegram_user_id?: number
          id?: string
          item_id?: string
          movement_type?: string
          quantity?: number
          reason?: string
          studio_id?: string
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tm_inventory_movements_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "tm_appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_inventory_movements_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "tm_inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_inventory_movements_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_inventory_session_runs: {
        Row: {
          appointment_id: string
          created_at: string
          created_by_telegram_user_id: number
          id: string
          items_count: number
          studio_id: string
          total_cost: number
        }
        ComputedFields: never
        Insert: {
          appointment_id: string
          created_at?: string
          created_by_telegram_user_id: number
          id?: string
          items_count?: number
          studio_id: string
          total_cost?: number
        }
        Update: {
          appointment_id?: string
          created_at?: string
          created_by_telegram_user_id?: number
          id?: string
          items_count?: number
          studio_id?: string
          total_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "tm_inventory_session_runs_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: true
            referencedRelation: "tm_appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_inventory_session_runs_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_inventory_session_usage: {
        Row: {
          appointment_id: string
          created_at: string
          id: string
          item_id: string
          item_name: string
          quantity: number
          run_id: string
          studio_id: string
          total_cost: number
          unit: string
          unit_cost: number
        }
        ComputedFields: never
        Insert: {
          appointment_id: string
          created_at?: string
          id?: string
          item_id: string
          item_name: string
          quantity: number
          run_id: string
          studio_id: string
          total_cost?: number
          unit: string
          unit_cost?: number
        }
        Update: {
          appointment_id?: string
          created_at?: string
          id?: string
          item_id?: string
          item_name?: string
          quantity?: number
          run_id?: string
          studio_id?: string
          total_cost?: number
          unit?: string
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "tm_inventory_session_usage_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "tm_appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_inventory_session_usage_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "tm_inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_inventory_session_usage_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "tm_inventory_session_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_inventory_session_usage_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_master_friendships: {
        Row: {
          created_at: string
          id: string
          requested_by_studio_id: string
          status: string
          studio_high_id: string
          studio_low_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          requested_by_studio_id: string
          status?: string
          studio_high_id: string
          studio_low_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          requested_by_studio_id?: string
          status?: string
          studio_high_id?: string
          studio_low_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_master_friendships_requested_by_studio_id_fkey"
            columns: ["requested_by_studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_master_friendships_studio_high_id_fkey"
            columns: ["studio_high_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_master_friendships_studio_low_id_fkey"
            columns: ["studio_low_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_master_messages: {
        Row: {
          body: string
          created_at: string
          friendship_id: string
          id: string
          read_at: string | null
          recipient_studio_id: string
          sender_studio_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          friendship_id: string
          id?: string
          read_at?: string | null
          recipient_studio_id: string
          sender_studio_id: string
        }
        Update: {
          body?: string
          created_at?: string
          friendship_id?: string
          id?: string
          read_at?: string | null
          recipient_studio_id?: string
          sender_studio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_master_messages_friendship_id_fkey"
            columns: ["friendship_id"]
            isOneToOne: false
            referencedRelation: "tm_master_friendships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_master_messages_recipient_studio_id_fkey"
            columns: ["recipient_studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_master_messages_sender_studio_id_fkey"
            columns: ["sender_studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_notification_attempts: {
        Row: {
          attempt_number: number
          attempted_at: string
          channel: string
          client_id: string | null
          error_code: string | null
          error_message: string | null
          id: string
          notification_log_id: string | null
          provider_message_id: string | null
          queue_id: string | null
          recipient_id: string | null
          status: string
          studio_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_number?: number
          attempted_at?: string
          channel: string
          client_id?: string | null
          error_code?: string | null
          error_message?: string | null
          id?: string
          notification_log_id?: string | null
          provider_message_id?: string | null
          queue_id?: string | null
          recipient_id?: string | null
          status: string
          studio_id: string
        }
        Update: {
          attempt_number?: number
          attempted_at?: string
          channel?: string
          client_id?: string | null
          error_code?: string | null
          error_message?: string | null
          id?: string
          notification_log_id?: string | null
          provider_message_id?: string | null
          queue_id?: string | null
          recipient_id?: string | null
          status?: string
          studio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_notification_attempts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_notification_attempts_notification_log_id_fkey"
            columns: ["notification_log_id"]
            isOneToOne: false
            referencedRelation: "tm_notification_log"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_notification_attempts_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "tm_client_message_queue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_notification_attempts_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_notification_log: {
        Row: {
          appointment_id: string | null
          channel: string
          client_id: string | null
          created_at: string
          error_code: string | null
          error_message: string | null
          event_type: string
          id: string
          idempotency_key: string | null
          message_text: string | null
          provider_message_id: string | null
          recipient_id: string | null
          status: string
          studio_id: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          channel: string
          client_id?: string | null
          created_at?: string
          error_code?: string | null
          error_message?: string | null
          event_type: string
          id?: string
          idempotency_key?: string | null
          message_text?: string | null
          provider_message_id?: string | null
          recipient_id?: string | null
          status: string
          studio_id: string
        }
        Update: {
          appointment_id?: string | null
          channel?: string
          client_id?: string | null
          created_at?: string
          error_code?: string | null
          error_message?: string | null
          event_type?: string
          id?: string
          idempotency_key?: string | null
          message_text?: string | null
          provider_message_id?: string | null
          recipient_id?: string | null
          status?: string
          studio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_notification_log_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "tm_appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_notification_log_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_notification_log_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_project_history: {
        Row: {
          created_at: string
          details: NonNullable<Json>
          event_date: string
          event_type: string
          file_path: string | null
          id: string
          mime_type: string | null
          notes: string
          project_id: string
          studio_id: string
          title: string
          updated_at: string
          visible_to_client: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: NonNullable<Json>
          event_date?: string
          event_type: string
          file_path?: string | null
          id?: string
          mime_type?: string | null
          notes?: string
          project_id: string
          studio_id: string
          title?: string
          updated_at?: string
          visible_to_client?: boolean
        }
        Update: {
          created_at?: string
          details?: NonNullable<Json>
          event_date?: string
          event_type?: string
          file_path?: string | null
          id?: string
          mime_type?: string | null
          notes?: string
          project_id?: string
          studio_id?: string
          title?: string
          updated_at?: string
          visible_to_client?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "tm_project_history_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "tm_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_project_history_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_project_sessions: {
        Row: {
          completed: boolean
          created_at: string
          id: string
          project_id: string
          session_number: number
          studio_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          created_at?: string
          id?: string
          project_id: string
          session_number: number
          studio_id: string
          updated_at?: string
        }
        Update: {
          completed?: boolean
          created_at?: string
          id?: string
          project_id?: string
          session_number?: number
          studio_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_project_sessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "tm_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_project_sessions_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_projects: {
        Row: {
          body_placement: string
          client_id: string | null
          completion_percent: number
          created_at: string
          description: string
          dimensions: string
          healing_notes: string
          healing_stage: string
          id: string
          images: NonNullable<Json>
          price: number | null
          status: string
          studio_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body_placement?: string
          client_id?: string | null
          completion_percent?: number
          created_at?: string
          description?: string
          dimensions?: string
          healing_notes?: string
          healing_stage?: string
          id?: string
          images?: NonNullable<Json>
          price?: number | null
          status?: string
          studio_id: string
          title: string
          updated_at?: string
        }
        Update: {
          body_placement?: string
          client_id?: string | null
          completion_percent?: number
          created_at?: string
          description?: string
          dimensions?: string
          healing_notes?: string
          healing_stage?: string
          id?: string
          images?: NonNullable<Json>
          price?: number | null
          status?: string
          studio_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_projects_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_projects_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_referral_transactions: {
        Row: {
          amount: number
          client_id: string | null
          created_at: string
          id: string
          note: string | null
          studio_id: string
          transaction_type: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          client_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          studio_id: string
          transaction_type?: string
        }
        Update: {
          amount?: number
          client_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          studio_id?: string
          transaction_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_referral_transactions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_referral_transactions_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_referral_visits: {
        Row: {
          created_at: string
          id: string
          referred_name: string | null
          referred_telegram_user_id: number
          referred_username: string | null
          referrer_client_id: string | null
          studio_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          referred_name?: string | null
          referred_telegram_user_id: number
          referred_username?: string | null
          referrer_client_id?: string | null
          studio_id: string
        }
        Update: {
          created_at?: string
          id?: string
          referred_name?: string | null
          referred_telegram_user_id?: number
          referred_username?: string | null
          referrer_client_id?: string | null
          studio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_referral_visits_referrer_client_id_fkey"
            columns: ["referrer_client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_referral_visits_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_referrals: {
        Row: {
          created_at: string
          earned_at: string | null
          id: string
          redeemed_at: string | null
          referred_appointment_id: string | null
          referred_client_id: string | null
          referred_telegram_user_id: number
          referrer_client_id: string | null
          referrer_telegram_user_id: number
          reward_amount: number
          reward_appointment_id: string | null
          status: string
          studio_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          earned_at?: string | null
          id?: string
          redeemed_at?: string | null
          referred_appointment_id?: string | null
          referred_client_id?: string | null
          referred_telegram_user_id: number
          referrer_client_id?: string | null
          referrer_telegram_user_id: number
          reward_amount?: number
          reward_appointment_id?: string | null
          status?: string
          studio_id: string
        }
        Update: {
          created_at?: string
          earned_at?: string | null
          id?: string
          redeemed_at?: string | null
          referred_appointment_id?: string | null
          referred_client_id?: string | null
          referred_telegram_user_id?: number
          referrer_client_id?: string | null
          referrer_telegram_user_id?: number
          reward_amount?: number
          reward_appointment_id?: string | null
          status?: string
          studio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_referrals_referred_appointment_id_fkey"
            columns: ["referred_appointment_id"]
            isOneToOne: false
            referencedRelation: "tm_appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_referrals_referred_client_id_fkey"
            columns: ["referred_client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_referrals_referrer_client_id_fkey"
            columns: ["referrer_client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_referrals_reward_appointment_id_fkey"
            columns: ["reward_appointment_id"]
            isOneToOne: false
            referencedRelation: "tm_appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_referrals_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_social_connections: {
        Row: {
          account_name: string | null
          connected_at: string | null
          created_at: string
          external_account_id: string | null
          granted_scopes: string[]
          id: string
          last_checked_at: string | null
          last_error: string | null
          provider: string
          status: string
          studio_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          connected_at?: string | null
          created_at?: string
          external_account_id?: string | null
          granted_scopes?: string[]
          id?: string
          last_checked_at?: string | null
          last_error?: string | null
          provider: string
          status?: string
          studio_id: string
          updated_at?: string
        }
        Update: {
          account_name?: string | null
          connected_at?: string | null
          created_at?: string
          external_account_id?: string | null
          granted_scopes?: string[]
          id?: string
          last_checked_at?: string | null
          last_error?: string | null
          provider?: string
          status?: string
          studio_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_social_connections_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_student_assignments: {
        Row: {
          attachment_url: string | null
          created_at: string
          description: string
          due_date: string | null
          id: string
          module_key: string | null
          status: string
          student_id: string
          studio_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachment_url?: string | null
          created_at?: string
          description?: string
          due_date?: string | null
          id?: string
          module_key?: string | null
          status?: string
          student_id: string
          studio_id: string
          title: string
          updated_at?: string
        }
        Update: {
          attachment_url?: string | null
          created_at?: string
          description?: string
          due_date?: string | null
          id?: string
          module_key?: string | null
          status?: string
          student_id?: string
          studio_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_student_assignments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "tm_students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_student_assignments_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_student_certificates: {
        Row: {
          created_at: string
          file_name: string
          file_size: number
          id: string
          issued_at: string | null
          mime_type: string
          object_path: string
          student_id: string
          studio_id: string
          title: string
          updated_at: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_size: number
          id?: string
          issued_at?: string | null
          mime_type: string
          object_path: string
          student_id: string
          studio_id: string
          title?: string
          updated_at?: string
          uploaded_by: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_size?: number
          id?: string
          issued_at?: string | null
          mime_type?: string
          object_path?: string
          student_id?: string
          studio_id?: string
          title?: string
          updated_at?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_student_certificates_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "tm_students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_student_certificates_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_student_lessons: {
        Row: {
          created_at: string
          duration_minutes: number
          id: string
          lesson_date: string
          notes: string
          start_time: string
          status: string
          student_confirmation_status: string
          student_confirmed_at: string | null
          student_id: string
          studio_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_minutes?: number
          id?: string
          lesson_date: string
          notes?: string
          start_time: string
          status?: string
          student_confirmation_status?: string
          student_confirmed_at?: string | null
          student_id: string
          studio_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          duration_minutes?: number
          id?: string
          lesson_date?: string
          notes?: string
          start_time?: string
          status?: string
          student_confirmation_status?: string
          student_confirmed_at?: string | null
          student_id?: string
          studio_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_student_lessons_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "tm_students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_student_lessons_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_student_module_access: {
        Row: {
          id: string
          module_key: string
          student_id: string
          studio_id: string
          unlocked_at: string
          unlocked_by: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          module_key: string
          student_id: string
          studio_id: string
          unlocked_at?: string
          unlocked_by?: string
        }
        Update: {
          id?: string
          module_key?: string
          student_id?: string
          studio_id?: string
          unlocked_at?: string
          unlocked_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_student_module_access_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "tm_students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_student_module_access_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_student_submissions: {
        Row: {
          assignment_id: string
          attachment_url: string | null
          grade: string | null
          id: string
          message: string
          reviewed_at: string | null
          student_id: string
          submitted_at: string
          teacher_feedback: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          attachment_url?: string | null
          grade?: string | null
          id?: string
          message?: string
          reviewed_at?: string | null
          student_id: string
          submitted_at?: string
          teacher_feedback?: string
        }
        Update: {
          assignment_id?: string
          attachment_url?: string | null
          grade?: string | null
          id?: string
          message?: string
          reviewed_at?: string | null
          student_id?: string
          submitted_at?: string
          teacher_feedback?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_student_submissions_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "tm_student_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_student_submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "tm_students"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_students: {
        Row: {
          created_at: string
          date_of_birth: string | null
          full_name: string
          id: string
          invite_code: string
          notes: string
          phone: string | null
          status: string
          studio_id: string
          telegram_user_id: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_of_birth?: string | null
          full_name: string
          id?: string
          invite_code?: string
          notes?: string
          phone?: string | null
          status?: string
          studio_id: string
          telegram_user_id?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          date_of_birth?: string | null
          full_name?: string
          id?: string
          invite_code?: string
          notes?: string
          phone?: string | null
          status?: string
          studio_id?: string
          telegram_user_id?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_students_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_studios: {
        Row: {
          artist_name: string
          city: string
          created_at: string
          deposit_amount: number | null
          deposit_details: string | null
          deposit_method: string | null
          deposit_recipient: string | null
          id: string
          owner_telegram_user_id: number | null
          owner_user_id: string | null
          public_booking_enabled: boolean
          review_url: string | null
          slug: string | null
          studio_name: string
          timezone: string
        }
        ComputedFields: never
        Insert: {
          artist_name?: string
          city?: string
          created_at?: string
          deposit_amount?: number | null
          deposit_details?: string | null
          deposit_method?: string | null
          deposit_recipient?: string | null
          id?: string
          owner_telegram_user_id?: number | null
          owner_user_id?: string | null
          public_booking_enabled?: boolean
          review_url?: string | null
          slug?: string | null
          studio_name?: string
          timezone?: string
        }
        Update: {
          artist_name?: string
          city?: string
          created_at?: string
          deposit_amount?: number | null
          deposit_details?: string | null
          deposit_method?: string | null
          deposit_recipient?: string | null
          id?: string
          owner_telegram_user_id?: number | null
          owner_user_id?: string | null
          public_booking_enabled?: boolean
          review_url?: string | null
          slug?: string | null
          studio_name?: string
          timezone?: string
        }
        Relationships: []
      }
      tm_sync_config: {
        Row: {
          created_at: string
          origin_id: string
          singleton: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          origin_id?: string
          singleton?: boolean
        }
        Update: {
          created_at?: string
          origin_id?: string
          singleton?: boolean
        }
        Relationships: []
      }
      tm_sync_outbox: {
        Row: {
          delivered_at: string | null
          event_at: string
          id: number
          operation: string
          origin_id: string
          pk: NonNullable<Json>
          row_data: Json | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          delivered_at?: string | null
          event_at?: string
          id?: never
          operation: string
          origin_id: string
          pk: NonNullable<Json>
          row_data?: Json | null
          table_name: string
        }
        Update: {
          delivered_at?: string | null
          event_at?: string
          id?: never
          operation?: string
          origin_id?: string
          pk?: NonNullable<Json>
          row_data?: Json | null
          table_name?: string
        }
        Relationships: []
      }
      tm_sync_versions: {
        Row: {
          event_at: string
          origin_id: string
          pk: NonNullable<Json>
          table_name: string
        }
        ComputedFields: never
        Insert: {
          event_at: string
          origin_id: string
          pk: NonNullable<Json>
          table_name: string
        }
        Update: {
          event_at?: string
          origin_id?: string
          pk?: NonNullable<Json>
          table_name?: string
        }
        Relationships: []
      }
      tm_task_reminder_guard: {
        Row: {
          created_at: string
          id: boolean
          secret_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: boolean
          secret_hash: string
        }
        Update: {
          created_at?: string
          id?: boolean
          secret_hash?: string
        }
        Relationships: []
      }
      tm_tasks: {
        Row: {
          appointment_id: string | null
          client_id: string | null
          completed_at: string | null
          created_at: string
          created_by_telegram_user_id: number
          description: string
          due_date: string | null
          due_time: string | null
          id: string
          priority: string
          reminder_claimed_at: string | null
          reminder_sent_at: string | null
          status: string
          studio_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          client_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by_telegram_user_id: number
          description?: string
          due_date?: string | null
          due_time?: string | null
          id?: string
          priority?: string
          reminder_claimed_at?: string | null
          reminder_sent_at?: string | null
          status?: string
          studio_id: string
          title: string
          updated_at?: string
        }
        Update: {
          appointment_id?: string | null
          client_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by_telegram_user_id?: number
          description?: string
          due_date?: string | null
          due_time?: string | null
          id?: string
          priority?: string
          reminder_claimed_at?: string | null
          reminder_sent_at?: string | null
          status?: string
          studio_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tm_tasks_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "tm_appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_tasks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "tm_clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_tasks_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_user_profiles: {
        Row: {
          created_at: string
          date_of_birth: string | null
          first_name: string | null
          full_name: string | null
          last_name: string | null
          phone: string | null
          preferred_studio_id: string | null
          referral_code: string | null
          telegram_user_id: number
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_of_birth?: string | null
          first_name?: string | null
          full_name?: string | null
          last_name?: string | null
          phone?: string | null
          preferred_studio_id?: string | null
          referral_code?: string | null
          telegram_user_id: number
          updated_at?: string
          username?: string | null
        }
        Update: {
          created_at?: string
          date_of_birth?: string | null
          first_name?: string | null
          full_name?: string | null
          last_name?: string | null
          phone?: string | null
          preferred_studio_id?: string | null
          referral_code?: string | null
          telegram_user_id?: number
          updated_at?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tm_user_profiles_preferred_studio_id_fkey"
            columns: ["preferred_studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
      tm_user_roles: {
        Row: {
          created_at: string
          id: string
          role: string
          studio_id: string | null
          telegram_user_id: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: string
          studio_id?: string | null
          telegram_user_id: number
        }
        Update: {
          created_at?: string
          id?: string
          role?: string
          studio_id?: string | null
          telegram_user_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "tm_user_roles_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tm_user_roles_telegram_user_id_fkey"
            columns: ["telegram_user_id"]
            isOneToOne: false
            referencedRelation: "tm_user_profiles"
            referencedColumns: ["telegram_user_id"]
          },
        ]
      }
      tm_visit_reminder_log: {
        Row: {
          id: string
          offset_minutes: number
          recipient_role: string
          recipient_telegram_user_id: number
          sent_at: string
          target_id: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          offset_minutes: number
          recipient_role: string
          recipient_telegram_user_id: number
          sent_at?: string
          target_id: string
          target_type: string
        }
        Update: {
          id?: string
          offset_minutes?: number
          recipient_role?: string
          recipient_telegram_user_id?: number
          sent_at?: string
          target_id?: string
          target_type?: string
        }
        Relationships: []
      }
      tm_vk_membership_events: {
        Row: {
          community_id: string
          created_at: string
          event_at: string
          event_id: string | null
          event_type: string
          first_name: string | null
          id: string
          join_type: string | null
          last_name: string | null
          profile_url: string | null
          raw_event: NonNullable<Json>
          studio_id: string
          vk_user_id: number
        }
        ComputedFields: never
        Insert: {
          community_id: string
          created_at?: string
          event_at?: string
          event_id?: string | null
          event_type: string
          first_name?: string | null
          id?: string
          join_type?: string | null
          last_name?: string | null
          profile_url?: string | null
          raw_event?: NonNullable<Json>
          studio_id: string
          vk_user_id: number
        }
        Update: {
          community_id?: string
          created_at?: string
          event_at?: string
          event_id?: string | null
          event_type?: string
          first_name?: string | null
          id?: string
          join_type?: string | null
          last_name?: string | null
          profile_url?: string | null
          raw_event?: NonNullable<Json>
          studio_id?: string
          vk_user_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "tm_vk_membership_events_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      tm_sales_funnel_overview: {
        Row: {
          active_30d: number | null
          actual_revenue: number | null
          expected_revenue: number | null
          funnel_stage: string | null
          lead_count: number | null
          lead_status: string | null
          master_takeovers: number | null
          scheduled_followups: number | null
          studio_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "tm_ai_leads_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "tm_studios"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      tm_apply_sync_event: {
        Args: {
          p_event_at: string
          p_operation: string
          p_origin_id: string
          p_pk: Json
          p_row_data?: Json
          p_table_name: string
        }
        Returns: boolean
      }
      tm_consume_inventory_for_appointment: {
        Args: {
          p_appointment_id: string
          p_created_by_telegram_user_id: number
          p_studio_id: string
          p_usage?: Json
        }
        Returns: Json
      }
      tm_redeem_referral_balance: {
        Args: { p_amount: number; p_client_id: string; p_studio_id: string }
        Returns: Json
      }
      tm_update_ai_lead_stage: {
        Args: {
          p_followup_consent?: boolean
          p_lead_id: string
          p_lost_reason?: string
          p_next_action?: string
          p_next_action_at?: string
          p_note?: string
          p_stage: string
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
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
  private: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
