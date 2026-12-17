import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import {
  ALLOWED_ADMIN_EMAILS,
  cleanString,
  isBootstrappedAdminEmail,
  isValidEmail,
  validateInstitutionPayload,
  validateVisitPayload,
  VALIDATION_LIMITS,
} from './worker/validation';

interface DevUser {
  id: string;
  email: string;
  nama: string;
  jabatan: string;
  role: 'admin' | 'staff';
  passwordHash: string;
  aktif: boolean;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

interface DevVisit {
  id: string;
  kodeKunjungan: string;
  namaLengkap: string;
  asalInstansi: string;
  kategoriTamu: string;
  unitTujuan: string;
  keperluan: string;
  orangDituju?: string;
  jumlahTamu: number;
  status: 'berkunjung' | 'selesai';
  catatanPetugas?: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  checkedOutAt: string | null;
  hasPrivateContact: boolean;
}

interface DevPrivateContact {
  noTelepon: string;
  alamatLengkap: string;
  identitas?: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

interface DevSurvey {
  id: string;
  visitId: string;
  rating: number;
  komentar: string;
  createdById: string;
  createdAt: string;
}

function hashPw(password: string): string {
  const salt = crypto.randomBytes(16).toString('base64url');
  const hash = crypto.pbkdf2Sync(password, salt, 100_000, 32, 'sha256').toString('base64url');
  return `pbkdf2_sha256$100000$${salt}$${hash}`;
}

function verifyPw(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const expected = parts[3];
  const actual = crypto.pbkdf2Sync(password, parts[2], 100_000, 32, 'sha256').toString('base64url');
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function readBody(req: IncomingMessage): Promise<Record<string, unknown> | null> {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 64) resolve(null);
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        const parsed = JSON.parse(raw);
        resolve(parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null);
      } catch {
        resolve(null);
      }
    });
  });
}

