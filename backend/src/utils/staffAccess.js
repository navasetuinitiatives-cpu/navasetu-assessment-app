// Blocking and unblocking staff. Takes the database as an argument so it can be tested on its own.
export const SAHIL_EMAIL = 'navasetuinitiatives@gmail.com';
export const PROTECTED_STAFF = [SAHIL_EMAIL, 'jasrotiavibhuti@gmail.com'];
const LEAD_TABLES = ['users', 'cd_leads', 'schools', 'crm_leads', 'cd_school_leads'];

// Returns { status, body }. Blocks the account and moves every lead it holds to Sahil.
export async function blockStaff(pool, actorId, targetId) {
  const t = (await pool.query("SELECT id, email, role FROM users WHERE id = $1 AND role IN ('platform_admin','counsellor')", [targetId])).rows[0];
  if (!t) return { status: 404, body: { error: 'Staff member not found' } };
  if (t.id === actorId) return { status: 400, body: { error: "You can't block your own account" } };
  if (PROTECTED_STAFF.includes(String(t.email).toLowerCase())) return { status: 400, body: { error: 'This account cannot be blocked' } };
  const sahil = (await pool.query("SELECT id FROM users WHERE LOWER(email) = $1 AND role = 'platform_admin'", [SAHIL_EMAIL])).rows[0];
  if (!sahil) return { status: 500, body: { error: "Sahil's account was not found, so leads could not be reassigned. Nothing was changed." } };
  let moved = 0;
  for (const tb of LEAD_TABLES) {
    const r = await pool.query(`UPDATE ${tb} SET assigned_to = $1 WHERE assigned_to = $2 RETURNING 1`, [sahil.id, t.id]).catch(() => ({ rows: [] }));
    moved += r.rows.length;
  }
  await pool.query("UPDATE users SET status = 'inactive' WHERE id = $1", [t.id]);
  return { status: 200, body: { success: true, leadsMoved: moved, movedTo: 'Sahil Thakur' } };
}

export async function unblockStaff(pool, targetId) {
  const r = await pool.query("UPDATE users SET status = 'active' WHERE id = $1 AND role IN ('platform_admin','counsellor') RETURNING id", [targetId]);
  if (!r.rows.length) return { status: 404, body: { error: 'Staff member not found' } };
  return { status: 200, body: { success: true, note: 'Login restored. Their earlier leads stay with Sahil until you allot them.' } };
}
