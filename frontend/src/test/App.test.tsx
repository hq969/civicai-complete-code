import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { AppRoutes } from '../App';
import { AuthProvider } from '../contexts/AuthContext';
import * as apiModule from '../services/api';

vi.mock('../services/api', async () => {
  const actual = await vi.importActual<typeof import('../services/api')>('../services/api');
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      me: vi.fn(),
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
    },
    analyticsApi: {
      ...actual.analyticsApi,
      publicStats: vi.fn().mockResolvedValue({
        total_complaints: 12,
        resolved_complaints: 8,
        departments_count: 7,
        resolution_rate: 66.7,
        avg_rating: 4.8,
      }),
      overview: vi.fn().mockResolvedValue({
        total_complaints: 12,
        pending_complaints: 3,
        in_progress_complaints: 1,
        resolved_complaints: 8,
        rejected_complaints: 0,
        high_priority_complaints: 4,
        resolution_rate: 66.7,
        avg_rating: 4.8,
      }),
      categories: vi.fn().mockResolvedValue([
        { category: 'Waste Management', count: 5 },
        { category: 'Water Supply', count: 4 },
      ]),
      trends: vi.fn().mockResolvedValue([{ date: '2026-12-18', submitted: 2, resolved: 1 }]),
    },
    complaintsApi: {
      ...actual.complaintsApi,
      list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, page_size: 10, total_pages: 0 }),
      create: vi.fn().mockResolvedValue({
        id: 99,
        tracking_number: 'RPR-2026-TEST99',
        title: 'Garbage Overflow Near Sector 2',
      }),
      getById: vi.fn().mockResolvedValue({
        id: 99,
        tracking_number: 'RPR-2026-TEST99',
        citizen_id: 1,
        title: 'Garbage Overflow Near Sector 2',
        description: 'Garbage has not been collected for three days near our street.',
        category: 'Waste Management',
        priority: 'HIGH',
        status: 'SUBMITTED',
        location: 'Raipur, Chhattisgarh',
        ward_number: 'Ward 28',
        preferred_language: 'English',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        history: [],
      }),
    },
    notificationsApi: {
      ...actual.notificationsApi,
      list: vi.fn().mockResolvedValue({ items: [], unread_count: 0, total: 0 }),
    },
  };
});

function renderAt(path: string) {
  return render(
    <MemoryRouter
      initialEntries={[path]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('CivicAI Frontend Application', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('renders landing page with CivicAI branding and live database stats', async () => {
    renderAt('/');
    expect(screen.getByText(/AI-Powered Civic Grievance Resolution/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('66.7%')).toBeInTheDocument();
    });
  });

  it('redirects unauthenticated users away from protected routes to login', async () => {
    renderAt('/submit-complaint');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Sign In to CivicAI/i })).toBeInTheDocument();
    });
  });

  it('validates registration form password mismatch', async () => {
    const user = userEvent.setup();
    renderAt('/register');
    await user.type(screen.getByLabelText(/Full Name/i), 'Aarav Tiwari');
    await user.type(screen.getByLabelText(/Email Address/i), 'aarav@raipur.in');
    await user.type(screen.getByLabelText(/Mobile Number/i), '9826100000');
    await user.type(screen.getByLabelText(/^Password$/i), 'StrongPass@123');
    await user.type(screen.getByLabelText(/Confirm Password/i), 'DifferentPass@123');
    await user.click(screen.getByRole('button', { name: /Create Account/i }));

    expect(await screen.findByText(/Passwords do not match/i)).toBeInTheDocument();
  });

  it('submits login credentials through authApi', async () => {
    const user = userEvent.setup();
    vi.mocked(apiModule.authApi.login).mockResolvedValueOnce({
      access_token: 'mock-jwt',
      token_type: 'bearer',
      user: {
        id: 1,
        full_name: 'Aarav Tiwari',
        email: 'citizen@civicai.in',
        phone: '+919826100005',
        role: 'CITIZEN',
        is_active: true,
        created_at: new Date().toISOString(),
      },
    });

    renderAt('/login');
    await user.type(screen.getByLabelText(/Email Address/i), 'citizen@civicai.in');
    await user.type(screen.getByLabelText(/Password/i), 'Citizen@1234');
    await user.click(screen.getByRole('button', { name: /Sign In/i }));

    await waitFor(() => {
      expect(apiModule.authApi.login).toHaveBeenCalledWith({
        email: 'citizen@civicai.in',
        password: 'Citizen@1234',
      });
    });
  });

  it('allows authenticated citizen to validate and submit complaint form', async () => {
    const user = userEvent.setup();
    localStorage.setItem('civicai_access_token', 'valid-token');
    vi.mocked(apiModule.authApi.me).mockResolvedValueOnce({
      id: 1,
      full_name: 'Aarav Tiwari',
      email: 'citizen@civicai.in',
      phone: '+919826100005',
      role: 'CITIZEN',
      is_active: true,
      created_at: new Date().toISOString(),
    });

    renderAt('/submit-complaint');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Submit Civic Complaint/i })).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Complaint Title/i), 'Garbage Overflow Near Sector 2');
    await user.type(
      screen.getByLabelText(/Complaint Description/i),
      'Garbage has not been collected for three days near our street.'
    );
    await user.click(screen.getByRole('button', { name: /Submit Complaint/i }));

    await waitFor(() => {
      expect(apiModule.complaintsApi.create).toHaveBeenCalledTimes(1);
    });
  });

  it('renders resolution evidence photo even when resolution notes are empty', async () => {
    localStorage.setItem('civicai_access_token', 'valid-token');
    vi.mocked(apiModule.authApi.me).mockResolvedValueOnce({
      id: 1,
      full_name: 'Aarav Tiwari',
      email: 'citizen@civicai.in',
      phone: '+919826100005',
      role: 'CITIZEN',
      is_active: true,
      created_at: new Date().toISOString(),
    });
    vi.mocked(apiModule.complaintsApi.getById).mockResolvedValueOnce({
      id: 101,
      tracking_number: 'RPR-2026-EVID01',
      citizen_id: 1,
      title: 'Streetlight Repair Verification',
      description: 'Pole fixed without notes',
      category: 'Electricity and Streetlights',
      priority: 'MEDIUM',
      status: 'RESOLVED',
      location: 'Civil Lines, Raipur',
      ward_number: 'Ward 42',
      preferred_language: 'English',
      resolution_notes: null,
      resolution_evidence_path: '/uploads/evidence/sample.png',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      history: [],
    });

    renderAt('/complaints/101');
    const img = await screen.findByAltText(/Officer resolution evidence/i);
    expect(img).toBeInTheDocument();
  });
});
