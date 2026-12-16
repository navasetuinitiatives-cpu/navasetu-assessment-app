// Live check of the official exam and college websites behind every exam shown in the app.
// It visits each official page, records whether it opened, and remembers the dates printed on it.
// When the dates on a page change, that exam is flagged "review" until a staff member confirms it.
// It cannot read the meaning of a notice: it tells staff where to look.
import crypto from 'crypto';

const EXTRA = [
  { id: 'upsc', n: 'UPSC examinations (NDA, CDS, Civil Services)', u: 'https://www.upsc.gov.in/active-examinations/' },
  { id: 'navy', n: 'Indian Navy 10+2 B.Tech cadet entry', u: 'https://www.joinindiannavy.gov.in/' },
  { id: 'nirf', n: 'NIRF India Rankings', u: 'https://www.nirfindia.org/' },
  { id: 'library', n: 'NavaSetu career library', u: 'https://navasetu.edumilestones.com/global-career-library/' }
];
const MON = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const D1 = new RegExp('\\b\\d{1,2}(?:st|nd|rd|th)?\\s+' + MON + ',?\\s+20\\d\\d\\b', 'gi');
const D2 = new RegExp('\\b' + MON + '\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+20\\d\\d\\b', 'gi');
const sha = t => crypto.createHash('sha256').update(t).digest('hex').slice(0, 16);

export async function watchList() {
  await import('../../public/exam-guide.js');
  const E = globalThis.NSEXAMS;
  const seen = new Set(), out = [];
  [...E.all.map(x => ({ id: x.id, n: x.n, u: x.u })), ...EXTRA].forEach(x => { if (x.u && !seen.has(x.id)) { seen.add(x.id); out.push(x); } });
  return out;
}

export function readPage(html) {
  const text = String(html).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const title = (String(html).match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
  const dates = [...new Set([...(text.match(D1) || []), ...(text.match(D2) || [])].map(d => d.toLowerCase().replace(/\s+/g, ' ')))].sort();
  const years = (text.match(/\b20[2-3]\d\b/g) || []).map(Number);
  return { title: title.replace(/\s+/g, ' ').trim().slice(0, 160), dates, maxYear: years.length ? Math.max(...years) : null, textHash: sha(text), dateSig: sha(dates.join('|')) };
}

async function fetchPage(url) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (compatible; NavaSetuExamWatch/1.0; +https://www.navasetu.online)', accept: 'text/html,*/*' } });
    const buf = (await r.text()).slice(0, 1500000);
    return { status: r.status, html: buf };
  } finally { clearTimeout(t); }
}

let running = false;
export const isRunning = () => running;

export async function checkOne(pool, x, fetcher = fetchPage) {
  const prev = (await pool.query('SELECT * FROM exam_watch WHERE exam_id=$1', [x.id])).rows[0];
  let status = 0, note = '', page = null;
  try {
    const r = await fetcher(x.u); status = r.status;
    if (status >= 200 && status < 400) page = readPage(r.html); else note = 'The page answered with code ' + status + '. Some official sites block automatic visits: open it yourself.';
  } catch (e) { note = 'Could not open the page (' + (e.name === 'AbortError' ? 'timed out' : (e.cause && e.cause.code) || e.message) + ').'; }
  const ok = !!page;
  if (!prev) {
    await pool.query(`INSERT INTO exam_watch (exam_id,name,url,status,ok,title,text_hash,date_sig,dates,max_year,checked_at,review_status,note)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,CURRENT_TIMESTAMP,'ok',$11)`,
      [x.id, x.n, x.u, status, ok, page ? page.title : '', page ? page.textHash : '', page ? page.dateSig : '', page ? page.dates.slice(0, 12).join('; ') : '', page ? page.maxYear : null, note]);
    return { id: x.id, ok, changed: false };
  }
  const changed = ok && prev.date_sig && page.dateSig !== prev.date_sig;
  await pool.query(`UPDATE exam_watch SET name=$2,url=$3,status=$4,ok=$5,title=$6,text_hash=$7,date_sig=$8,dates=$9,max_year=$10,checked_at=CURRENT_TIMESTAMP,
      review_status=$11,changed_at=$12,note=$13 WHERE exam_id=$1`,
    [x.id, x.n, x.u, status, ok, ok ? page.title : prev.title, ok ? page.textHash : prev.text_hash, ok ? page.dateSig : prev.date_sig, ok ? page.dates.slice(0, 12).join('; ') : prev.dates, ok ? page.maxYear : prev.max_year,
      changed ? 'review' : prev.review_status, changed ? new Date() : prev.changed_at, note]);
  return { id: x.id, ok, changed: !!changed };
}

export async function runWatch(pool, fetcher) {
  if (running) return { skipped: true };
  running = true;
  try {
    const list = await watchList(), res = [];
    for (let i = 0; i < list.length; i += 4) res.push(...await Promise.all(list.slice(i, i + 4).map(x => checkOne(pool, x, fetcher))));
    return { checked: res.length, unreachable: res.filter(r => !r.ok).length, changed: res.filter(r => r.changed).length };
  } finally { running = false; }
}
