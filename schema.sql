-- Sudah dijalankan di Neon (project: perjalanan-dinas). Disimpan sebagai dokumentasi.
create extension if not exists pgcrypto;
create table departments(id serial primary key, name text unique not null);
create table branches(id serial primary key, name text unique not null);
create table users(id serial primary key, name text not null, email text unique not null, pw text not null, role text not null check (role in ('admin','hr','gm','direksi','karyawan')), jabatan text, department_id int references departments(id), active boolean not null default true);
create table routine_tasks(id serial primary key, user_id int not null references users(id) on delete cascade, title text not null, sort int not null default 0);
create table approval_flow(step int primary key, role text not null, label text not null); -- jenjang approval: ubah di sini
create table trips(id serial primary key, user_id int not null references users(id), branch_id int not null references branches(id), start_date date not null, end_date date not null, agenda text not null, kind text not null check (kind in ('rutin','incidental')), status text not null default 'pending' check (status in ('pending','approved','rejected')), current_step int not null default 1, created_at timestamptz not null default now());
create table approvals(id serial primary key, trip_id int not null references trips(id) on delete cascade, step int not null, role text not null, status text not null default 'pending', approver_id int references users(id), note text, acted_at timestamptz, unique(trip_id, step));
create table trip_tasks(id serial primary key, trip_id int not null references trips(id) on delete cascade, title text not null, status text not null default 'open' check (status in ('open','close')));
create table findings(id serial primary key, trip_id int not null references trips(id) on delete cascade, location text not null, description text not null, photo text, status text not null default 'open' check (status in ('open','close')), created_by int references users(id), created_at timestamptz not null default now());
insert into approval_flow values (1,'hr','HR'),(2,'gm','GM/EAM');
