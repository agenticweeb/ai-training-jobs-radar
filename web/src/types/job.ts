export type UserJobStatus = "new" | "applied" | "saved" | "hidden";

export interface Job {
  id: string;
  fingerprint: string;
  platform_id: string;
  external_id: string;
  title: string;
  company: string;
  apply_url: string;
  location_raw: string | null;
  countries: string[];
  is_worldwide: boolean;
  is_remote: boolean;
  pay_raw: string | null;
  pay_min_usd: number | null;
  pay_max_usd: number | null;
  category: string;
  tags: string[];
  description_snippet: string | null;
  source_posted_at: string | null;
  first_seen_at: string;
  last_seen_at: string;
  missed_scrapes: number;
  is_active: boolean;
  alert_sent: boolean;
  user_status: UserJobStatus;
  user_notes: string | null;
  updated_at: string;
}

export interface PlatformHealth {
  id: string;
  name: string;
  ats_type: string;
  board_url: string;
  is_enabled: boolean;
  consecutive_failures: number;
  last_success_at: string | null;
  latest_run?: {
    status: "success" | "failed" | "partial";
    jobs_found: number;
    jobs_new: number;
    duration_ms: number | null;
    error_message: string | null;
    created_at: string;
  } | null;
}

export interface JobFilters {
  country: string;
  category: string;
  minPay: number;
  hideActioned: boolean;
  showSavedOnly: boolean;
  platform: string;
  search: string;
}
