export type UserRole = 'CITIZEN' | 'ADMIN' | 'OFFICER';

export type ComplaintStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'REJECTED'
  | 'REOPENED';

export type PriorityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface User {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  department_id?: number | null;
  department_name?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface Department {
  id: number;
  department_name: string;
  description?: string | null;
  created_at: string;
  officer_count: number;
  active_complaints_count: number;
}

export interface AIAnalysis {
  id: number;
  complaint_id: number;
  model_name: string;
  detected_category: string;
  detected_priority: PriorityLevel;
  detected_language: string;
  ai_summary: string;
  recommended_department: string;
  recommended_action: string;
  keywords: string[];
  confidence_score: number;
  analysis_status: 'COMPLETED' | 'FALLBACK' | 'FAILED' | 'PENDING';
  error_message?: string | null;
  created_at: string;
}

export interface ComplaintHistoryItem {
  id: number;
  complaint_id: number;
  previous_status?: string | null;
  new_status: string;
  updated_by?: number | null;
  updated_by_name?: string | null;
  remarks?: string | null;
  created_at: string;
}

export interface FeedbackItem {
  id: number;
  complaint_id: number;
  citizen_id: number;
  rating: number;
  comments?: string | null;
  created_at: string;
}

export interface Complaint {
  id: number;
  tracking_number: string;
  citizen_id: number;
  citizen_name?: string | null;
  title: string;
  description: string;
  category: string;
  priority: PriorityLevel;
  status: ComplaintStatus;
  location: string;
  ward_number: string;
  assigned_department_id?: number | null;
  assigned_department_name?: string | null;
  assigned_officer_id?: number | null;
  assigned_officer_name?: string | null;
  attachment_path?: string | null;
  preferred_language: string;
  resolution_notes?: string | null;
  resolution_evidence_path?: string | null;
  created_at: string;
  updated_at: string;
  resolved_at?: string | null;
  ai_analysis?: AIAnalysis | null;
  history: ComplaintHistoryItem[];
  feedback?: FeedbackItem | null;
}

export interface ComplaintListResponse {
  items: Complaint[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface NotificationListResponse {
  items: NotificationItem[];
  unread_count: number;
  total: number;
}

export interface PublicStats {
  total_complaints: number;
  resolved_complaints: number;
  departments_count: number;
  resolution_rate: number;
  avg_rating: number;
}

export interface AnalyticsOverview {
  total_complaints: number;
  pending_complaints: number;
  in_progress_complaints: number;
  resolved_complaints: number;
  rejected_complaints: number;
  high_priority_complaints: number;
  resolution_rate: number;
  avg_rating: number;
}

export interface CategoryStat {
  category: string;
  count: number;
}

export interface PriorityStat {
  priority: string;
  count: number;
}

export interface TrendPoint {
  date: string;
  submitted: number;
  resolved: number;
}

export interface DepartmentPerformanceStat {
  department_id: number;
  department_name: string;
  total_assigned: number;
  resolved_count: number;
  pending_count: number;
  resolution_rate: number;
}
