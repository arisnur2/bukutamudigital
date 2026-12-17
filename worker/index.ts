import {
  getSessionSecret,
  hashPassword,
  signSessionToken,
  timingSafeStringEqual,
  verifyPassword,
  verifySessionToken,
} from './crypto';
import type {
  AuthUser,
  Env,
  InstitutionRow,
  SurveyRow,
  UserRow,
  VisitPrivateContactRow,
  VisitRow,
} from './types';
import {
  ALLOWED_ADMIN_EMAILS,
  cleanString,
  isBootstrappedAdminEmail,
  isValidEmail,
  validateInstitutionPayload,
  validateVisitPayload,
  VALIDATION_LIMITS,
} from './validation';

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...SECURITY_HEADERS,
    },
  });
}

async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function mapVisitRow(row: VisitRow) {
  return {
    id: row.id,
    kodeKunjungan: row.kode_kunjungan,
    namaLengkap: row.nama_lengkap,
    asalInstansi: row.asal_instansi,
    kategoriTamu: row.kategori_tamu,
    unitTujuan: row.unit_tujuan,
    keperluan: row.keperluan,
    orangDituju: row.orang_dituju || undefined,
    jumlahTamu: Number(row.jumlah_tamu) || 1,
    status: row.status,
    catatanPetugas: row.catatan_petugas || undefined,
    createdById: row.created_by_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    checkedOutAt: row.checked_out_at ?? null,
    hasPrivateContact: row.has_private_contact === 1,
  };
}

function mapInstitutionRow(row: InstitutionRow) {
  return {
    namaInstansi: row.nama_instansi,
    subjudul: row.subjudul,
    alamat: row.alamat,
    jamLayanan: row.jam_layanan,
    layananDarurat: row.layanan_darurat,
    telepon: row.telepon,
    email: row.email,
    updatedById: row.updated_by_id,
    updatedAt: row.updated_at,
  };
}

function mapSurveyRow(row: SurveyRow) {
  return {
    id: row.id,
    visitId: row.visit_id,
    rating: Number(row.rating),
    komentar: row.komentar,
    createdById: row.created_by_id,
    createdAt: row.created_at,
  };
}

function mapStaffRow(row: Omit<UserRow, 'password_hash'>) {
  return {
    id: row.id,
    email: row.email,
    nama: row.nama,
    jabatan: row.jabatan,
    role: row.role,
    aktif: row.aktif === 1,
    createdById: row.created_by_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function generateVisitCode(): string {
  const now = new Date();
  // Shift to WIB (UTC+7) for daily code prefix
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const d = String(wib.getUTCDate()).padStart(2, '0');
  const randBytes = crypto.getRandomValues(new Uint16Array(1));
  const suffix = 1000 + (randBytes[0] % 9000);
  return `PKM-${y}${m}${d}-${suffix}`;
}

function generateId(prefix: string): string {
  const uuid = crypto.randomUUID().replace(/-/g, '').slice(0, 14);
  return `${prefix}_${uuid}`;
}

async function authenticateRequest(request: Request, env: Env): Promise<AuthUser | null> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const secret = await getSessionSecret(env);
  const claims = await verifySessionToken(token, secret);
  if (!claims) return null;

  const user = await env.DB.prepare(
    'SELECT id, email, nama, jabatan, role, aktif FROM users WHERE id = ?'
  )
    .bind(claims.sub)
    .first<Pick<UserRow, 'id' | 'email' | 'nama' | 'jabatan' | 'role' | 'aktif'>>();

  if (!user || user.aktif !== 1) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    nama: user.nama,
    jabatan: user.jabatan,
    role: user.role,
  };
}

