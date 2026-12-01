// Cloudflare Pages Function: /api/routes   (D1 binding name: DB)
// GET  ?course=V35                      -> who chose which route per leg (no drawn geometry)
// GET  ?course=V35&runner=..&leg=3      -> the drawn route (segments) of one runner on one leg
// POST {course,runner,group,consent,marks:{leg:variant},custom:{leg:{segs}}} -> replace that runner's routes for the course
const COURSES = new Set(['V35','SV21','S55','S35','OPEN','S12','S14','S16','V12','V14','V16']);
const VARS = new Set(['A','B','C','★','?']);
const J = (o, st = 200, h = {}) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
const num = (x, a, b) => typeof x === 'number' && isFinite(x) && x >= a && x <= b;
const r1 = x => Math.round(x * 10) / 10;
const pt = p => Array.isArray(p) && p.length === 2 && num(p[0], -100, 6000) && num(p[1], -100, 6000);

function cleanSegs(segs) {
  if (!Array.isArray(segs) || segs.length < 1 || segs.length > 80) return null;
  const out = [];
  for (const s of segs) {
    if (!s || typeof s !== 'object') return null;
    if (s.t === 'walk') {
      if (!num(s.f, 0, 6) || !Array.isArray(s.pts) || s.pts.length < 2 || s.pts.length > 600 || !s.pts.every(pt)) return null;
      out.push({ t: 'walk', f: s.f, pts: s.pts.map(p => [r1(p[0]), r1(p[1])]), m: num(s.m, 0, 3000) ? r1(s.m) : 0 });
    } else if (s.t === 'stair') {
      if (!num(s.f, 0, 6) || !num(s.f2, 0, 6) || typeof s.wing !== 'string' || !/^[A-G]$/.test(s.wing) || !pt(s.p1) || !pt(s.p2)) return null;
      out.push({ t: 'stair', f: s.f, f2: s.f2, wing: s.wing, up: !!s.up, fl: 1, m: 0, p1: s.p1.map(r1), p2: s.p2.map(r1) });
    } else return null;
  }
  return out;
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return J({ error: 'database not configured' }, 503);
  const u = new URL(request.url), course = u.searchParams.get('course');
  if (!COURSES.has(course)) return J({ error: 'bad course' }, 400);
  const runner = u.searchParams.get('runner'), leg = u.searchParams.get('leg');
  if (runner !== null && leg !== null) {
    const r = await env.DB.prepare('SELECT custom FROM routes WHERE course=? AND runner=? AND leg=? AND variant=?').bind(course, runner, parseInt(leg, 10), '★').first();
    if (!r || !r.custom) return J({ error: 'not found' }, 404);
    return J({ segs: JSON.parse(r.custom) });
  }
  const { results } = await env.DB.prepare('SELECT runner, grp, leg, variant, ts, (custom IS NOT NULL) AS drawn FROM routes WHERE course=? ORDER BY ts DESC LIMIT 6000').bind(course).all();
  return J({ rows: results });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return J({ error: 'database not configured' }, 503);
  const url = new URL(request.url), origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return J({ error: 'bad origin' }, 403);
  const text = await request.text();
  if (text.length > 400000) return J({ error: 'too large' }, 413);
  let b; try { b = JSON.parse(text); } catch (e) { return J({ error: 'bad json' }, 400); }
  if (!b || b.consent !== true) return J({ error: 'consent required' }, 400);
  if (!COURSES.has(b.course)) return J({ error: 'bad course' }, 400);
  const runner = typeof b.runner === 'string' ? b.runner.trim() : '';
  if (runner.length < 2 || runner.length > 80) return J({ error: 'bad runner' }, 400);
  const grp = typeof b.group === 'string' ? b.group.slice(0, 20) : '';
  const marks = b.marks && typeof b.marks === 'object' ? b.marks : {};
  const custom = b.custom && typeof b.custom === 'object' ? b.custom : {};
  const legs = Object.keys(marks);
  const clear = Array.isArray(b.clear) ? b.clear.map(x => parseInt(x, 10)).filter(x => x >= 0 && x < 40).slice(0, 40) : [];
  if ((!legs.length && !clear.length) || legs.length > 40) return J({ error: 'no routes' }, 400);
  const now = Date.now();
  const last = await env.DB.prepare('SELECT MAX(ts) AS t FROM routes WHERE course=? AND runner=?').bind(b.course, runner).first();
  if (last && last.t && now - last.t < 1500) return J({ error: 'too fast, try again in a moment' }, 429);
  const stmts = clear.map(i => env.DB.prepare('DELETE FROM routes WHERE course=? AND runner=? AND leg=?').bind(b.course, runner, i));
  for (const k of legs) {
    const i = parseInt(k, 10), v = marks[k];
    if (!(i >= 0 && i < 40) || !VARS.has(v)) return J({ error: 'bad leg or variant' }, 400);
    let cj = null;
    if (v === '★') {
      const segs = cleanSegs(custom[k] && custom[k].segs);
      if (!segs) return J({ error: 'bad drawn route on leg ' + (i + 1) }, 400);
      cj = JSON.stringify(segs);
    }
    stmts.push(env.DB.prepare('INSERT OR REPLACE INTO routes (course,runner,grp,leg,variant,custom,ts) VALUES (?,?,?,?,?,?,?)').bind(b.course, runner, grp, i, v, cj, now));
  }
  stmts.push(env.DB.prepare('INSERT INTO routes_log (course,runner,ts,payload) VALUES (?,?,?,?)').bind(b.course, runner, now, text.slice(0, 20000)));
  await env.DB.batch(stmts);
  return J({ ok: true, saved: legs.length });
}
