import axios from 'axios';
import type {
  AIAnalysis,
  AnalyticsOverview,
  AuthResponse,
  CategoryStat,
  Complaint,
  ComplaintHistoryItem,
  ComplaintListResponse,
  ComplaintStatus,
  Department,
  DepartmentPerformanceStat,
  FeedbackItem,
  NotificationItem,
  NotificationListResponse,
  PriorityLevel,
  PriorityStat,
  PublicStats,
  TrendPoint,
  User,
  UserRole,
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';
const TOKEN_KEY = 'civicai_access_token';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const reqUrl: string = error?.config?.url || '';
    if (
      status === 401 &&
      !reqUrl.includes('/auth/login') &&
      !reqUrl.includes('/auth/register')
    ) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new CustomEvent('civicai:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export function setStoredToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export const authApi = {
  async register(payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    confirm_password: string;
  }): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>('/auth/register', payload);
    return data;
  },

  async login(payload: { email: string; password: string }): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>('/auth/login', payload);
    return data;
  },

  async logout(): Promise<void> {
    await apiClient.post('/auth/logout');
  },

  async me(): Promise<User> {
    const { data } = await apiClient.get<User>('/auth/me');
    return data;
  },

  async updateProfile(payload: { full_name?: string; phone?: string }): Promise<User> {
    const { data } = await apiClient.patch<User>('/auth/me', payload);
    return data;
  },

  async listUsers(params?: { role?: UserRole; department_id?: number }): Promise<User[]> {
    const { data } = await apiClient.get<User[]>('/users', { params });
    return data;
  },

  async createUser(payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    role: UserRole;
    department_id?: number | null;
  }): Promise<User> {
    const { data } = await apiClient.post<User>('/users', payload);
    return data;
  },

  async updateUser(
    userId: number,
    payload: { role?: UserRole; department_id?: number | null; is_active?: boolean }
  ): Promise<User> {
    const { data } = await apiClient.patch<User>(`/users/${userId}`, payload);
    return data;
  },
};

export interface ComplaintQueryParams {
  search?: string;
  category?: string;
  priority?: PriorityLevel | '';
  status?: ComplaintStatus | '';
  department_id?: number | '';
  ward_number?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
  page_size?: number;
}

export const complaintsApi = {
  async create(formData: FormData): Promise<Complaint> {
    const { data } = await apiClient.post<Complaint>('/complaints', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  async list(params: ComplaintQueryParams = {}): Promise<ComplaintListResponse> {
    const cleanParams: Record<string, string | number> = {};
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        cleanParams[key] = val;
      }
    });
    const { data } = await apiClient.get<ComplaintListResponse>('/complaints', {
      params: cleanParams,
    });
    return data;
  },

  async getById(id: number): Promise<Complaint> {
    const { data } = await apiClient.get<Complaint>(`/complaints/${id}`);
    return data;
  },

  async update(
    id: number,
    payload: {
      status?: ComplaintStatus;
      priority?: PriorityLevel;
      category?: string;
      assigned_department_id?: number | null;
      assigned_officer_id?: number | null;
      remarks?: string;
      resolution_notes?: string;
    }
  ): Promise<Complaint> {
    const { data } = await apiClient.patch<Complaint>(`/complaints/${id}`, payload);
    return data;
  },

  async uploadEvidence(id: number, file: File): Promise<Complaint> {
    const formData = new FormData();
    formData.append('image', file);
    const { data } = await apiClient.post<Complaint>(`/complaints/${id}/evidence`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  async remove(id: number): Promise<void> {
    await apiClient.delete(`/complaints/${id}`);
  },

  async history(id: number): Promise<ComplaintHistoryItem[]> {
    const { data } = await apiClient.get<ComplaintHistoryItem[]>(`/complaints/${id}/history`);
    return data;
  },

  async reopen(id: number, reason: string): Promise<Complaint> {
    const { data } = await apiClient.post<Complaint>(`/complaints/${id}/reopen`, { reason });
    return data;
  },
};

export const aiApi = {
  async analyze(complaintId: number): Promise<AIAnalysis> {
    const { data } = await apiClient.post<AIAnalysis>(`/ai/analyze/${complaintId}`);
    return data;
  },

  async getAnalysis(complaintId: number): Promise<AIAnalysis> {
    const { data } = await apiClient.get<AIAnalysis>(`/ai/analysis/${complaintId}`);
    return data;
  },

  async correctAnalysis(
    complaintId: number,
    payload: {
      detected_category?: string;
      detected_priority?: PriorityLevel;
      recommended_department?: string;
      ai_summary?: string;
      recommended_action?: string;
      apply_to_complaint?: boolean;
    }
  ): Promise<AIAnalysis> {
    const { data } = await apiClient.patch<AIAnalysis>(`/ai/analysis/${complaintId}`, payload);
    return data;
  },
};

export const departmentsApi = {
  async list(): Promise<Department[]> {
    const { data } = await apiClient.get<Department[]>('/departments');
    return data;
  },

  async create(payload: { department_name: string; description?: string }): Promise<Department> {
    const { data } = await apiClient.post<Department>('/departments', payload);
    return data;
  },

  async update(
    id: number,
    payload: { department_name?: string; description?: string }
  ): Promise<Department> {
    const { data } = await apiClient.patch<Department>(`/departments/${id}`, payload);
    return data;
  },
};

export const notificationsApi = {
  async list(): Promise<NotificationListResponse> {
    const { data } = await apiClient.get<NotificationListResponse>('/notifications');
    return data;
  },

  async markRead(id: number): Promise<NotificationItem> {
    const { data } = await apiClient.patch<NotificationItem>(`/notifications/${id}/read`);
    return data;
  },

  async markAllRead(): Promise<void> {
    await apiClient.patch('/notifications/read-all');
  },
};

export const analyticsApi = {
  async publicStats(): Promise<PublicStats> {
    const { data } = await apiClient.get<PublicStats>('/analytics/public-stats');
    return data;
  },

  async overview(): Promise<AnalyticsOverview> {
    const { data } = await apiClient.get<AnalyticsOverview>('/analytics/overview');
    return data;
  },

  async categories(): Promise<CategoryStat[]> {
    const { data } = await apiClient.get<CategoryStat[]>('/analytics/categories');
    return data;
  },

  async priorities(): Promise<PriorityStat[]> {
    const { data } = await apiClient.get<PriorityStat[]>('/analytics/priorities');
    return data;
  },

  async trends(days = 14): Promise<TrendPoint[]> {
    const { data } = await apiClient.get<TrendPoint[]>('/analytics/trends', { params: { days } });
    return data;
  },

  async departments(): Promise<DepartmentPerformanceStat[]> {
    const { data } = await apiClient.get<DepartmentPerformanceStat[]>('/analytics/departments');
    return data;
  },
};

export const feedbackApi = {
  async create(payload: { complaint_id: number; rating: number; comments?: string }): Promise<FeedbackItem> {
    const { data } = await apiClient.post<FeedbackItem>('/feedback', payload);
    return data;
  },

  async getByComplaint(complaintId: number): Promise<FeedbackItem> {
    const { data } = await apiClient.get<FeedbackItem>(`/feedback/${complaintId}`);
    return data;
  },
};
