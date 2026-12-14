// Student ID: NS-<SCHOOLCODE>-0001 for a school's students (each school counts from 0001) and NS-IND-0001 for everyone who comes on their own.
const pad = n => String(n).padStart(4, '0');
export const prefixFor = code => 'NS-' + String(code || 'IND').toUpperCase().replace(/[^A-Z0-9]/g, '');

async function nextSeq(pool, prefix) {
  for (let i = 0; i < 4; i++) {
    const u = await pool.query('UPDATE cd_id_seq SET last = last + 1 WHERE prefix=$1 RETURNING last', [prefix]);
    if (u.rows[0]) return Number(u.rows[0].last);
    try { await pool.query('INSERT INTO cd_id_seq (prefix,last) VALUES ($1,1)', [prefix]); return 1; } catch (e) { /* another request created it first: try the update again */ }
  }
  throw new Error('Could not number the student.');
}

// Give a lead its Student ID (once). Safe to call again: a lead that already has one keeps it.
export async function assignStudentCode(pool, leadId) {
  const lead = (await pool.query('SELECT id, school_id, student_code FROM cd_leads WHERE id=$1', [leadId])).rows[0];
  if (!lead) return null;
  if (lead.student_code) return lead.student_code;
  let code = 'IND';
  if (lead.school_id) { const sc = (await pool.query('SELECT code FROM cd_schools WHERE id=$1', [lead.school_id])).rows[0]; if (sc && sc.code) code = sc.code; }
  const prefix = prefixFor(code);
  for (let i = 0; i < 5; i++) {
    const id = prefix + '-' + pad(await nextSeq(pool, prefix));
    try {
      const r = await pool.query('UPDATE cd_leads SET student_code=$2 WHERE id=$1 AND student_code IS NULL RETURNING student_code', [leadId, id]);
      return r.rows[0] ? r.rows[0].student_code : (await pool.query('SELECT student_code FROM cd_leads WHERE id=$1', [leadId])).rows[0].student_code;
    } catch (e) { /* that number is taken: use the next one */ }
  }
  return null;
}
// Number every lead that has no ID yet, oldest first (runs at start-up; cheap when there is nothing to do).
export async function backfillStudentCodes(pool) {
  const rows = (await pool.query('SELECT id FROM cd_leads WHERE student_code IS NULL ORDER BY id')).rows;
  for (const r of rows) await assignStudentCode(pool, r.id);
  return rows.length;
}