function sendJson(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

export function cloudflareDevApiPlugin(): Plugin {
  const storeFile = path.resolve(process.cwd(), '.wrangler', 'dev-store.json');
  const defaultInstitution = {
    namaInstansi: 'UPT Puskesmas Kebonagung',
    subjudul: 'Dinas Kesehatan Kabupaten Pacitan',
    alamat: 'Jl. Raya Kebonagung, Kec. Kebonagung, Kab. Pacitan, Jawa Timur 63561',
    jamLayanan: 'Senin–Kamis 07.30–14.00 · Jumat 07.30–11.30 · Sabtu 07.30–13.00 WIB',
    layananDarurat: 'UGD & Persalinan siaga 24 Jam · Tata Usaha melayani tamu kedinasan pada jam kerja.',
    telepon: '',
    email: 'kebonagung.tu@gmail.com',
    updatedById: 'system',
    updatedAt: null as string | null,
  };

  let devSecret = crypto.randomBytes(32).toString('hex');
  let users: DevUser[] = [];
  let visits: DevVisit[] = [];
  let contactsObj: Record<string, DevPrivateContact> = {};
  let surveys: DevSurvey[] = [];
  let institution = { ...defaultInstitution };

  try {
    if (fs.existsSync(storeFile)) {
      const saved = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
      if (typeof saved.devSecret === 'string' && saved.devSecret.length >= 32) devSecret = saved.devSecret;
      if (Array.isArray(saved.users)) users = saved.users;
      if (Array.isArray(saved.visits)) visits = saved.visits;
      if (saved.contacts && typeof saved.contacts === 'object') contactsObj = saved.contacts;
      if (Array.isArray(saved.surveys)) surveys = saved.surveys;
      if (saved.institution && typeof saved.institution === 'object') {
        institution = { ...defaultInstitution, ...saved.institution };
      }
    }
  } catch {
    // Fallback to clean store on malformed file
  }

  const contacts = new Map<string, DevPrivateContact>(Object.entries(contactsObj));

  function persistStore() {
    try {
      fs.mkdirSync(path.dirname(storeFile), { recursive: true });
      fs.writeFileSync(
        storeFile,
        JSON.stringify({
          devSecret,
          users,
          visits,
          contacts: Object.fromEntries(contacts.entries()),
          surveys,
          institution,
        }),
        'utf8'
      );
    } catch {
      // Ignore write errors in read-only environments
    }
  }

  function signToken(user: DevUser): string {
    const payload = Buffer.from(
      JSON.stringify({ sub: user.id, email: user.email, role: user.role, exp: Math.floor(Date.now() / 1000) + 43200 })
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', devSecret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  function authUser(req: IncomingMessage): DevUser | null {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) return null;
    const token = auth.slice(7).trim();
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expectedSig = crypto.createHmac('sha256', devSecret).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (claims.exp < Math.floor(Date.now() / 1000)) return null;
      const found = users.find((u) => u.id === claims.sub && u.aktif);
      return found ?? null;
    } catch {
      return null;
    }
  }

  return {
    name: 'cloudflare-d1-dev-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) {
          return next();
        }
        const url = new URL(req.url, 'http://localhost:3000');
        const path = url.pathname;
        const method = (req.method || 'GET').toUpperCase();

        if (path === '/api/health' && method === 'GET') {
          return sendJson(res, 200, { ok: true, database: 'dev-memory-shim', storage: 'none' });
        }

        if (path === '/api/institution' && method === 'GET') {
          return sendJson(res, 200, { institution });
        }

        if (path === '/api/institution' && method === 'PUT') {
          const actor = authUser(req);
          if (!actor) return sendJson(res, 401, { error: 'Autentikasi diperlukan.' });
          if (actor.role !== 'admin') return sendJson(res, 403, { error: 'Khusus admin.' });
          const body = await readBody(req);
          if (!body) return sendJson(res, 400, { error: 'Payload tidak valid.' });
          const validated = validateInstitutionPayload(body);
          if ('error' in validated) return sendJson(res, 400, { error: validated.error });
          institution = {
            ...validated.data,
            updatedById: actor.id,
            updatedAt: new Date().toISOString(),
          };
          persistStore();
          return sendJson(res, 200, { institution });
        }

        if (path === '/api/auth/status' && method === 'GET') {
          const hasAdmin = users.some((u) => u.role === 'admin' && u.aktif);
          return sendJson(res, 200, {
            hasAdmin,
            hasPasscodeGate: Boolean(process.env.ADMIN_PASSCODE?.trim()),
            allowedAdminEmails: ALLOWED_ADMIN_EMAILS,
          });
        }

        if (path === '/api/auth/claim' && method === 'POST') {
          const body = await readBody(req);
          if (!body) return sendJson(res, 400, { error: 'Payload tidak valid.' });
          const email = cleanString(body.email, VALIDATION_LIMITS.staffEmail.max).toLowerCase();
          const password = typeof body.password === 'string' ? body.password : '';
          const nama = cleanString(body.nama, VALIDATION_LIMITS.staffNama.max) || 'Administrator Tata Usaha';
          if (!isBootstrappedAdminEmail(email)) {
            return sendJson(res, 403, { error: 'Email tersebut tidak terdaftar sebagai admin awal.' });
          }
          if (password.length < VALIDATION_LIMITS.passwordMin) {
            return sendJson(res, 400, { error: `Password minimal ${VALIDATION_LIMITS.passwordMin} karakter.` });
          }
          if (users.some((u) => u.role === 'admin' && u.aktif)) {
            return sendJson(res, 409, { error: 'Akun admin sudah diaktivasi.' });
          }
          const nowIso = new Date().toISOString();
          const user: DevUser = {
            id: `usr_${crypto.randomUUID().slice(0, 12)}`,
            email,
            nama,
            jabatan: 'Admin Tata Usaha',
            role: 'admin',
            passwordHash: hashPw(password),
            aktif: true,
            createdById: 'bootstrap_claim',
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          users.push(user);
          persistStore();
          return sendJson(res, 201, {
            token: signToken(user),
            user: { id: user.id, email: user.email, nama: user.nama, jabatan: user.jabatan, role: user.role },
          });
        }

        if (path === '/api/auth/login' && method === 'POST') {
          const body = await readBody(req);
          if (!body) return sendJson(res, 400, { error: 'Payload tidak valid.' });
          const email = cleanString(body.email, VALIDATION_LIMITS.staffEmail.max).toLowerCase();
          const password = typeof body.password === 'string' ? body.password : '';
          const envPass = process.env.ADMIN_PASSCODE?.trim();
          let user = users.find((u) => u.email === email);
          const envPassMatches =
            Boolean(envPass) &&
            Buffer.byteLength(password) === Buffer.byteLength(envPass!) &&
            crypto.timingSafeEqual(Buffer.from(password), Buffer.from(envPass!));
          if (!user && isBootstrappedAdminEmail(email) && envPassMatches) {
            const nowIso = new Date().toISOString();
            user = {
              id: `usr_${crypto.randomUUID().slice(0, 12)}`,
              email,
              nama: 'Admin Tata Usaha',
              jabatan: 'Admin Tata Usaha',
              role: 'admin',
              passwordHash: hashPw(password),
              aktif: true,
              createdById: 'env_passcode',
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            users.push(user);
            persistStore();
          }
          if (!user || !user.aktif || !verifyPw(password, user.passwordHash)) {
            return sendJson(res, 401, { error: 'Email atau password tidak sesuai.' });
          }
          return sendJson(res, 200, {
            token: signToken(user),
            user: { id: user.id, email: user.email, nama: user.nama, jabatan: user.jabatan, role: user.role },
          });
        }

        if (path === '/api/auth/me' && method === 'GET') {
          const actor = authUser(req);
          if (!actor) return sendJson(res, 401, { error: 'Sesi tidak valid.' });
          return sendJson(res, 200, {
            user: { id: actor.id, email: actor.email, nama: actor.nama, jabatan: actor.jabatan, role: actor.role },
          });
        }

        if (path === '/api/visits' && method === 'POST') {
          const actor = authUser(req);
          const body = await readBody(req);
          if (!body) return sendJson(res, 400, { error: 'Payload tidak valid.' });
          const validated = validateVisitPayload(body);
          if ('error' in validated) return sendJson(res, 400, { error: validated.error });
          const d = validated.data;
          const nowIso = new Date().toISOString();
          const visitId = `vst_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
          const suffix = 1000 + Math.floor(Math.random() * 9000);
          const dateStr = nowIso.slice(0, 10).replace(/-/g, '');
          const hasPrivate = Boolean(d.noTelepon || d.alamatLengkap || d.identitas);
          const visit: DevVisit = {
            id: visitId,
            kodeKunjungan: `PKM-${dateStr}-${suffix}`,
            namaLengkap: d.namaLengkap,
            asalInstansi: d.asalInstansi,
            kategoriTamu: d.kategoriTamu,
            unitTujuan: d.unitTujuan,
            keperluan: d.keperluan,
            orangDituju: d.orangDituju || undefined,
            jumlahTamu: d.jumlahTamu,
            status: 'berkunjung',
            createdById: actor ? actor.id : 'public_kiosk',
            createdAt: nowIso,
            updatedAt: nowIso,
            checkedOutAt: null,
            hasPrivateContact: hasPrivate,
          };
          visits.unshift(visit);
          if (hasPrivate) {
            contacts.set(visitId, {
              noTelepon: d.noTelepon,
              alamatLengkap: d.alamatLengkap,
              identitas: d.identitas || undefined,
              createdById: visit.createdById,
              createdAt: nowIso,
              updatedAt: nowIso,
            });
          }
          persistStore();
          return sendJson(res, 201, { visit });
        }

        if (path === '/api/visits' && method === 'GET') {
          const actor = authUser(req);
          if (!actor) return sendJson(res, 401, { error: 'Autentikasi diperlukan.' });
          return sendJson(res, 200, { visits: visits.slice(0, 150) });
        }

        const contactMatch = path.match(/^\/api\/visits\/([A-Za-z0-9_-]+)\/contact$/);
        if (contactMatch && method === 'GET') {
          const actor = authUser(req);
          if (!actor) return sendJson(res, 401, { error: 'Autentikasi diperlukan.' });
          return sendJson(res, 200, { contact: contacts.get(contactMatch[1]) ?? null });
        }

        const visitMatch = path.match(/^\/api\/visits\/([A-Za-z0-9_-]+)$/);
        if (visitMatch && method === 'PATCH') {
          const actor = authUser(req);
          if (!actor) return sendJson(res, 401, { error: 'Autentikasi diperlukan.' });
          const target = visits.find((v) => v.id === visitMatch[1]);
          if (!target) return sendJson(res, 404, { error: 'Tidak ditemukan.' });
          const body = await readBody(req);
          if (!body) return sendJson(res, 400, { error: 'Payload tidak valid.' });
          if (body.status === 'selesai' || body.status === 'berkunjung') {
            target.status = body.status;
            target.checkedOutAt = body.status === 'selesai' ? new Date().toISOString() : null;
          }
          if (body.catatanPetugas !== undefined) {
            target.catatanPetugas = cleanString(body.catatanPetugas, VALIDATION_LIMITS.catatanPetugas.max);
          }
          target.updatedAt = new Date().toISOString();
          persistStore();
          return sendJson(res, 200, { visit: target });
        }

        if (visitMatch && method === 'DELETE') {
          const actor = authUser(req);
          if (!actor) return sendJson(res, 401, { error: 'Autentikasi diperlukan.' });
          if (actor.role !== 'admin') return sendJson(res, 403, { error: 'Khusus admin.' });
          const idx = visits.findIndex((v) => v.id === visitMatch[1]);
          if (idx === -1) return sendJson(res, 404, { error: 'Tidak ditemukan.' });
          visits.splice(idx, 1);
          contacts.delete(visitMatch[1]);
          persistStore();
          return sendJson(res, 200, { deleted: true });
        }

        if (path === '/api/surveys' && method === 'POST') {
          const actor = authUser(req);
          const body = await readBody(req);
          if (!body) return sendJson(res, 400, { error: 'Payload tidak valid.' });
          const visitId = cleanString(body.visitId, 64);
          const rating = Number(body.rating);
          const komentar = cleanString(body.komentar, VALIDATION_LIMITS.komentarSurvey.max);
          if (!visits.some((v) => v.id === visitId)) return sendJson(res, 404, { error: 'Kunjungan tidak ditemukan.' });
          if (!Number.isInteger(rating) || rating < 1 || rating > 5) return sendJson(res, 400, { error: 'Rating harus 1-5.' });
          if (surveys.some((s) => s.visitId === visitId)) return sendJson(res, 409, { error: 'Sudah pernah dinilai.' });
          const srv: DevSurvey = {
            id: `srv_${visitId}`,
            visitId,
            rating,
            komentar,
            createdById: actor ? actor.id : 'public_kiosk',
            createdAt: new Date().toISOString(),
          };
          surveys.unshift(srv);
          persistStore();
          return sendJson(res, 201, { survey: srv });
        }

        if (path === '/api/surveys' && method === 'GET') {
          const actor = authUser(req);
          if (!actor) return sendJson(res, 401, { error: 'Autentikasi diperlukan.' });
          return sendJson(res, 200, { surveys });
        }

        if (path === '/api/staff' && method === 'GET') {
          const actor = authUser(req);
          if (!actor) return sendJson(res, 401, { error: 'Autentikasi diperlukan.' });
          if (actor.role !== 'admin') return sendJson(res, 403, { error: 'Khusus admin.' });
          return sendJson(
            res,
            200,
            {
              staff: users
                .filter((u) => u.role === 'staff')
                .map(({ passwordHash: _pw, ...safe }) => safe),
            }
          );
        }

        if (path === '/api/staff' && method === 'POST') {
          const actor = authUser(req);
          if (!actor) return sendJson(res, 401, { error: 'Autentikasi diperlukan.' });
          if (actor.role !== 'admin') return sendJson(res, 403, { error: 'Khusus admin.' });
          const body = await readBody(req);
          if (!body) return sendJson(res, 400, { error: 'Payload tidak valid.' });
          const nama = cleanString(body.nama, VALIDATION_LIMITS.staffNama.max);
          const email = cleanString(body.email, VALIDATION_LIMITS.staffEmail.max).toLowerCase();
          const jabatan = cleanString(body.jabatan, VALIDATION_LIMITS.staffJabatan.max);
          const password = typeof body.password === 'string' ? body.password : '';
          if (nama.length < 2 || !isValidEmail(email) || jabatan.length < 2 || password.length < 8) {
            return sendJson(res, 400, { error: 'Lengkapi data petugas dan password minimal 8 karakter.' });
          }
          if (users.some((u) => u.email === email)) {
            return sendJson(res, 409, { error: 'Email sudah terdaftar.' });
          }
          const nowIso = new Date().toISOString();
          const created: DevUser = {
            id: `stf_${crypto.randomUUID().slice(0, 12)}`,
            email,
            nama,
            jabatan,
            role: 'staff',
            passwordHash: hashPw(password),
            aktif: true,
            createdById: actor.id,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          users.unshift(created);
          persistStore();
          const { passwordHash: _pw, ...safe } = created;
          return sendJson(res, 201, { staff: safe });
        }

        const staffMatch = path.match(/^\/api\/staff\/([A-Za-z0-9_-]+)$/);
        if (staffMatch && method === 'PATCH') {
          const actor = authUser(req);
          if (!actor) return sendJson(res, 401, { error: 'Autentikasi diperlukan.' });
          if (actor.role !== 'admin') return sendJson(res, 403, { error: 'Khusus admin.' });
          const stf = users.find((u) => u.id === staffMatch[1] && u.role === 'staff');
          if (!stf) return sendJson(res, 404, { error: 'Petugas tidak ditemukan.' });
          const body = await readBody(req);
          if (body && typeof body.aktif === 'boolean') stf.aktif = body.aktif;
          stf.updatedAt = new Date().toISOString();
          persistStore();
          const { passwordHash: _pw, ...safe } = stf;
          return sendJson(res, 200, { staff: safe });
        }

        if (staffMatch && method === 'DELETE') {
          const actor = authUser(req);
          if (!actor) return sendJson(res, 401, { error: 'Autentikasi diperlukan.' });
          if (actor.role !== 'admin') return sendJson(res, 403, { error: 'Khusus admin.' });
          const idx = users.findIndex((u) => u.id === staffMatch[1] && u.role === 'staff');
          if (idx === -1) return sendJson(res, 404, { error: 'Petugas tidak ditemukan.' });
          users.splice(idx, 1);
          persistStore();
          return sendJson(res, 200, { deleted: true });
        }

        return sendJson(res, 404, { error: 'Endpoint tidak ditemukan.' });
      });
    },
  };
}
