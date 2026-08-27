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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      audio_guides: {
        Row: {
          conversation_id: string | null
          created_at: string
          duration_seconds: number | null
          id: string
          language: string
          scheme_id: string | null
          scheme_name: string | null
          script: string
          script_hash: string
          status: string
          storage_path: string | null
          template_version: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          conversation_id?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          language: string
          scheme_id?: string | null
          scheme_name?: string | null
          script: string
          script_hash: string
          status?: string
          storage_path?: string | null
          template_version?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          conversation_id?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          language?: string
          scheme_id?: string | null
          scheme_name?: string | null
          script?: string
          script_hash?: string
          status?: string
          storage_path?: string | null
          template_version?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audio_guides_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audio_guides_scheme_id_fkey"
            columns: ["scheme_id"]
            isOneToOne: false
            referencedRelation: "schemes"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          graph_state: Json
          id: string
          language: string
          status: string
          template_version: string | null
          title: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          graph_state?: Json
          id?: string
          language?: string
          status?: string
          template_version?: string | null
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          graph_state?: Json
          id?: string
          language?: string
          status?: string
          template_version?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      delivery_logs: {
        Row: {
          audio_guide_id: string | null
          channel: string
          created_at: string
          delivery_key: string | null
          destination: string | null
          error: string | null
          id: string
          parts_sent: string[]
          provider_message_id: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          audio_guide_id?: string | null
          channel?: string
          created_at?: string
          delivery_key?: string | null
          destination?: string | null
          error?: string | null
          id?: string
          parts_sent?: string[]
          provider_message_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          audio_guide_id?: string | null
          channel?: string
          created_at?: string
          delivery_key?: string | null
          destination?: string | null
          error?: string | null
          id?: string
          parts_sent?: string[]
          provider_message_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_logs_audio_guide_id_fkey"
            columns: ["audio_guide_id"]
            isOneToOne: false
            referencedRelation: "audio_guides"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          audio_path: string | null
          content: string
          conversation_id: string
          created_at: string
          id: string
          language: string | null
          metadata: Json
          role: string
          user_id: string
        }
        Insert: {
          audio_path?: string | null
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          language?: string | null
          metadata?: Json
          role: string
          user_id: string
        }
        Update: {
          audio_path?: string | null
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          language?: string | null
          metadata?: Json
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_otps: {
        Row: {
          attempts: number
          code_hash: string
          consumed: boolean
          created_at: string
          expires_at: string
          id: string
          phone: string
        }
        Insert: {
          attempts?: number
          code_hash: string
          consumed?: boolean
          created_at?: string
          expires_at: string
          id?: string
          phone: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed?: boolean
          created_at?: string
          expires_at?: string
          id?: string
          phone?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          age: number | null
          annual_income: number | null
          created_at: string
          district: string | null
          education_level: string | null
          extra: Json
          family_size: number | null
          full_name: string | null
          gender: string | null
          id: string
          land_size_acres: number | null
          occupation: string | null
          preferred_language: string
          social_category: string | null
          state: string | null
          telegram_chat_id: string | null
          telegram_link_code: string | null
          updated_at: string
          whatsapp_number: string | null
        }
        Insert: {
          age?: number | null
          annual_income?: number | null
          created_at?: string
          district?: string | null
          education_level?: string | null
          extra?: Json
          family_size?: number | null
          full_name?: string | null
          gender?: string | null
          id: string
          land_size_acres?: number | null
          occupation?: string | null
          preferred_language?: string
          social_category?: string | null
          state?: string | null
          telegram_chat_id?: string | null
          telegram_link_code?: string | null
          updated_at?: string
          whatsapp_number?: string | null
        }
        Update: {
          age?: number | null
          annual_income?: number | null
          created_at?: string
          district?: string | null
          education_level?: string | null
          extra?: Json
          family_size?: number | null
          full_name?: string | null
          gender?: string | null
          id?: string
          land_size_acres?: number | null
          occupation?: string | null
          preferred_language?: string
          social_category?: string | null
          state?: string | null
          telegram_chat_id?: string | null
          telegram_link_code?: string | null
          updated_at?: string
          whatsapp_number?: string | null
        }
        Relationships: []
      }
      scheme_embeddings: {
        Row: {
          chunk_index: number
          content: string
          created_at: string
          embedding: string
          id: string
          model_version: string
          scheme_id: string
        }
        Insert: {
          chunk_index?: number
          content: string
          created_at?: string
          embedding: string
          id?: string
          model_version?: string
          scheme_id: string
        }
        Update: {
          chunk_index?: number
          content?: string
          created_at?: string
          embedding?: string
          id?: string
          model_version?: string
          scheme_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheme_embeddings_scheme_id_fkey"
            columns: ["scheme_id"]
            isOneToOne: false
            referencedRelation: "schemes"
            referencedColumns: ["id"]
          },
        ]
      }
      scheme_ingestion_runs: {
        Row: {
          created_at: string
          embedded_count: number
          error: string | null
          fetched_count: number
          finished_at: string | null
          id: string
          inserted_count: number
          skipped_count: number
          source: string
          started_at: string
          status: string
          triggered_by: string | null
          updated_count: number
        }
        Insert: {
          created_at?: string
          embedded_count?: number
          error?: string | null
          fetched_count?: number
          finished_at?: string | null
          id?: string
          inserted_count?: number
          skipped_count?: number
          source?: string
          started_at?: string
          status?: string
          triggered_by?: string | null
          updated_count?: number
        }
        Update: {
          created_at?: string
          embedded_count?: number
          error?: string | null
          fetched_count?: number
          finished_at?: string | null
          id?: string
          inserted_count?: number
          skipped_count?: number
          source?: string
          started_at?: string
          status?: string
          triggered_by?: string | null
          updated_count?: number
        }
        Relationships: []
      }
      scheme_results: {
        Row: {
          conversation_id: string | null
          created_at: string
          eligibility_status: string
          explanation: string | null
          id: string
          matched_criteria: Json
          rank: number | null
          scheme_id: string | null
          scheme_slug: string | null
          template_version: string | null
          unknown_criteria: Json
          unmet_criteria: Json
          user_id: string
        }
        Insert: {
          conversation_id?: string | null
          created_at?: string
          eligibility_status?: string
          explanation?: string | null
          id?: string
          matched_criteria?: Json
          rank?: number | null
          scheme_id?: string | null
          scheme_slug?: string | null
          template_version?: string | null
          unknown_criteria?: Json
          unmet_criteria?: Json
          user_id: string
        }
        Update: {
          conversation_id?: string | null
          created_at?: string
          eligibility_status?: string
          explanation?: string | null
          id?: string
          matched_criteria?: Json
          rank?: number | null
          scheme_id?: string | null
          scheme_slug?: string | null
          template_version?: string | null
          unknown_criteria?: Json
          unmet_criteria?: Json
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheme_results_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheme_results_scheme_id_fkey"
            columns: ["scheme_id"]
            isOneToOne: false
            referencedRelation: "schemes"
            referencedColumns: ["id"]
          },
        ]
      }
      schemes: {
        Row: {
          age_max: number | null
          age_min: number | null
          application_process: string | null
          application_url: string | null
          benefits: string | null
          category: string | null
          content_hash: string | null
          created_at: string
          description: string | null
          documents: string[]
          eligibility_text: string | null
          enrichment_attempts: number
          enrichment_error: string | null
          gender: string | null
          government_level: string | null
          id: string
          income_max: number | null
          is_seed: boolean
          is_verified: boolean
          last_verified: string | null
          ministry: string | null
          name: string
          name_local: Json
          occupations: string[]
          raw: Json
          retrieved_at: string
          slug: string
          social_categories: string[]
          source: string
          source_url: string
          states: string[]
          tags: string[]
          updated_at: string
          verification_status: string
        }
        Insert: {
          age_max?: number | null
          age_min?: number | null
          application_process?: string | null
          application_url?: string | null
          benefits?: string | null
          category?: string | null
          content_hash?: string | null
          created_at?: string
          description?: string | null
          documents?: string[]
          eligibility_text?: string | null
          enrichment_attempts?: number
          enrichment_error?: string | null
          gender?: string | null
          government_level?: string | null
          id?: string
          income_max?: number | null
          is_seed?: boolean
          is_verified?: boolean
          last_verified?: string | null
          ministry?: string | null
          name: string
          name_local?: Json
          occupations?: string[]
          raw?: Json
          retrieved_at?: string
          slug: string
          social_categories?: string[]
          source?: string
          source_url: string
          states?: string[]
          tags?: string[]
          updated_at?: string
          verification_status?: string
        }
        Update: {
          age_max?: number | null
          age_min?: number | null
          application_process?: string | null
          application_url?: string | null
          benefits?: string | null
          category?: string | null
          content_hash?: string | null
          created_at?: string
          description?: string | null
          documents?: string[]
          eligibility_text?: string | null
          enrichment_attempts?: number
          enrichment_error?: string | null
          gender?: string | null
          government_level?: string | null
          id?: string
          income_max?: number | null
          is_seed?: boolean
          is_verified?: boolean
          last_verified?: string | null
          ministry?: string | null
          name?: string
          name_local?: Json
          occupations?: string[]
          raw?: Json
          retrieved_at?: string
          slug?: string
          social_categories?: string[]
          source?: string
          source_url?: string
          states?: string[]
          tags?: string[]
          updated_at?: string
          verification_status?: string
        }
        Relationships: []
      }
      service_centres: {
        Row: {
          address: string | null
          centre_type: string | null
          created_at: string
          google_maps_uri: string | null
          id: string
          latitude: number | null
          longitude: number | null
          name: string
          place_id: string | null
          raw: Json
        }
        Insert: {
          address?: string | null
          centre_type?: string | null
          created_at?: string
          google_maps_uri?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          name: string
          place_id?: string | null
          raw?: Json
        }
        Update: {
          address?: string | null
          centre_type?: string | null
          created_at?: string
          google_maps_uri?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          name?: string
          place_id?: string | null
          raw?: Json
        }
        Relationships: []
      }
      telegram_otps: {
        Row: {
          attempts: number
          chat_id: string | null
          code: string
          consumed: boolean
          created_at: string
          delivered: boolean
          expires_at: string
          id: string
          phone: string
          token: string
        }
        Insert: {
          attempts?: number
          chat_id?: string | null
          code: string
          consumed?: boolean
          created_at?: string
          delivered?: boolean
          expires_at: string
          id?: string
          phone: string
          token: string
        }
        Update: {
          attempts?: number
          chat_id?: string | null
          code?: string
          consumed?: boolean
          created_at?: string
          delivered?: boolean
          expires_at?: string
          id?: string
          phone?: string
          token?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      match_schemes: {
        Args: {
          filter_category?: string
          filter_state?: string
          match_count?: number
          query_embedding: string
        }
        Returns: {
          content: string
          scheme_id: string
          similarity: number
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin", "user"],
    },
  },
} as const
