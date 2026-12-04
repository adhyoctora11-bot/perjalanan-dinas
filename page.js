'use client';
import { useState, useEffect, useCallback, useMemo } from 'react';

const api = async (path, body) => {
  const r = await fetch('/api/' + path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Gagal'), { status: r.status });
  return d;
};
const ST = { pending: ['Menunggu', 'amber'], approved: ['Disetujui', 'green'], rejected: ['Ditolak', 'red'], open: ['Open', 'red'], close: ['Close', 'green'], rutin: ['Rutin', 'blue'], incidental: ['Incidental', 'purple'] };
const Chip = ({ s }) => { const [t, c] = ST[s] || [s, 'gray']; return <span className={'chip ' + c}>{t}</span>; };
const fmt = d => d ? new Date(String(d).slice(0, 10) + 'T00:00:00').toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';
const ROLE = { admin: 'Administrator', hr: 'HR', gm: 'GM/EAM', direksi: 'Direksi', karyawan: 'Karyawan' };
const shrink = f => new Promise(res => { const i = new Image(); i.onload = () => { const k = Math.min(1, 900 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = i.width * k; c.height = i.height * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .7)); }; i.src = URL.createObjectURL(f); });

function Login({ onDone }) {
  const [f, setF] = useState({ email: '', password: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async e => { e.preventDefault(); setBusy(true); setErr(''); try { await api('login', f); onDone(); } catch (x) { setErr(x.message); setBusy(false); } };
  return <div className="login"><form onSubmit={go}><div className="logo">✈️</div><div><h1>Perjalanan Dinas & Audit</h1><p>Masuk untuk melanjutkan</p></div>
    <label>Email<input type="email" required value={f.email} onChange={e => setF({ ...f, email: e.target.value })} autoComplete="username" /></label>
    <label>Password<input type="password" required value={f.password} onChange={e => setF({ ...f, password: e.target.value })} autoComplete="current-password" /></label>
    {err && <div className="chip red" style={{ padding: 10, borderRadius: 10 }}>{err}</div>}
    <button className="btn" disabled={busy}>{busy ? 'Memproses…' : 'Masuk'}</button></form></div>;
}

const canAct = (t, me, meta) => t.status === 'pending' && (me.role === 'admin' || meta.flow.find(x => x.step === t.current_step)?.role === me.role);

function TripCard({ t, me, meta, onOpen }) {
  const steps = meta.flow;
  return <div className="card click" onClick={() => onOpen(t.id)}>
    <div className="row sp"><div className="h3">{t.branch}</div><Chip s={t.status} /></div>
    <div className="mu" style={{ marginTop: 4 }}>{me.role !== 'karyawan' && <b>{t.emp} · </b>}{fmt(t.sd)} – {fmt(t.ed)}</div>
    <div className="row" style={{ marginTop: 8 }}><Chip s={t.kind} />{t.open_findings > 0 && <span className="chip red">⚠ {t.open_findings} temuan open</span>}{t.total_tasks > 0 && <span className="chip gray">✓ {t.total_tasks - t.open_tasks}/{t.total_tasks} tugas</span>}</div>
    <div className="dots">{steps.map(s => <div key={s.step} className={'dot ' + (s.step < t.current_step || t.status === 'approved' ? 'approved' : s.step === t.current_step ? (t.status === 'rejected' ? 'rejected' : 'cur') : '')} />)}</div>
    <div className="mu" style={{ fontSize: 12 }}>{t.status === 'pending' ? 'Menunggu ' + steps.find(s => s.step === t.current_step)?.label : steps.map(s => s.label).join(' → ')}</div>
    {canAct(t, me, meta) && <div className="alert">👉 Menunggu keputusan Anda</div>}
  </div>;
}

function NewTrip({ me, meta, close, done, say }) {
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({ branch_id: '', start_date: today, end_date: today, agenda: '', kind: 'rutin' }), [busy, setBusy] = useState(false);
  const go = async e => { e.preventDefault(); setBusy(true); try { await api('trips', f); say('Pengajuan terkirim ke HR ✅'); done(); close(); } catch (x) { say(x.message, 'err'); setBusy(false); } };
  return <div className="ov" onClick={close}><form className="md" onClick={e => e.stopPropagation()} onSubmit={go}>
    <div className="row sp"><div className="h3" style={{ fontSize: 20 }}>🧳 Ajukan Perjalanan Dinas</div><button type="button" className="btn g sm" onClick={close}>✕</button></div>
    <div className="card" style={{ background: '#eef2ff', border: 0 }}><b>{me.name}</b><div className="mu">{me.jabatan || '-'} · {me.dept || '-'}</div></div>
    <label>Cabang Tujuan<select required value={f.branch_id} onChange={e => setF({ ...f, branch_id: e.target.value })}><option value="">Pilih cabang…</option>{meta.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
    <div className="row" style={{ flexWrap: 'wrap' }}><label style={{ flex: 1, minWidth: 140 }}>Mulai<input type="date" required value={f.start_date} onChange={e => setF({ ...f, start_date: e.target.value })} /></label><label style={{ flex: 1, minWidth: 140 }}>Selesai<input type="date" required min={f.start_date} value={f.end_date} onChange={e => setF({ ...f, end_date: e.target.value })} /></label></div>
    <label>Jenis Kunjungan<div className="seg"><button type="button" className={f.kind === 'rutin' ? 'on' : ''} onClick={() => setF({ ...f, kind: 'rutin' })}>🔁 Rutin</button><button type="button" className={f.kind === 'incidental' ? 'on' : ''} onClick={() => setF({ ...f, kind: 'incidental' })}>⚡ Incidental</button></div></label>
    {f.kind === 'rutin' && <div className="card" style={{ background: '#f0fdf4', border: '1px solid #bbf7d0' }}><b>Uraian tugas rutin Anda</b>{me.routine.length ? <ul style={{ margin: '6px 0 0 18px' }}>{me.routine.map((x, i) => <li key={i}>{x}</li>)}</ul> : <div className="mu">Belum diatur di Master Data.</div>}</div>}
    <label>Agenda Dinas<textarea required value={f.agenda} onChange={e => setF({ ...f, agenda: e.target.value })} placeholder="Tujuan & agenda perjalanan…" /></label>
    <button className="btn" disabled={busy}>{busy ? 'Mengirim…' : 'Kirim Pengajuan'}</button></form></div>;
}

function Detail({ id, me, meta, close, say, refresh }) {
  const [t, setT] = useState(null), [note, setNote] = useState(''), [fd, setFd] = useState({ location: '', description: '', photo: '' }), [busy, setBusy] = useState(false);
  const load = useCallback(() => api('trips/' + id).then(setT).catch(x => say(x.message, 'err')), [id, say]);
  useEffect(() => { load(); }, [load]);
  const run = async (fn, ok) => { setBusy(true); try { await fn(); if (ok) say(ok); await load(); refresh(); } catch (x) { say(x.message, 'err'); } setBusy(false); };
  if (!t) return <div className="ov"><div className="spin" /></div>;
  const mine = t.status === 'approved' && (me.role === 'admin' || t.user_id === me.id), act = canAct(t, me, meta), canClose = me.role !== 'direksi';
  const gps = () => navigator.geolocation?.getCurrentPosition(p => setFd(v => ({ ...v, location: (v.location ? v.location + ' ' : '') + `(${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)})` })), () => say('GPS tidak tersedia', 'err'));
  return <div className="ov" onClick={close}><div className="md" onClick={e => e.stopPropagation()}>
    <div className="row sp"><div><div className="h3" style={{ fontSize: 20 }}>{t.branch}</div><div className="mu">{t.emp} · {t.jabatan} · {t.dept}</div></div><button className="btn g sm" onClick={close}>✕</button></div>
    <div className="row"><Chip s={t.status} /><Chip s={t.kind} /><span className="chip gray">📅 {fmt(t.sd)} – {fmt(t.ed)}</span></div>
    <div className="card" style={{ background: '#f8fafc' }}><b>Agenda</b><div style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{t.agenda}</div></div>
    <div><div className="h3" style={{ marginBottom: 10 }}>Approval Berjenjang</div><div className="tl">
      <div><div className="bul approved">✓</div><div><b>Diajukan</b><div className="mu">{t.emp}</div></div></div>
      {t.approvals.map(a => { const lb = meta.flow.find(f => f.step === a.step)?.label, cur = t.status === 'pending' && a.step === t.current_step; return <div key={a.id}><div className={'bul ' + (a.status === 'pending' ? (cur ? 'cur' : '') : a.status)}>{a.status === 'approved' ? '✓' : a.status === 'rejected' ? '✕' : a.step}</div><div><b>Level {a.step} · {lb}</b> {a.status !== 'pending' ? <Chip s={a.status} /> : cur ? <span className="chip amber">Menunggu</span> : null}<div className="mu">{a.approver ? a.approver + ' · ' + new Date(a.acted_at).toLocaleString('id-ID') : ''}</div>{a.note && <div style={{ marginTop: 4, fontSize: 13 }}>“{a.note}”</div>}</div></div>; })}
    </div></div>
    {act && <div className="card" style={{ background: '#fffbeb', border: '1px solid #fde68a', display: 'grid', gap: 10 }}><b>Keputusan Anda</b><textarea placeholder="Catatan (wajib jika menolak)" value={note} onChange={e => setNote(e.target.value)} /><div className="row"><button className="btn ok" disabled={busy} onClick={() => run(() => api(`trips/${id}/decide`, { action: 'approve', note }), 'Disetujui ✅')}>✓ Setujui</button><button className="btn bad" disabled={busy} onClick={() => run(() => api(`trips/${id}/decide`, { action: 'reject', note }), 'Ditolak')}>✕ Tolak</button></div></div>}
    {t.tasks.length > 0 && <div><div className="h3" style={{ marginBottom: 10 }}>Checklist Tugas</div><div style={{ display: 'grid', gap: 8 }}>{t.tasks.map(k => <label key={k.id} className={'ck ' + (k.status === 'close' ? 'done' : '')} style={{ fontSize: 15, color: 'inherit', fontWeight: 500 }}><input type="checkbox" disabled={!mine || busy} checked={k.status === 'close'} onChange={e => run(() => api(`trips/${id}/tasks/${k.id}`, { status: e.target.checked ? 'close' : 'open' }))} /><span style={{ flex: 1 }}>{k.title}</span><Chip s={k.status} /></label>)}</div>{!mine && <div className="mu" style={{ marginTop: 6 }}>Checklist dapat diubah pemilik setelah perjalanan disetujui.</div>}</div>}
    <div><div className="h3" style={{ marginBottom: 10 }}>Finding ({t.findings.length})</div>
      {mine && <div className="card" style={{ background: '#f8fafc', display: 'grid', gap: 10, marginBottom: 12 }}>
        <label>Lokasi<div className="row" style={{ flexWrap: 'nowrap' }}><input value={fd.location} onChange={e => setFd({ ...fd, location: e.target.value })} placeholder="Mis. Lobby lantai 1" /><button type="button" className="btn g sm" onClick={gps}>📍</button></div></label>
        <label>Temuan<textarea value={fd.description} onChange={e => setFd({ ...fd, description: e.target.value })} /></label>
        <label>Foto<input type="file" accept="image/*" capture="environment" onChange={async e => e.target.files[0] && setFd({ ...fd, photo: await shrink(e.target.files[0]) })} /></label>
        {fd.photo && <img src={fd.photo} alt="" style={{ maxHeight: 140, borderRadius: 12, objectFit: 'cover' }} />}
        <div className="row sp"><span className="mu">Status otomatis <b>Open</b></span><button className="btn sm" disabled={busy} onClick={() => run(async () => { await api(`trips/${id}/findings`, fd); setFd({ location: '', description: '', photo: '' }); }, 'Finding tersimpan')}>+ Simpan Finding</button></div></div>}
      <div style={{ display: 'grid', gap: 10 }}>{t.findings.map(x => <div key={x.id} className="fi">{x.photo ? <img src={x.photo} alt="" /> : <div className="logo" style={{ width: 84, height: 84, background: '#eef2ff' }}>📝</div>}<div><div className="row sp"><b>📍 {x.location}</b><Chip s={x.status} /></div><div style={{ margin: '4px 0' }}>{x.description}</div><div className="row sp"><span className="mu">{new Date(x.created_at).toLocaleString('id-ID')}</span>{canClose && (me.role !== 'karyawan' || mine) && <button className="btn g sm" disabled={busy} onClick={() => run(() => api('findings/' + x.id, { status: x.status === 'open' ? 'close' : 'open' }))}>{x.status === 'open' ? 'Tutup' : 'Buka lagi'}</button>}</div></div></div>)}{!t.findings.length && <div className="mu">Belum ada finding.</div>}</div></div>
  </div></div>;
}

function Dash({ trips, me, meta, setView, onOpen }) {
  const n = s => trips.filter(t => t.status === s).length, open = trips.reduce((a, t) => a + t.open_findings, 0), todo = trips.filter(t => canAct(t, me, meta)).length;
  const S = [['g1', '🧳', trips.length, 'Total Perjalanan'], ['g2', '⏳', n('pending'), 'Menunggu Approval'], ['g3', '✅', n('approved'), 'Disetujui'], ['g4', '⚠️', open, 'Temuan Open'], ['g5', '👉', todo, 'Perlu Tindakan Anda']];
  return <><div className="stats">{S.map(([g, i, v, l]) => <div key={l} className={'st ' + g}><i>{i}</i><b>{v}</b><span>{l}</span></div>)}</div>
    <div className="row sp" style={{ marginBottom: 12 }}><div className="h3">Terbaru</div><button className="btn g sm" onClick={() => setView('trips')}>Lihat semua</button></div>
    <div className="grid">{trips.slice(0, 6).map(t => <TripCard key={t.id} t={t} me={me} meta={meta} onOpen={onOpen} />)}</div>{!trips.length && <div className="empty">Belum ada perjalanan dinas.</div>}</>;
}

function Trips({ trips, me, meta, onOpen }) {
  const [f, setF] = useState('all'), [q, setQ] = useState('');
  const list = trips.filter(t => (f === 'all' || (f === 'act' ? canAct(t, me, meta) : f === 'open' ? t.open_findings + t.open_tasks > 0 : t.status === f)) && (t.emp + t.branch + t.agenda).toLowerCase().includes(q.toLowerCase()));
  return <><input placeholder="🔍 Cari karyawan, cabang, agenda…" value={q} onChange={e => setQ(e.target.value)} style={{ marginBottom: 12 }} />
    <div className="chips">{[['all', 'Semua'], ['act', 'Perlu Tindakan'], ['pending', 'Menunggu'], ['approved', 'Disetujui'], ['rejected', 'Ditolak'], ['open', 'Masih Open']].map(([k, l]) => <button key={k} className={'fc ' + (f === k ? 'on' : '')} onClick={() => setF(k)}>{l}</button>)}</div>
    <div className="grid">{list.map(t => <TripCard key={t.id} t={t} me={me} meta={meta} onOpen={onOpen} />)}</div>{!list.length && <div className="empty">Tidak ada data.</div>}</>;
}

function Open({ me, say, onOpen }) {
  const [rows, setRows] = useState(null);
  const load = useCallback(() => api('open').then(setRows).catch(x => say(x.message, 'err')), [say]);
  useEffect(() => { load(); }, [load]);
  if (!rows) return <div className="empty">Memuat…</div>;
  return <div className="grid">{rows.map(r => <div key={r.id} className="card"><div className="row sp"><b>📍 {r.location}</b><Chip s="open" /></div><div style={{ margin: '8px 0' }}>{r.description}</div><div className="mu">{r.emp} · {r.branch} {r.has_photo && '· 📷'}</div><div className="row" style={{ marginTop: 10 }}><button className="btn g sm" onClick={() => onOpen(r.trip_id)}>Lihat perjalanan</button>{me.role !== 'direksi' && <button className="btn ok sm" onClick={async () => { try { await api('findings/' + r.id, { status: 'close' }); say('Finding ditutup'); load(); } catch (x) { say(x.message, 'err'); } }}>Tutup</button>}</div></div>)}{!rows.length && <div className="empty" style={{ gridColumn: '1/-1' }}>🎉 Tidak ada temuan open.</div>}</div>;
}

function Report({ trips, onOpen }) {
  const [q, setQ] = useState(''), [sel, setSel] = useState(null);
  const g = useMemo(() => { const m = {}; trips.forEach(t => { const x = m[t.user_id] ||= { id: t.user_id, emp: t.emp, dept: t.dept, jabatan: t.jabatan, n: 0, ok: 0, open: 0, trips: [] }; x.n++; x.ok += t.status === 'approved'; x.open += t.open_findings; x.trips.push(t); }); return Object.values(m).filter(x => (x.emp + (x.dept || '')).toLowerCase().includes(q.toLowerCase())); }, [trips, q]);
  return <><div className="row sp" style={{ marginBottom: 14 }}><input style={{ maxWidth: 360 }} placeholder="🔍 Cari karyawan / department" value={q} onChange={e => setQ(e.target.value)} /><button className="btn g" onClick={() => window.print()}>🖨️ Cetak</button></div>
    <div className="card tw"><table><thead><tr><th>Karyawan</th><th>Department</th><th>Perjalanan</th><th>Disetujui</th><th>Temuan Open</th></tr></thead><tbody>{g.map(x => [<tr key={x.id} className="cl" onClick={() => setSel(sel === x.id ? null : x.id)}><td><b>{x.emp}</b><div className="mu">{x.jabatan}</div></td><td>{x.dept || '-'}</td><td>{x.n}</td><td>{x.ok}</td><td>{x.open ? <span className="chip red">{x.open}</span> : <span className="chip green">0</span>}</td></tr>,
      sel === x.id && <tr key={x.id + 'd'}><td colSpan={5} style={{ background: '#f8f9ff' }}>{x.trips.map(t => <div key={t.id} className="row sp" style={{ padding: '8px 0', cursor: 'pointer' }} onClick={() => onOpen(t.id)}><span><b>{t.branch}</b> · {fmt(t.sd)} – {fmt(t.ed)}</span><span className="row"><Chip s={t.kind} /><Chip s={t.status} /></span></div>)}</td></tr>])}</tbody></table>{!g.length && <div className="empty">Tidak ada data.</div>}</div></>;
}

function Master({ meta, say, reload }) {
  const [tab, setTab] = useState('user'), [d, setD] = useState(null), [nm, setNm] = useState(''), [u, setU] = useState({ name: '', email: '', password: '', role: 'karyawan', jabatan: '', department_id: '' }), [rt, setRt] = useState({ id: '', text: '' });
  const load = useCallback(() => api('master').then(setD), []);
  useEffect(() => { load(); }, [load]);
  const go = async (p, b, ok) => { try { await api('master/' + p, b); say(ok || 'Tersimpan'); await load(); reload(); return true; } catch (x) { say(x.message, 'err'); } };
  if (!d) return <div className="empty">Memuat…</div>;
  const list = (k, items) => <div className="card"><div className="row" style={{ marginBottom: 12, flexWrap: 'nowrap' }}><input placeholder={'Tambah ' + (k === 'branch' ? 'cabang' : 'department')} value={nm} onChange={e => setNm(e.target.value)} /><button className="btn" onClick={async () => { if (nm.trim() && await go(k, { name: nm.trim() })) setNm(''); }}>+ Tambah</button></div>{items.map(i => <div key={i.id} className="row sp" style={{ padding: '10px 0', borderTop: '1px solid #f1f2f7' }}><span>{i.name}</span><button className="btn g sm" onClick={() => confirm('Hapus ' + i.name + '?') && go(k, { id: i.id, del: true }, 'Dihapus')}>🗑</button></div>)}</div>;
  return <><div className="chips">{[['user', '👥 Karyawan'], ['dept', '🏢 Department'], ['branch', '📍 Cabang'], ['routine', '🔁 Kunjungan Rutin']].map(([k, l]) => <button key={k} className={'fc ' + (tab === k ? 'on' : '')} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === 'dept' && list('dept', meta.departments)}{tab === 'branch' && list('branch', meta.branches)}
    {tab === 'user' && <><form className="card" style={{ display: 'grid', gap: 10, marginBottom: 16, gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))' }} onSubmit={async e => { e.preventDefault(); if (await go('user', u, 'Karyawan ditambahkan')) setU({ name: '', email: '', password: '', role: 'karyawan', jabatan: '', department_id: '' }); }}>
      <input required placeholder="Nama" value={u.name} onChange={e => setU({ ...u, name: e.target.value })} /><input required type="email" placeholder="Email" value={u.email} onChange={e => setU({ ...u, email: e.target.value })} /><input required type="password" placeholder="Password (min 8)" value={u.password} onChange={e => setU({ ...u, password: e.target.value })} /><input placeholder="Jabatan" value={u.jabatan} onChange={e => setU({ ...u, jabatan: e.target.value })} />
      <select value={u.role} onChange={e => setU({ ...u, role: e.target.value })}>{Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><select value={u.department_id} onChange={e => setU({ ...u, department_id: e.target.value })}><option value="">Department…</option>{meta.departments.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select><button className="btn">+ Tambah Karyawan</button></form>
      <div className="card tw"><table><thead><tr><th>Nama</th><th>Role</th><th>Department</th><th>Aktif</th></tr></thead><tbody>{d.users.map(x => <tr key={x.id}><td><b>{x.name}</b><div className="mu">{x.email}</div></td><td><select value={x.role} onChange={e => go('user', { ...x, role: e.target.value }, 'Role diubah')}>{Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td><td>{x.dept || '-'}</td><td><input type="checkbox" style={{ width: 20, height: 20 }} checked={x.active} onChange={e => go('user', { ...x, active: e.target.checked }, 'Status diubah')} /></td></tr>)}</tbody></table></div></>}
    {tab === 'routine' && <div className="card" style={{ display: 'grid', gap: 12 }}><select value={rt.id} onChange={e => setRt({ id: e.target.value, text: d.routine.filter(r => r.user_id == e.target.value).map(r => r.title).join('\n') })}><option value="">Pilih karyawan…</option>{d.users.filter(x => x.role === 'karyawan').map(x => <option key={x.id} value={x.id}>{x.name} — {x.dept || '-'}</option>)}</select>
      {rt.id && <><label>Tugas (satu per baris)<textarea style={{ minHeight: 140 }} value={rt.text} onChange={e => setRt({ ...rt, text: e.target.value })} /></label><button className="btn" onClick={() => go('routine', { user_id: rt.id, tasks: rt.text.split('\n') }, 'Tugas rutin disimpan')}>Simpan Tugas</button></>}</div>}</>;
}

export default function App() {
  const [me, setMe] = useState(undefined), [meta, setMeta] = useState(null), [trips, setTrips] = useState([]), [view, setView] = useState('dash'), [toast, setToast] = useState(null), [det, setDet] = useState(null), [nw, setNw] = useState(false);
  const say = useCallback((m, t = 'ok') => { setToast({ m, t }); setTimeout(() => setToast(null), 3200); }, []);
  const refresh = useCallback(() => api('trips').then(setTrips).catch(() => { }), []);
  const boot = useCallback(async () => { try { const [u, m] = await Promise.all([api('me'), api('meta')]); setMe(u); setMeta(m); refresh(); } catch { setMe(null); } }, [refresh]);
  useEffect(() => { boot(); }, [boot]);
  if (me === undefined) return <div className="boot"><div className="spin" /></div>;
  if (!me) return <Login onDone={boot} />;
  const staff = me.role !== 'karyawan';
  const nav = [['dash', '🏠', 'Dashboard'], ['trips', '🧳', 'Perjalanan'], ...(staff ? [['open', '⚠️', 'Temuan'], ['report', '📊', 'Laporan']] : []), ...(me.role === 'admin' ? [['master', '⚙️', 'Master']] : [])];
  const title = { dash: 'Dashboard', trips: 'Perjalanan Dinas', open: 'Temuan Masih Open', report: 'Laporan', master: 'Master Data' }[view];
  const out = async () => { await api('logout', {}); setMe(null); };
  return <div className="shell">
    <aside className="side"><div className="brand"><div className="logo">✈️</div><span>Perjalanan Dinas<br /><small style={{ fontWeight: 400, opacity: .8 }}>& Audit</small></span></div>
      {nav.map(([k, i, l]) => <button key={k} className={'nv ' + (view === k ? 'on' : '')} onClick={() => setView(k)} title={l}><span style={{ fontSize: 18 }}>{i}</span><span>{l}</span></button>)}
      <div className="who"><b>{me.name}</b><small>{ROLE[me.role]}{me.dept ? ' · ' + me.dept : ''}</small><button className="btn g sm" onClick={out}>Keluar</button></div></aside>
    <main><div className="top"><div><h2>{title}</h2><p>Halo, {me.name.split(' ')[0]} 👋 · {ROLE[me.role]}</p></div>
      <div className="row">{(me.role === 'karyawan' || me.role === 'admin') && <button className="btn" onClick={() => setNw(true)}>＋ Ajukan Dinas</button>}<button className="btn g sm" onClick={out} style={{ display: 'none' }} id="lo">Keluar</button></div></div>
      {view === 'dash' && <Dash trips={trips} me={me} meta={meta} setView={setView} onOpen={setDet} />}
      {view === 'trips' && <Trips trips={trips} me={me} meta={meta} onOpen={setDet} />}
      {view === 'open' && <Open me={me} say={say} onOpen={setDet} />}
      {view === 'report' && <Report trips={trips} onOpen={setDet} />}
      {view === 'master' && <Master meta={meta} say={say} reload={boot} />}
      <div className="row" style={{ justifyContent: 'center', marginTop: 24 }}><button className="btn g sm tabs-out" onClick={out}>Keluar ({me.name.split(' ')[0]})</button></div></main>
    <nav className="tabs">{nav.map(([k, i, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}><span>{i}</span>{l}</button>)}</nav>
    {nw && <NewTrip me={me} meta={meta} close={() => setNw(false)} done={() => { refresh(); setView('trips'); }} say={say} />}
    {det && <Detail id={det} me={me} meta={meta} close={() => setDet(null)} say={say} refresh={refresh} />}
    {toast && <div className={'toast ' + (toast.t === 'err' ? 'err' : '')}>{toast.m}</div>}
  </div>;
}
