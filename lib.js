import { neon } from '@neondatabase/serverless';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
export { bcrypt };
export const sql = (...a) => neon(process.env.DATABASE_URL)(...a);
const key = () => new TextEncoder().encode(process.env.JWT_SECRET);
export async function session() {
  const c = (await cookies()).get('pd');
  if (!c) return null;
  try { return (await jwtVerify(c.value, key())).payload; } catch { return null; }
}
export async function login(email, pw) {
  const [u] = await sql`select * from users where lower(email)=lower(${email}) and active`;
  if (!u || !(await bcrypt.compare(pw, u.pw))) return null;
  const t = await new SignJWT({ id: u.id, role: u.role }).setProtectedHeader({ alg: 'HS256' }).setExpirationTime('12h').sign(key());
  (await cookies()).set('pd', t, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 43200 });
  return u;
}
export async function logout() { (await cookies()).delete('pd'); }