async function handleApiRequest(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname;
  const method = request.method.toUpperCase();

  // Healthcheck
  if (path === '/api/health' && method === 'GET') {
    await env.DB.prepare('SELECT 1').first();
    return jsonResponse({ ok: true, database: 'd1', storage: 'none' });
  }

  // Public: Read institution profile
  if (path === '/api/institution' && method === 'GET') {
    const row = await env.DB.prepare(
      'SELECT id, nama_instansi, subjudul, alamat, jam_layanan, layanan_darurat, telepon, email, updated_by_id, updated_at FROM institution_settings WHERE id = ?'
    )
      .bind('institution')
      .first<InstitutionRow>();

    if (!row) {
      return jsonResponse({
        institution: {
          namaInstansi: 'UPTD Puskesmas Kebonagung',
          subjudul: 'Dinas Kesehatan Kabupaten Pacitan',
          alamat: 'Jl. Raya Kebonagung, Kec. Kebonagung, Kab. Pacitan, Jawa Timur 63561',
          jamLayanan: 'Senin–Kamis 07.30–14.00 · Jumat 07.30–11.30 · Sabtu 07.30–13.00 WIB',
          layananDarurat: 'UGD & Persalinan siaga 24 Jam · Tata Usaha melayani tamu kedinasan pada jam kerja.',
          telepon: '',
          email: 'kebonagung.tu@gmail.com',
          updatedAt: null,
        },
      });
    }
    return jsonResponse({ institution: mapInstitutionRow(row) });
  }

  // Admin: Update institution profile
  if (path === '/api/institution' && method === 'PUT') {
    const actor = await authenticateRequest(request, env);
    if (!actor) return jsonResponse({ error: 'Autentikasi diperlukan.' }, 401);
    if (actor.role !== 'admin') return jsonResponse({ error: 'Khusus admin.' }, 403);

    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Payload JSON tidak valid.' }, 400);

    const validated = validateInstitutionPayload(body);
    if ('error' in validated) return jsonResponse({ error: validated.error }, 400);

    const nowIso = new Date().toISOString();
    const d = validated.data;
    await env.DB.prepare(
      `INSERT INTO institution_settings (
        id, nama_instansi, subjudul, alamat, jam_layanan, layanan_darurat, telepon, email, updated_by_id, updated_at
      ) VALUES ('institution', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        nama_instansi = excluded.nama_instansi,
        subjudul = excluded.subjudul,
        alamat = excluded.alamat,
        jam_layanan = excluded.jam_layanan,
        layanan_darurat = excluded.layanan_darurat,
        telepon = excluded.telepon,
        email = excluded.email,
        updated_by_id = excluded.updated_by_id,
        updated_at = excluded.updated_at`
    )
      .bind(
        d.namaInstansi,
        d.subjudul,
        d.alamat,
        d.jamLayanan,
        d.layananDarurat,
        d.telepon,
        d.email,
        actor.id,
        nowIso
      )
      .run();

    const updated = await env.DB.prepare(
      'SELECT id, nama_instansi, subjudul, alamat, jam_layanan, layanan_darurat, telepon, email, updated_by_id, updated_at FROM institution_settings WHERE id = ?'
    )
      .bind('institution')
      .first<InstitutionRow>();

    return jsonResponse({ institution: updated ? mapInstitutionRow(updated) : null });
  }

  // Auth status: check whether initial admin has been provisioned
  if (path === '/api/auth/status' && method === 'GET') {
    const adminRow = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND aktif = 1"
    ).first<{ count: number }>();

    return jsonResponse({
      hasAdmin: (adminRow?.count ?? 0) > 0,
      hasPasscodeGate: Boolean(env.ADMIN_PASSCODE && env.ADMIN_PASSCODE.trim().length > 0),
      allowedAdminEmails: ALLOWED_ADMIN_EMAILS,
    });
  }

  // Initial admin claim (only when no admin exists yet)
  if (path === '/api/auth/claim' && method === 'POST') {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Payload JSON tidak valid.' }, 400);

    const email = cleanString(body.email, VALIDATION_LIMITS.staffEmail.max).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const nama = cleanString(body.nama, VALIDATION_LIMITS.staffNama.max) || 'Administrator Tata Usaha';

    if (!isBootstrappedAdminEmail(email)) {
      return jsonResponse(
        { error: 'Email tersebut tidak terdaftar sebagai admin awal Puskesmas Kebonagung.' },
        403
      );
    }
    if (
      password.length < VALIDATION_LIMITS.passwordMin ||
      password.length > VALIDATION_LIMITS.passwordMax
    ) {
      return jsonResponse(
        { error: `Password minimal ${VALIDATION_LIMITS.passwordMin} karakter.` },
        400
      );
    }

    const passcode = env.ADMIN_PASSCODE?.trim();
    if (passcode && !timingSafeStringEqual(password, passcode)) {
      return jsonResponse(
        { error: 'Password tidak sesuai dengan ADMIN_PASSCODE yang ditetapkan di server.' },
        401
      );
    }

    const userId = generateId('usr');
    const passwordHash = await hashPassword(password);
    const nowIso = new Date().toISOString();

    const insertRes = await env.DB.prepare(
      `INSERT INTO users (id, email, nama, jabatan, role, password_hash, aktif, created_by_id, created_at, updated_at)
       SELECT ?, ?, ?, ?, 'admin', ?, 1, 'bootstrap_claim', ?, ?
       WHERE NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin' AND aktif = 1)`
    )
      .bind(userId, email, nama, 'Admin Tata Usaha', passwordHash, nowIso, nowIso)
      .run();

    if ((insertRes.meta?.changes ?? 0) === 0) {
      return jsonResponse(
        { error: 'Akun admin sudah pernah diaktivasi. Silakan masuk menggunakan kata sandi terdaftar.' },
        409
      );
    }

    const secret = await getSessionSecret(env);
    const token = await signSessionToken(
      { sub: userId, email, role: 'admin' },
      secret
    );

    return jsonResponse(
      {
        token,
        user: {
          id: userId,
          email,
          nama,
          jabatan: 'Admin Tata Usaha',
          role: 'admin',
        },
      },
      201
    );
  }

  // Login (admin or active staff)
  if (path === '/api/auth/login' && method === 'POST') {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Payload JSON tidak valid.' }, 400);

    const email = cleanString(body.email, VALIDATION_LIMITS.staffEmail.max).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';

    if (!isValidEmail(email) || !password) {
      return jsonResponse({ error: 'Masukkan User ID (email) dan Password.' }, 400);
    }

    let user = await env.DB.prepare(
      'SELECT id, email, nama, jabatan, role, password_hash, aktif FROM users WHERE email = ?'
    )
      .bind(email)
      .first<Pick<UserRow, 'id' | 'email' | 'nama' | 'jabatan' | 'role' | 'password_hash' | 'aktif'>>();

    // Support direct first login if ADMIN_PASSCODE secret is configured on Cloudflare Worker
    const configuredPasscode = env.ADMIN_PASSCODE?.trim();
    if (!user && isBootstrappedAdminEmail(email) && configuredPasscode) {
      if (timingSafeStringEqual(password, configuredPasscode)) {
        const userId = generateId('usr');
        const passwordHash = await hashPassword(password);
        const nowIso = new Date().toISOString();
        await env.DB.prepare(
          `INSERT OR IGNORE INTO users (id, email, nama, jabatan, role, password_hash, aktif, created_by_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'admin', ?, 1, 'env_passcode', ?, ?)`
        )
          .bind(userId, email, 'Admin Tata Usaha', 'Admin Tata Usaha', passwordHash, nowIso, nowIso)
          .run();

        user = await env.DB.prepare(
          'SELECT id, email, nama, jabatan, role, password_hash, aktif FROM users WHERE email = ?'
        )
          .bind(email)
          .first<Pick<UserRow, 'id' | 'email' | 'nama' | 'jabatan' | 'role' | 'password_hash' | 'aktif'>>();
      }
    }

    if (!user || user.aktif !== 1) {
      return jsonResponse({ error: 'Email atau password tidak sesuai, atau akun belum diaktivasi.' }, 401);
    }

    const ok = await verifyPassword(password, user.password_hash);
    if (!ok) {
      return jsonResponse({ error: 'Email atau password tidak sesuai.' }, 401);
    }

    const secret = await getSessionSecret(env);
    const token = await signSessionToken(
      { sub: user.id, email: user.email, role: user.role },
      secret
    );

    return jsonResponse({
      token,
      user: {
        id: user.id,
        email: user.email,
        nama: user.nama,
        jabatan: user.jabatan,
        role: user.role,
      },
    });
  }

  // Current authenticated user
  if (path === '/api/auth/me' && method === 'GET') {
    const actor = await authenticateRequest(request, env);
    if (!actor) return jsonResponse({ error: 'Sesi tidak valid atau kedaluwarsa.' }, 401);
    return jsonResponse({ user: actor });
  }

  // Public: Submit guestbook visit (no login required)
  if (path === '/api/visits' && method === 'POST') {
    const actor = await authenticateRequest(request, env);
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Payload JSON tidak valid.' }, 400);

    const validated = validateVisitPayload(body);
    if ('error' in validated) return jsonResponse({ error: validated.error }, 400);

    const d = validated.data;
    const visitId = generateId('vst');
    const nowIso = new Date().toISOString();
    const createdById = actor ? actor.id : 'public_kiosk';
    const hasPrivate =
      d.noTelepon.length > 0 || d.alamatLengkap.length > 0 || d.identitas.length > 0;

    let kodeKunjungan = generateVisitCode();
    // Attempt insert with retry if rare random visit code collides
    let inserted = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const stmts = [
          env.DB.prepare(
            `INSERT INTO visits (
              id, kode_kunjungan, nama_lengkap, asal_instansi, kategori_tamu, unit_tujuan,
              keperluan, orang_dituju, jumlah_tamu, status, catatan_petugas, created_by_id,
              created_at, updated_at, checked_out_at, has_private_contact
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'berkunjung', '', ?, ?, ?, NULL, ?)`
          ).bind(
            visitId,
            kodeKunjungan,
            d.namaLengkap,
            d.asalInstansi,
            d.kategoriTamu,
            d.unitTujuan,
            d.keperluan,
            d.orangDituju,
            d.jumlahTamu,
            createdById,
            nowIso,
            nowIso,
            hasPrivate ? 1 : 0
          ),
        ];

        if (hasPrivate) {
          stmts.push(
            env.DB.prepare(
              `INSERT INTO visit_private_contacts (
                visit_id, no_telepon, alamat_lengkap, identitas, created_by_id, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?)`
            ).bind(
              visitId,
              d.noTelepon,
              d.alamatLengkap,
              d.identitas,
              createdById,
              nowIso,
              nowIso
            )
          );
        }

        await env.DB.batch(stmts);
        inserted = true;
        break;
      } catch {
        kodeKunjungan = generateVisitCode();
      }
    }

    if (!inserted) {
      return jsonResponse({ error: 'Gagal menyimpan kunjungan ke database.' }, 500);
    }

    return jsonResponse(
      {
        visit: {
          id: visitId,
          kodeKunjungan,
          namaLengkap: d.namaLengkap,
          asalInstansi: d.asalInstansi,
          kategoriTamu: d.kategoriTamu,
          unitTujuan: d.unitTujuan,
          keperluan: d.keperluan,
          orangDituju: d.orangDituju || undefined,
          jumlahTamu: d.jumlahTamu,
          status: 'berkunjung',
          createdById,
          createdAt: nowIso,
          updatedAt: nowIso,
          checkedOutAt: null,
          hasPrivateContact: hasPrivate,
        },
      },
      201
    );
  }

  // Staff/Admin: List visits (never returns private contacts)
  if (path === '/api/visits' && method === 'GET') {
    const actor = await authenticateRequest(request, env);
    if (!actor) return jsonResponse({ error: 'Autentikasi diperlukan.' }, 401);

    const limitParam = Number.parseInt(url.searchParams.get('limit') || '150', 10);
    const boundedLimit = Number.isFinite(limitParam) ? Math.min(200, Math.max(1, limitParam)) : 150;

    const result = await env.DB.prepare(
      `SELECT id, kode_kunjungan, nama_lengkap, asal_instansi, kategori_tamu, unit_tujuan,
              keperluan, orang_dituju, jumlah_tamu, status, catatan_petugas, created_by_id,
              created_at, updated_at, checked_out_at, has_private_contact
       FROM visits
       ORDER BY created_at DESC
       LIMIT ?`
    )
      .bind(boundedLimit)
      .all<VisitRow>();

    return jsonResponse({ visits: (result.results ?? []).map(mapVisitRow) });
  }

  // Staff/Admin: Isolated private contact read for specific visit
  const contactMatch = path.match(/^\/api\/visits\/([A-Za-z0-9_-]+)\/contact$/);
  if (contactMatch && method === 'GET') {
    const actor = await authenticateRequest(request, env);
    if (!actor) return jsonResponse({ error: 'Autentikasi diperlukan.' }, 401);

    const visitId = contactMatch[1];
    const row = await env.DB.prepare(
      `SELECT visit_id, no_telepon, alamat_lengkap, identitas, created_by_id, created_at, updated_at
       FROM visit_private_contacts
       WHERE visit_id = ?`
    )
      .bind(visitId)
      .first<VisitPrivateContactRow>();

    return jsonResponse({
      contact: row
        ? {
            noTelepon: row.no_telepon,
            alamatLengkap: row.alamat_lengkap,
            identitas: row.identitas || undefined,
            createdById: row.created_by_id,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          }
        : null,
    });
  }

  // Staff/Admin: Update visit status / officer notes, Admin: Delete visit
  const visitMatch = path.match(/^\/api\/visits\/([A-Za-z0-9_-]+)$/);
  if (visitMatch && method === 'PATCH') {
    const actor = await authenticateRequest(request, env);
    if (!actor) return jsonResponse({ error: 'Autentikasi diperlukan.' }, 401);

    const visitId = visitMatch[1];
    const existing = await env.DB.prepare(
      'SELECT id, status, catatan_petugas, checked_out_at FROM visits WHERE id = ?'
    )
      .bind(visitId)
      .first<Pick<VisitRow, 'id' | 'status' | 'catatan_petugas' | 'checked_out_at'>>();

    if (!existing) {
      return jsonResponse({ error: 'Data kunjungan tidak ditemukan.' }, 404);
    }

    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Payload JSON tidak valid.' }, 400);

    let nextStatus = existing.status;
    let nextCheckedOutAt = existing.checked_out_at;
    if (body.status !== undefined) {
      if (body.status !== 'berkunjung' && body.status !== 'selesai') {
        return jsonResponse({ error: 'Status kunjungan tidak valid.' }, 400);
      }
      nextStatus = body.status;
      if (nextStatus === 'selesai' && !nextCheckedOutAt) {
        nextCheckedOutAt = new Date().toISOString();
      } else if (nextStatus === 'berkunjung') {
        nextCheckedOutAt = null;
      }
    }

    const nextCatatan =
      body.catatanPetugas !== undefined
        ? cleanString(body.catatanPetugas, VALIDATION_LIMITS.catatanPetugas.max)
        : existing.catatan_petugas;

    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      `UPDATE visits
       SET status = ?, catatan_petugas = ?, checked_out_at = ?, updated_at = ?
       WHERE id = ?`
    )
      .bind(nextStatus, nextCatatan, nextCheckedOutAt, nowIso, visitId)
      .run();

    const updated = await env.DB.prepare(
      `SELECT id, kode_kunjungan, nama_lengkap, asal_instansi, kategori_tamu, unit_tujuan,
              keperluan, orang_dituju, jumlah_tamu, status, catatan_petugas, created_by_id,
              created_at, updated_at, checked_out_at, has_private_contact
       FROM visits WHERE id = ?`
    )
      .bind(visitId)
      .first<VisitRow>();

    return jsonResponse({ visit: updated ? mapVisitRow(updated) : null });
  }

  if (visitMatch && method === 'DELETE') {
    const actor = await authenticateRequest(request, env);
    if (!actor) return jsonResponse({ error: 'Autentikasi diperlukan.' }, 401);
    if (actor.role !== 'admin') return jsonResponse({ error: 'Hanya admin yang boleh menghapus kunjungan.' }, 403);

    const visitId = visitMatch[1];
    const res = await env.DB.prepare('DELETE FROM visits WHERE id = ?').bind(visitId).run();
    if ((res.meta?.changes ?? 0) === 0) {
      return jsonResponse({ error: 'Data kunjungan tidak ditemukan.' }, 404);
    }
    return jsonResponse({ deleted: true, id: visitId });
  }

  // Public: Submit satisfaction survey tied to a specific visit (1 per visit)
  if (path === '/api/surveys' && method === 'POST') {
    const actor = await authenticateRequest(request, env);
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Payload JSON tidak valid.' }, 400);

    const visitId = cleanString(body.visitId, 64);
    const ratingNum = Number(body.rating);
    const komentar = cleanString(body.komentar, VALIDATION_LIMITS.komentarSurvey.max);

    if (!visitId || !/^[A-Za-z0-9_-]+$/.test(visitId)) {
      return jsonResponse({ error: 'ID kunjungan tidak valid.' }, 400);
    }
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      return jsonResponse({ error: 'Rating kepuasan harus bilangan bulat 1 sampai 5.' }, 400);
    }

    const visitExists = await env.DB.prepare('SELECT id FROM visits WHERE id = ?')
      .bind(visitId)
      .first<{ id: string }>();
    if (!visitExists) {
      return jsonResponse({ error: 'Kunjungan tidak ditemukan.' }, 404);
    }

    const surveyId = `srv_${visitId}`;
    const nowIso = new Date().toISOString();
    const createdById = actor ? actor.id : 'public_kiosk';

    try {
      await env.DB.prepare(
        `INSERT INTO surveys (id, visit_id, rating, komentar, created_by_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
        .bind(surveyId, visitId, ratingNum, komentar, createdById, nowIso)
        .run();
    } catch {
      return jsonResponse({ error: 'Penilaian untuk kunjungan ini sudah pernah dikirim.' }, 409);
    }

    return jsonResponse(
      {
        survey: {
          id: surveyId,
          visitId,
          rating: ratingNum,
          komentar,
          createdById,
          createdAt: nowIso,
        },
      },
      201
    );
  }

  // Staff/Admin: List surveys
  if (path === '/api/surveys' && method === 'GET') {
    const actor = await authenticateRequest(request, env);
    if (!actor) return jsonResponse({ error: 'Autentikasi diperlukan.' }, 401);

    const result = await env.DB.prepare(
      `SELECT id, visit_id, rating, komentar, created_by_id, created_at
       FROM surveys
       ORDER BY created_at DESC
       LIMIT 100`
    ).all<SurveyRow>();

    return jsonResponse({ surveys: (result.results ?? []).map(mapSurveyRow) });
  }

  // Admin: Staff management (never returns password_hash)
  if (path === '/api/staff' && method === 'GET') {
    const actor = await authenticateRequest(request, env);
    if (!actor) return jsonResponse({ error: 'Autentikasi diperlukan.' }, 401);
    if (actor.role !== 'admin') return jsonResponse({ error: 'Khusus admin.' }, 403);

    const result = await env.DB.prepare(
      `SELECT id, email, nama, jabatan, role, aktif, created_by_id, created_at, updated_at
       FROM users
       WHERE role = 'staff'
       ORDER BY created_at DESC
       LIMIT 100`
    ).all<Omit<UserRow, 'password_hash'>>();

    return jsonResponse({ staff: (result.results ?? []).map(mapStaffRow) });
  }

  if (path === '/api/staff' && method === 'POST') {
    const actor = await authenticateRequest(request, env);
    if (!actor) return jsonResponse({ error: 'Autentikasi diperlukan.' }, 401);
    if (actor.role !== 'admin') return jsonResponse({ error: 'Khusus admin.' }, 403);

    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Payload JSON tidak valid.' }, 400);

    const nama = cleanString(body.nama, VALIDATION_LIMITS.staffNama.max);
    const email = cleanString(body.email, VALIDATION_LIMITS.staffEmail.max).toLowerCase();
    const jabatan = cleanString(body.jabatan, VALIDATION_LIMITS.staffJabatan.max);
    const password = typeof body.password === 'string' ? body.password : '';

    if (nama.length < VALIDATION_LIMITS.staffNama.min) {
      return jsonResponse({ error: 'Nama petugas minimal 2 karakter.' }, 400);
    }
    if (!isValidEmail(email)) {
      return jsonResponse({ error: 'Format email petugas tidak valid.' }, 400);
    }
    if (jabatan.length < VALIDATION_LIMITS.staffJabatan.min) {
      return jsonResponse({ error: 'Jabatan petugas minimal 2 karakter.' }, 400);
    }
    if (
      password.length < VALIDATION_LIMITS.passwordMin ||
      password.length > VALIDATION_LIMITS.passwordMax
    ) {
      return jsonResponse(
        { error: `Password awal petugas minimal ${VALIDATION_LIMITS.passwordMin} karakter.` },
        400
      );
    }

    const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string }>();
    if (existing) {
      return jsonResponse({ error: 'Email tersebut sudah terdaftar dalam sistem.' }, 409);
    }

    const staffId = generateId('stf');
    const passwordHash = await hashPassword(password);
    const nowIso = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO users (id, email, nama, jabatan, role, password_hash, aktif, created_by_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'staff', ?, 1, ?, ?, ?)`
    )
      .bind(staffId, email, nama, jabatan, passwordHash, actor.id, nowIso, nowIso)
      .run();

    return jsonResponse(
      {
        staff: {
          id: staffId,
          email,
          nama,
          jabatan,
          role: 'staff',
          aktif: true,
          createdById: actor.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      },
      201
    );
  }

  const staffMatch = path.match(/^\/api\/staff\/([A-Za-z0-9_-]+)$/);
  if (staffMatch && method === 'PATCH') {
    const actor = await authenticateRequest(request, env);
    if (!actor) return jsonResponse({ error: 'Autentikasi diperlukan.' }, 401);
    if (actor.role !== 'admin') return jsonResponse({ error: 'Khusus admin.' }, 403);

    const staffId = staffMatch[1];
    const body = await readJsonBody(request);
    if (!body) return jsonResponse({ error: 'Payload JSON tidak valid.' }, 400);

    const existing = await env.DB.prepare(
      "SELECT id, email, nama, jabatan, role, aktif FROM users WHERE id = ? AND role = 'staff'"
    )
      .bind(staffId)
      .first<Omit<UserRow, 'password_hash' | 'created_by_id' | 'created_at' | 'updated_at'>>();

    if (!existing) {
      return jsonResponse({ error: 'Data petugas tidak ditemukan.' }, 404);
    }

    const nextAktif = typeof body.aktif === 'boolean' ? (body.aktif ? 1 : 0) : existing.aktif;
    const nextNama =
      body.nama !== undefined
        ? cleanString(body.nama, VALIDATION_LIMITS.staffNama.max) || existing.nama
        : existing.nama;
    const nextJabatan =
      body.jabatan !== undefined
        ? cleanString(body.jabatan, VALIDATION_LIMITS.staffJabatan.max) || existing.jabatan
        : existing.jabatan;
    const nowIso = new Date().toISOString();

    await env.DB.prepare(
      "UPDATE users SET nama = ?, jabatan = ?, aktif = ?, updated_at = ? WHERE id = ? AND role = 'staff'"
    )
      .bind(nextNama, nextJabatan, nextAktif, nowIso, staffId)
      .run();

    return jsonResponse({
      staff: {
        id: staffId,
        email: existing.email,
        nama: nextNama,
        jabatan: nextJabatan,
        role: 'staff',
        aktif: nextAktif === 1,
        updatedAt: nowIso,
      },
    });
  }

  if (staffMatch && method === 'DELETE') {
    const actor = await authenticateRequest(request, env);
    if (!actor) return jsonResponse({ error: 'Autentikasi diperlukan.' }, 401);
    if (actor.role !== 'admin') return jsonResponse({ error: 'Khusus admin.' }, 403);

    const staffId = staffMatch[1];
    const res = await env.DB.prepare("DELETE FROM users WHERE id = ? AND role = 'staff'")
      .bind(staffId)
      .run();

    if ((res.meta?.changes ?? 0) === 0) {
      return jsonResponse({ error: 'Data petugas tidak ditemukan.' }, 404);
    }
    return jsonResponse({ deleted: true, id: staffId });
  }

  return jsonResponse({ error: 'Endpoint API tidak ditemukan.' }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApiRequest(request, env, url);
      } catch (err) {
        console.error('Worker API error:', err instanceof Error ? err.message : 'Unknown error');
        return jsonResponse(
          { error: 'Terjadi kesalahan internal pada server Worker/D1.' },
          500
        );
      }
    }

    // Serve static frontend & SPA fallback via Cloudflare Workers Assets
    const assetResponse = await env.ASSETS.fetch(request);
    const headers = new Headers(assetResponse.headers);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
      headers.set(k, v);
    }
    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  },
} satisfies ExportedHandler<Env>;
