import type {
  AppUser,
  InstitutionProfile,
  KategoriTamu,
  StaffMember,
  SurveyRecord,
  UnitTujuan,
  VisitPrivateContact,
  VisitRecord,
  VisitStatus,
} from './types';

// Keep auth token strictly in memory (never in localStorage or sessionStorage)
let memoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryAuthToken) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }

  const res = await fetch(path, {
    ...init,
    headers,
  });

  const payload = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new ApiError(payload.error || `Permintaan gagal (${res.status}).`, res.status);
  }
  return payload;
}

export interface AuthBootstrapStatus {
  hasAdmin: boolean;
  hasPasscodeGate: boolean;
  allowedAdminEmails: string[];
}

export async function fetchAuthStatus(): Promise<AuthBootstrapStatus> {
  return apiFetch<AuthBootstrapStatus>('/api/auth/status');
}

export async function claimInitialAdmin(input: {
  email: string;
  password: string;
  nama?: string;
}): Promise<{ token: string; user: AppUser }> {
  const res = await apiFetch<{ token: string; user: AppUser }>('/api/auth/claim', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  setAuthToken(res.token);
  return res;
}

export async function loginAccount(input: {
  email: string;
  password: string;
}): Promise<{ token: string; user: AppUser }> {
  const res = await apiFetch<{ token: string; user: AppUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  setAuthToken(res.token);
  return res;
}

export function logoutAccount(): void {
  setAuthToken(null);
}

export async function fetchInstitution(): Promise<InstitutionProfile> {
  const res = await apiFetch<{ institution: InstitutionProfile }>('/api/institution');
  return res.institution;
}

export async function updateInstitution(
  profile: Omit<InstitutionProfile, 'updatedById' | 'updatedAt'>
): Promise<InstitutionProfile> {
  const res = await apiFetch<{ institution: InstitutionProfile }>('/api/institution', {
    method: 'PUT',
    body: JSON.stringify(profile),
  });
  return res.institution;
}

export async function submitGuestVisit(input: {
  namaLengkap: string;
  asalInstansi: string;
  kategoriTamu: KategoriTamu;
  unitTujuan: UnitTujuan;
  keperluan: string;
  orangDituju?: string;
  jumlahTamu: number;
  noTelepon?: string;
  alamatLengkap?: string;
  identitas?: string;
}): Promise<VisitRecord> {
  const res = await apiFetch<{ visit: VisitRecord }>('/api/visits', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.visit;
}

export async function fetchVisits(limit = 150): Promise<VisitRecord[]> {
  const res = await apiFetch<{ visits: VisitRecord[] }>(`/api/visits?limit=${limit}`);
  return res.visits;
}

export async function fetchVisitPrivateContact(
  visitId: string
): Promise<VisitPrivateContact | null> {
  const res = await apiFetch<{ contact: VisitPrivateContact | null }>(
    `/api/visits/${encodeURIComponent(visitId)}/contact`
  );
  return res.contact;
}

export async function updateVisit(
  visitId: string,
  patch: { status?: VisitStatus; catatanPetugas?: string }
): Promise<VisitRecord> {
  const res = await apiFetch<{ visit: VisitRecord }>(
    `/api/visits/${encodeURIComponent(visitId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }
  );
  return res.visit;
}

export async function deleteVisit(visitId: string): Promise<void> {
  await apiFetch<{ deleted: boolean }>(`/api/visits/${encodeURIComponent(visitId)}`, {
    method: 'DELETE',
  });
}

export async function submitSurvey(input: {
  visitId: string;
  rating: number;
  komentar: string;
}): Promise<SurveyRecord> {
  const res = await apiFetch<{ survey: SurveyRecord }>('/api/surveys', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.survey;
}

export async function fetchSurveys(): Promise<SurveyRecord[]> {
  const res = await apiFetch<{ surveys: SurveyRecord[] }>('/api/surveys');
  return res.surveys;
}

export async function fetchStaffList(): Promise<StaffMember[]> {
  const res = await apiFetch<{ staff: StaffMember[] }>('/api/staff');
  return res.staff;
}

export async function createStaffAccount(input: {
  nama: string;
  email: string;
  jabatan: string;
  password: string;
}): Promise<StaffMember> {
  const res = await apiFetch<{ staff: StaffMember }>('/api/staff', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.staff;
}

export async function updateStaffAccount(
  staffId: string,
  patch: { aktif?: boolean; nama?: string; jabatan?: string }
): Promise<StaffMember> {
  const res = await apiFetch<{ staff: StaffMember }>(
    `/api/staff/${encodeURIComponent(staffId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }
  );
  return res.staff;
}

export async function deleteStaffAccount(staffId: string): Promise<void> {
  await apiFetch<{ deleted: boolean }>(`/api/staff/${encodeURIComponent(staffId)}`, {
    method: 'DELETE',
  });
}
