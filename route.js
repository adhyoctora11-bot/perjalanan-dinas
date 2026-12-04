import { sql, session, login, logout, bcrypt } from '../../../lib';
export const dynamic = 'force-dynamic';
const J = (d, s = 200) => Response.json(d, { status: s });
const E = (m, s = 400) => J({ error: m }, s);

async function h(req, { params }) {
  try {
    const [a, b, c, d] = (await params).p, m = req.method;
    const body = m === 'POST' ? await req.json().catch(() => ({})) : {};
    if (a === 'login') { const u = await login(body.email || '', body.password || ''); return u ? J({ ok: 1 }) : E('Email atau password salah', 401); }
    if (a === 'logout') { await logout(); return J({ ok: 1 }); }
    const s = await session(); if (!s) return E('Sesi berakhir', 401);
    const role = s.role, uid = s.id, staff = role !== 'karyawan';

    if (a === 'me') {
      const [u] = await sql`select u.id,u.name,u.email,u.role,u.jabatan,d.name dept from users u left join departments d on d.id=u.department_id where u.id=${uid}`;
      const rt = await sql`select title from routine_tasks where user_id=${uid} order by sort`;
      return J({ ...u, routine: rt.map(r => r.title) });
    }
    if (a === 'meta') {
      const [branches, departments, flow] = await Promise.all([sql`select * from branches order by name`, sql`select * from departments order by name`, sql`select * from approval_flow order by step`]);
      return J({ branches, departments, flow });
    }
    if (a === 'trips' && !b && m === 'GET') {
      return J(await sql`select t.*, t.start_date::text sd, t.end_date::text ed, u.name emp, u.jabatan, d.name dept, br.name branch,
        (select count(*) from findings f where f.trip_id=t.id and f.status='open')::int open_findings,
        (select count(*) from trip_tasks k where k.trip_id=t.id and k.status='open')::int open_tasks,
        (select count(*) from trip_tasks k where k.trip_id=t.id)::int total_tasks
        from trips t join users u on u.id=t.user_id left join departments d on d.id=u.department_id join branches br on br.id=t.branch_id
        where (${staff} or t.user_id=${uid}) order by t.created_at desc`);
    }
    if (a === 'trips' && !b && m === 'POST') {
      if (role !== 'karyawan' && role !== 'admin') return E('Hanya karyawan yang dapat mengajukan', 403);
      const { branch_id, start_date, end_date, agenda, kind } = body;
      if (!branch_id || !start_date || !end_date || !agenda?.trim() || !['rutin', 'incidental'].includes(kind)) return E('Lengkapi semua data');
      if (end_date < start_date) return E('Tanggal selesai tidak boleh sebelum tanggal mulai');
      const [t] = await sql`insert into trips(user_id,branch_id,start_date,end_date,agenda,kind) values(${uid},${+branch_id},${start_date},${end_date},${agenda.trim()},${kind}) returning id`;
      await sql`insert into approvals(trip_id,step,role) select ${t.id},step,role from approval_flow`;
      if (kind === 'rutin') await sql`insert into trip_tasks(trip_id,title) select ${t.id},title from routine_tasks where user_id=${uid} order by sort`;
      return J(t);
    }
    if (a === 'trips' && b && !c) {
      const [t] = await sql`select t.*, t.start_date::text sd, t.end_date::text ed, u.name emp, u.jabatan, d.name dept, br.name branch from trips t join users u on u.id=t.user_id left join departments d on d.id=u.department_id join branches br on br.id=t.branch_id where t.id=${+b}`;
      if (!t || (!staff && t.user_id !== uid)) return E('Tidak ditemukan', 404);
      const [approvals, tasks, findings] = await Promise.all([
        sql`select a.*, u.name approver from approvals a left join users u on u.id=a.approver_id where a.trip_id=${+b} order by step`,
        sql`select * from trip_tasks where trip_id=${+b} order by id`,
        sql`select * from findings where trip_id=${+b} order by id desc`]);
      return J({ ...t, approvals, tasks, findings });
    }
    if (a === 'trips' && c === 'decide') {
      const [t] = await sql`select * from trips where id=${+b}`;
      if (!t || t.status !== 'pending') return E('Pengajuan tidak dapat diproses');
      const [ap] = await sql`select * from approvals where trip_id=${t.id} and step=${t.current_step}`;
      if (role !== 'admin' && role !== ap.role) return E('Bukan giliran Anda untuk memproses', 403);
      const ok = body.action === 'approve';
      if (!ok && !body.note?.trim()) return E('Alasan penolakan wajib diisi');
      await sql`update approvals set status=${ok ? 'approved' : 'rejected'}, approver_id=${uid}, note=${body.note || null}, acted_at=now() where id=${ap.id}`;
      const nx = await sql`select 1 from approvals where trip_id=${t.id} and step>${t.current_step}`;
      if (!ok) await sql`update trips set status='rejected' where id=${t.id}`;
      else if (nx.length) await sql`update trips set current_step=current_step+1 where id=${t.id}`;
      else await sql`update trips set status='approved' where id=${t.id}`;
      return J({ ok: 1 });
    }
    if (a === 'trips' && (c === 'tasks' || c === 'findings')) {
      const [t] = await sql`select * from trips where id=${+b}`;
      if (!t || t.status !== 'approved' || (role !== 'admin' && t.user_id !== uid)) return E('Hanya pemilik perjalanan yang sudah disetujui', 403);
      if (c === 'tasks') { await sql`update trip_tasks set status=${body.status === 'close' ? 'close' : 'open'} where id=${+d} and trip_id=${t.id}`; return J({ ok: 1 }); }
      if (!body.location?.trim() || !body.description?.trim()) return E('Lokasi dan deskripsi wajib diisi');
      if ((body.photo || '').length > 700000) return E('Foto terlalu besar');
      await sql`insert into findings(trip_id,location,description,photo,created_by) values(${t.id},${body.location.trim()},${body.description.trim()},${body.photo || null},${uid})`;
      return J({ ok: 1 });
    }
    if (a === 'findings' && b) {
      if (role === 'direksi') return E('Direksi hanya dapat melihat', 403);
      const [f] = await sql`select f.id, t.user_id owner from findings f join trips t on t.id=f.trip_id where f.id=${+b}`;
      if (!f || (!staff && f.owner !== uid)) return E('Tidak diizinkan', 403);
      await sql`update findings set status=${body.status === 'close' ? 'close' : 'open'} where id=${f.id}`;
      return J({ ok: 1 });
    }
    if (a === 'open') {
      if (!staff) return E('Tidak diizinkan', 403);
      return J(await sql`select f.id,f.location,f.description,(f.photo is not null) has_photo,f.created_at,t.id trip_id,u.name emp,br.name branch from findings f join trips t on t.id=f.trip_id join users u on u.id=t.user_id join branches br on br.id=t.branch_id where f.status='open' order by f.created_at desc`);
    }
    if (a === 'master') {
      if (role !== 'admin') return E('Khusus Administrator', 403);
      if (m === 'GET') return J({
        users: await sql`select u.id,u.name,u.email,u.role,u.jabatan,u.active,u.department_id,d.name dept from users u left join departments d on d.id=u.department_id order by u.name`,
        routine: await sql`select user_id,title from routine_tasks order by user_id,sort` });
      if (b === 'branch') { if (body.del) await sql`delete from branches where id=${+body.id}`; else await sql`insert into branches(name) values(${body.name})`; return J({ ok: 1 }); }
      if (b === 'dept') { if (body.del) await sql`delete from departments where id=${+body.id}`; else await sql`insert into departments(name) values(${body.name})`; return J({ ok: 1 }); }
      if (b === 'routine') {
        await sql`delete from routine_tasks where user_id=${+body.user_id}`;
        const arr = (body.tasks || []).map(x => x.trim()).filter(Boolean);
        if (arr.length) await sql`insert into routine_tasks(user_id,title,sort) select ${+body.user_id}, x.t, x.o from unnest(${arr}::text[]) with ordinality as x(t,o)`;
        return J({ ok: 1 });
      }
      if (b === 'user') {
        const dep = body.department_id ? +body.department_id : null;
        if (body.id) {
          await sql`update users set name=${body.name}, jabatan=${body.jabatan || null}, role=${body.role}, department_id=${dep}, active=${!!body.active} where id=${+body.id}`;
          if (body.password) await sql`update users set pw=${await bcrypt.hash(body.password, 10)} where id=${+body.id}`;
        } else {
          if (!body.password || body.password.length < 8) return E('Password minimal 8 karakter');
          await sql`insert into users(name,email,pw,role,jabatan,department_id) values(${body.name},${body.email},${await bcrypt.hash(body.password, 10)},${body.role},${body.jabatan || null},${dep})`;
        }
        return J({ ok: 1 });
      }
    }
    return E('Tidak ditemukan', 404);
  } catch (e) {
    const msg = String(e.message || '');
    if (msg.includes('foreign key')) return E('Data masih digunakan, tidak dapat dihapus', 409);
    if (msg.includes('duplicate')) return E('Data sudah ada', 409);
    console.error(e); return E('Terjadi kesalahan server', 500);
  }
}
export { h as GET, h as POST };
