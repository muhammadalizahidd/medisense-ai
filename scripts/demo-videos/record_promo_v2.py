"""
The Medisense product tour, version 2: the same scenes as record_promo.py, with a neural voice,
word-by-word subtitles, chapter cards, a progress bar, click ripples, music under the voice, and
the voice held until each page has fully loaded, so the app never looks slow.

    python scripts/demo-videos/promo_voice_v2.py
    E2E_BASE=http://localhost:3002 python scripts/demo-videos/record_promo_v2.py [--dry]

Read-only: it opens pages, tabs and the AI assistant, and never saves or changes a setting.
Output: "New Demo Videos/Medisense-Product-Tour-v2.mp4" and a matching .srt subtitle file.
"""

import argparse
import json
import pathlib
import re
import shutil
import subprocess
import time
import wave

import record_promo
from e2e_stage import BASE, staff_token
from promo_script import SCENES
from promo_voice_v2 import VOICE_DIR
from record_features_web import NO_TOUR

OUT = record_promo.OUT
NAME = "Medisense-Product-Tour-navyrail-v2"
STAGE_URL = f"{BASE}/__promo2"
FFMPEG = record_promo.FFMPEG
W, H = 1920, 1080
LEAD = 0.25  # the voice and its subtitles start this long after the page is shown
THEME = "navy-rail"

CHAPTERS = [
    ("welcome", "01", "Dashboard", "Live figures, tabs and the AI assistant"),
    ("patients", "02", "Patients", "Referral to active care, and the therapists who deliver it"),
    ("calendar", "03", "Scheduling", "Calendar, leave, reminders and exceptions"),
    ("sessions", "04", "Care delivery", "Sessions, AI notes, recordings and the therapist's day"),
    ("operations", "05", "Operations", "Work and approvals, the work agent and messages"),
    ("funding", "06", "Finance and people", "Funding, billing and HR"),
    ("reports", "07", "Reporting", "Every report, for any period"),
    ("users", "08", "Control and apps", "Roles, AI oversight and the mobile apps"),
]
CHAPTER_AT = {k: (n, t, s) for k, n, t, s in CHAPTERS}
# Scenes that stay on the page already open: their voice starts with the scene, not after a load.
SAME_PAGE = {"welcome", "visits", "dash_tabs", "ask", "referrals", "month", "outro"}

# Pages whose heading arrives before their data: wait for this text instead.
READY = {"/care/schedule/exceptions": "Resolve", "/care/schedule/reminders": "Queued",
         "/care/therapists": "Sarah Thompson", "/care/records": "All therapy types",
         "/care/sessions": "Rows per page", "/care/documentation": "Rows per page"}

STAGE = r"""<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;width:1920px;height:1080px;overflow:clip;font-family:'Segoe UI Variable Display','Segoe UI',system-ui,sans-serif;background:#0c1c22}
#bg{position:absolute;inset:0;overflow:hidden;background:linear-gradient(135deg,#e9f1f0 0%,#dfe9ec 55%,#e6eef4 100%)}
.blob{position:absolute;border-radius:50%;filter:blur(70px);opacity:.55;animation:drift 26s ease-in-out infinite alternate}
.b1{width:820px;height:820px;left:-240px;top:-260px;background:#bfe3d0}
.b2{width:760px;height:760px;right:-220px;bottom:-300px;background:#c7d9ea;animation-duration:31s}
.b3{width:520px;height:520px;left:42%;top:58%;background:#d6ece2;animation-duration:22s}
@keyframes drift{from{transform:translate(0,0) scale(1)}to{transform:translate(90px,60px) scale(1.12)}}
#cam{position:absolute;left:0;top:0;width:1920px;height:1080px;transform-origin:0 0;transition:transform 1.5s cubic-bezier(.45,0,.2,1)}
#win{position:absolute;left:204px;top:46px;width:1512px;border-radius:16px;overflow:hidden;background:#fff;box-shadow:0 40px 100px rgba(16,36,48,.28),0 0 0 1px rgba(16,36,48,.08)}
#bar{height:40px;background:#f6f7f9;display:flex;align-items:center;gap:8px;padding:0 16px;border-bottom:1px solid #e4e7ee}
.dot{width:12px;height:12px;border-radius:50%}
#url{margin-left:18px;width:560px;height:24px;border-radius:7px;background:#fff;border:1px solid #e4e7ee;font-size:13px;color:#5b6475;display:flex;align-items:center;gap:6px;padding:0 12px}
#url:before{content:'';width:9px;height:9px;border-radius:50%;background:#16a34a;opacity:.8}
#view{position:relative;width:1512px;height:945px;overflow:hidden;background:#fff}
#app{width:1440px;height:900px;border:0;transform:scale(1.05);transform-origin:0 0;display:block}
#veil{position:absolute;inset:0;background:#f3f6f7;opacity:0;transition:opacity .4s;pointer-events:none;display:flex;align-items:center;justify-content:center}
#hl{position:absolute;border:3px solid #22c55e;border-radius:14px;opacity:0;transition:left .7s cubic-bezier(.45,0,.2,1),top .7s cubic-bezier(.45,0,.2,1),width .7s cubic-bezier(.45,0,.2,1),height .7s cubic-bezier(.45,0,.2,1),opacity .4s;pointer-events:none;animation:pulse 1.8s ease-in-out infinite}
@keyframes pulse{0%,100%{box-shadow:0 0 0 6px rgba(34,197,94,.18)}50%{box-shadow:0 0 0 14px rgba(34,197,94,.06)}}
#cursor{position:absolute;left:1500px;top:700px;width:30px;height:30px;z-index:5;transition:left 1s cubic-bezier(.45,0,.2,1),top 1s cubic-bezier(.45,0,.2,1);pointer-events:none;filter:drop-shadow(0 3px 4px rgba(0,0,0,.35))}
.ripple{position:absolute;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;border:3px solid #22c55e;z-index:6;pointer-events:none;animation:rip .8s ease-out forwards}
@keyframes rip{from{transform:scale(.4);opacity:1}to{transform:scale(4.2);opacity:0}}
#title{position:absolute;left:204px;top:8px;height:30px;display:flex;align-items:center;gap:10px;color:#0f2a33;font-size:17px;font-weight:600;opacity:0;transform:translateY(-6px);transition:opacity .5s,transform .5s;z-index:8}
#title.on{opacity:1;transform:none}
#title b{font-weight:700;color:#0d7a43;letter-spacing:.14em;font-size:13px}
#title i{width:6px;height:6px;border-radius:50%;background:#94a3b8}
#subs{position:absolute;left:50%;bottom:52px;transform:translateX(-50%);max-width:1480px;z-index:8;text-align:center;opacity:0;transition:opacity .25s}
#subs.on{opacity:1}
#subs span.line{display:inline-block;background:rgba(10,24,30,.86);color:rgba(255,255,255,.55);padding:12px 26px;border-radius:14px;font-size:30px;line-height:1.35;font-weight:600;letter-spacing:.005em;box-shadow:0 12px 30px rgba(0,0,0,.25)}
#subs em{font-style:normal;transition:color .12s}
#subs em.on{color:#fff}
#subs em.now{color:#7ee2a8}
#prog{position:absolute;left:204px;right:204px;bottom:18px;height:5px;border-radius:5px;background:rgba(15,42,51,.12);z-index:8}
#prog .fill{position:absolute;left:0;top:0;bottom:0;border-radius:5px;background:#16a34a;width:0;transition:width 1s linear}
#prog .tick{position:absolute;top:-3px;width:11px;height:11px;margin-left:-5px;border-radius:50%;background:#fff;border:2px solid #9fb3ba}
#prog .tick.done{border-color:#16a34a;background:#16a34a}
#chap{position:absolute;inset:0;z-index:9;display:flex;align-items:center;padding-left:260px;background:#0c2a2e;color:#eef6f3;opacity:0;pointer-events:none;transition:opacity .55s}
#chap.on{opacity:1}
#chap .n{font-family:Georgia,serif;font-size:220px;line-height:1;color:#1f8a5a;opacity:.9;margin-right:56px;transform:translateX(-40px);transition:transform 1.1s cubic-bezier(.2,.7,.2,1)}
#chap .t{font-family:Georgia,serif;font-size:92px;transform:translateY(24px);opacity:0;transition:all .9s .15s cubic-bezier(.2,.7,.2,1)}
#chap .s{font-size:28px;opacity:0;margin-top:18px;color:#a9cbbf;transform:translateY(24px);transition:all .9s .3s cubic-bezier(.2,.7,.2,1)}
#chap .rule{height:4px;width:0;background:#22c55e;margin-top:30px;border-radius:4px;transition:width 1.2s .35s cubic-bezier(.2,.7,.2,1)}
#chap.on .n{transform:none}#chap.on .t,#chap.on .s{opacity:1;transform:none}#chap.on .rule{width:220px}
#card{position:absolute;inset:0;z-index:10;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:#0c2a2e;color:#f1f5f2;transition:opacity 1s}
#card .ring{position:absolute;border-radius:50%;border:2px solid rgba(34,197,94,.22);animation:grow 9s ease-out infinite}
@keyframes grow{from{width:120px;height:120px;opacity:1}to{width:1500px;height:1500px;opacity:0}}
#card .logo{width:96px;height:96px;border-radius:26px;background:#16a34a;display:flex;align-items:center;justify-content:center;box-shadow:0 20px 50px rgba(22,163,74,.35);animation:rise 1.2s cubic-bezier(.2,.7,.2,1) both}
#card .e{font-size:16px;letter-spacing:.34em;text-transform:uppercase;opacity:.7;margin-top:34px;animation:rise 1.2s .2s cubic-bezier(.2,.7,.2,1) both}
#card .t{font-family:Georgia,serif;font-size:96px;margin-top:14px;animation:rise 1.2s .35s cubic-bezier(.2,.7,.2,1) both}
#card .s{margin-top:20px;font-size:27px;opacity:.78;max-width:1100px;line-height:1.45;animation:rise 1.2s .5s cubic-bezier(.2,.7,.2,1) both}
@keyframes rise{from{opacity:0;transform:translateY(30px)}to{opacity:1;transform:none}}
</style></head><body>
<div id="bg"><div class="blob b1"></div><div class="blob b2"></div><div class="blob b3"></div></div>
<div id="cam"><div id="win"><div id="bar"><span class="dot" style="background:#ff5f57"></span><span class="dot" style="background:#febc2e"></span><span class="dot" style="background:#28c840"></span><div id="url">medisense-mu.vercel.app</div></div>
<div id="view"><iframe id="app"></iframe><div id="veil"></div><div id="hl"></div></div></div>
<svg id="cursor" viewBox="0 0 24 24"><path d="M4 2l15 11-6.5 1.2L16 21l-3 1.4-3.4-7L4 19z" fill="#0f172a" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg></div>
<div id="title"><b></b><i></i><span></span></div>
<div id="subs"></div>
<div id="prog"><div class="fill"></div></div>
<div id="chap"><div class="n"></div><div><div class="t"></div><div class="s"></div><div class="rule"></div></div></div>
<div id="card"><div class="ring"></div><div class="ring" style="animation-delay:3s"></div><div class="ring" style="animation-delay:6s"></div>
<div class="logo"><svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/></svg></div>
<div class="e"></div><div class="t"></div><div class="s"></div></div>
<script>
const $ = id => document.getElementById(id);
const VIEW_X = 204, VIEW_Y = 86, K = 1.05;
const doc = () => $('app').contentDocument;
function visible(el){ const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden'; }
function find(text, sel){
  const d = doc(); if (!d) return null; const want = text.toLowerCase();
  let best = null, area = Infinity;
  for (const el of d.querySelectorAll(sel || 'button,a,h1,h2,h3,label,span,p,div,section,input,[role=tab]')) {
    const words = (el.getAttribute('placeholder') || el.getAttribute('aria-label') && el.tagName==='SECTION' && el.getAttribute('aria-label') || el.innerText || '').trim().toLowerCase();
    if (!words.startsWith(want) || !visible(el)) continue;
    const r = el.getBoundingClientRect(), a = r.width * r.height;
    if (a < area) { area = a; best = el; }
  }
  return best;
}
function union(texts, pad){
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, n = 0;
  for (const t of texts) { const el = typeof t === 'string' ? find(t) : t; if (!el) continue; n++;
    const r = el.getBoundingClientRect(); x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); }
  if (!n) return null; pad = pad ?? 14;
  return { x: (x0 - pad) * K, y: (y0 - pad) * K, w: (x1 - x0 + 2 * pad) * K, h: (y1 - y0 + 2 * pad) * K };
}
let subTimer = null;
// The stage never scrolls, whatever happens inside the app.
window.addEventListener('scroll', () => { if (window.scrollX || window.scrollY) window.scrollTo(0, 0); }, { passive: true });
window.promo = {
  go(path){ $('app').src = path; $('url').textContent = 'medisense-mu.vercel.app' + (path === '/' ? '' : path); },
  veil(on){ $('veil').style.opacity = on ? '1' : '0'; },
  has(text){ return Boolean(find(text)); },
  quiet(){ const d = doc(); if (!d || d.readyState !== 'complete') return false; const m = d.querySelector('main') || d.body; if (!m) return false;
    if (m.querySelector('.animate-pulse, [aria-busy="true"]')) return false;
    return [...d.images].every(i => i.complete); },
  // Scrolls the app only: scrollIntoView would also move this stage and show its dark backdrop.
  reveal(text){ const el = find(text); if (!el) return false; const w = $('app').contentWindow; const r = el.getBoundingClientRect();
    w.scrollBy({ top: r.top - w.innerHeight / 2 + r.height / 2, behavior: 'smooth' }); return true; },
  scroll(y){ $('app').contentWindow.scrollTo({ top: y, behavior: 'smooth' }); },
  mark(texts, pad){ const r = union(texts, pad); const hl = $('hl');
    if (!r) { hl.style.opacity = '0'; return null; }
    Object.assign(hl.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', opacity: '1' }); return r; },
  unmark(){ $('hl').style.opacity = '0'; },
  zoom(texts, scale, pad){ const r = union(texts, pad ?? 30);
    if (!r) return false; const cx = VIEW_X + r.x + r.w / 2, cy = VIEW_Y + r.y + r.h / 2;
    const s = scale || Math.min(1.9, 0.62 * 1920 / r.w, 0.6 * 1080 / r.h);
    let tx = 960 - s * cx, ty = 520 - s * cy;
    tx = Math.min(0, Math.max(1920 - s * 1920, tx)); ty = Math.min(0, Math.max(1080 - s * 1080, ty));
    $('cam').style.transform = `translate(${tx}px, ${ty}px) scale(${s})`; return true; },
  wide(){ $('cam').style.transform = 'none'; },
  point(text, dx, dy){ const r = union([text], 0); if (!r) return false;
    $('cursor').style.left = (VIEW_X + r.x + r.w * (dx ?? 0.5)) + 'px'; $('cursor').style.top = (VIEW_Y + r.y + r.h * (dy ?? 0.55)) + 'px'; return true; },
  ripple(text){ const r = union([text], 0); if (!r) return false; this.point(text);
    setTimeout(() => { const d = document.createElement('div'); d.className = 'ripple';
      d.style.left = (VIEW_X + r.x + r.w / 2) + 'px'; d.style.top = (VIEW_Y + r.y + r.h * 0.55) + 'px';
      $('cam').appendChild(d); setTimeout(() => d.remove(), 900); }, 650); return true; },
  cap(text, chapter){ const c = $('title'); if (!text) { c.classList.remove('on'); return; }
    c.querySelector('b').textContent = chapter || ''; c.querySelector('span').textContent = text; c.classList.add('on'); },
  card(e, t, s){ const c = $('card'); c.querySelector('.e').textContent = e; c.querySelector('.t').textContent = t; c.querySelector('.s').textContent = s;
    c.style.display = 'flex'; for (const k of c.querySelectorAll('.logo,.e,.t,.s')) { k.style.animation = 'none'; k.offsetHeight; k.style.animation = ''; }
    c.style.opacity = '1'; },
  lift(){ $('card').style.opacity = '0'; },
  chapter(n, t, s){ const c = $('chap'); c.querySelector('.n').textContent = n; c.querySelector('.t').textContent = t; c.querySelector('.s').textContent = s; c.classList.add('on'); },
  chapterOff(){ $('chap').classList.remove('on'); },
  ticks(list){ const p = $('prog'); for (const f of list) { const d = document.createElement('div'); d.className = 'tick'; d.style.left = (f * 100) + '%'; d.dataset.f = f; p.appendChild(d); } },
  progress(f){ $('prog').querySelector('.fill').style.width = (f * 100) + '%';
    for (const t of $('prog').querySelectorAll('.tick')) t.classList.toggle('done', Number(t.dataset.f) <= f + 1e-6); },
  subs(cues, lead){ if (subTimer) cancelAnimationFrame(subTimer); const box = $('subs'); const t0 = performance.now() + lead * 1000; let shown = -1;
    const tick = () => { const t = (performance.now() - t0) / 1000;
      let i = cues.findIndex(c => t >= c.start - 0.05 && t <= c.end + 0.35);
      if (i < 0 && t > (cues.length ? cues[cues.length - 1].end + 0.35 : 0)) { box.classList.remove('on'); subTimer = null; return; }
      if (i >= 0) { if (i !== shown) { shown = i;
          box.innerHTML = '<span class="line">' + cues[i].words.map(w => `<em>${w.w.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</em>`).join(' ') + '</span>'; box.classList.add('on'); }
        const ems = box.querySelectorAll('em'); cues[i].words.forEach((w, k) => { const on = t >= w.t; ems[k].classList.toggle('on', on);
          ems[k].classList.toggle('now', on && (k === cues[i].words.length - 1 ? t <= cues[i].end : t < cues[i].words[k + 1].t)); }); }
      else box.classList.remove('on');
      subTimer = requestAnimationFrame(tick); };
    subTimer = requestAnimationFrame(tick); },
};
</script></body></html>"""


class Promo2(record_promo.Promo):
    """The v1 scenes, timed so each line of voice starts only once its page is fully shown."""

    def __init__(self, page, ctx, dry, lengths, cues):
        super().__init__(page, ctx, dry)
        self.lengths, self.cues = lengths, cues
        self.voice_at: float | None = None
        self.key = ""
        self.caption = ""
        self.chapter_since: float | None = None
        self.index = 0
        self.total = sum(lengths.values())
        self.elapsed = 0.0

    def start_voice(self):
        if self.voice_at is not None:
            return
        if self.chapter_since is not None:
            left = 2.8 - (time.time() - self.chapter_since)
            if left > 0:
                self.p.wait_for_timeout(left * 1000)
            self.js("promo.chapterOff()")
            self.p.wait_for_timeout(500)
            self.chapter_since = None
        self.voice_at = time.time()
        self.marks.append((self.key, self.voice_at - self.t0))
        chap = next((n for k, n, _t, _s in reversed(CHAPTERS) if [s[0] for s in SCENES].index(k) <= self.index), "")
        self.js("([c, n]) => promo.cap(c, n)", self.caption, chap)
        self.js("([c, l]) => promo.subs(c, l)", self.cues.get(self.key, []), LEAD)
        self.js("f => promo.progress(f)", min(1, (self.elapsed + self.lengths[self.key]) / self.total))

    def go(self, path: str, ready: str, veil=True):
        if veil and self.chapter_since is None:
            self.js("promo.veil(true)")
            self.p.wait_for_timeout(450)
        self.js("p => promo.go(p)", path)
        want = READY.get(path, ready)
        deadline = time.time() + 90
        while time.time() < deadline and not (self.js("t => promo.has(t)", want) and self.js("promo.quiet()")):
            self.p.wait_for_timeout(300)
        if time.time() >= deadline:
            print(f"  not ready: {path} ({want})")
        # Let charts draw and fonts settle before anyone sees it.
        self.p.wait_for_timeout(1400)
        self.js("promo.veil(false)")
        self.p.wait_for_timeout(450)
        self.start_voice()

    def click(self, role: str, name: str):
        self.js("t => promo.ripple(t)", name)
        self.p.wait_for_timeout(700)
        super().click(role, name)

    def scene(self, key: str, caption: str, length: float, body):
        self.key, self.caption, self.voice_at = key, caption, None
        print(f"scene {key} at {time.time() - self.t0:.0f}s", flush=True)
        self.js("promo.cap('')")
        if key in CHAPTER_AT:
            n, t, s = CHAPTER_AT[key]
            self.js("([n, t, s]) => promo.chapter(n, t, s)", n, t, s)
            self.chapter_since = time.time()
        if key in SAME_PAGE:
            self.start_voice()
        body()
        self.start_voice()  # no-op when the voice already started
        rest = self.voice_at + LEAD + length + 0.7 - time.time()
        if rest > 0:
            self.wait(rest)
        self.elapsed += length
        self.index += 1
        self.js("promo.unmark()")


def mix(marks, lengths, total: float, offset: float, path: pathlib.Path):
    """The voice track at 48 kHz: each line placed where its scene's voice started on screen."""
    rate = 48000
    track = bytearray(int((total + offset + 2) * rate) * 2)
    for key, at in marks:
        with wave.open(str(VOICE_DIR / f"{key}.wav")) as w:
            data = w.readframes(w.getnframes())
        start = int((at + offset + LEAD) * rate) * 2
        track[start:start + len(data)] = data[: max(0, len(track) - start)]
    with wave.open(str(path), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(bytes(track))


def srt(marks, cues, offset: float, path: pathlib.Path):
    def ts(x):
        ms = int(round(x * 1000))
        return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"
    n, rows = 0, []
    for key, at in marks:
        for c in cues.get(key, []):
            n += 1
            base = at + offset + LEAD
            rows.append(f"{n}\n{ts(base + c['start'])} --> {ts(base + c['end'] + 0.3)}\n{c['text']}\n")
    path.write_text("\n".join(rows), encoding="utf-8")


def music(seconds: float, path: pathlib.Path):
    """A soft ambient pad (four slow chords with reverb), made by ffmpeg in seconds."""
    chords = [(130.81, 164.81, 196.0, 246.94), (110.0, 130.81, 164.81, 196.0),
              (87.31, 110.0, 130.81, 164.81), (98.0, 123.47, 146.83, 196.0)]
    parts = []
    for i, ch in enumerate(chords):
        seg = path.parent / f"pad{i}.wav"
        expr = "+".join(f"{0.9 if k else 0.6}*sin(2*PI*{f}*t)+0.25*sin(2*PI*{f * 2.003}*t)" for k, f in enumerate(ch))
        subprocess.run([str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i",
                        f"aevalsrc=0.05*({expr})*(0.75+0.25*sin(2*PI*0.25*t)):s=48000:d=8",
                        "-af", "afade=t=in:d=2.2,afade=t=out:st=5.6:d=2.4", str(seg)], check=True)
        parts.append(seg)
    loop = path.parent / "pad-loop.wav"
    subprocess.run([str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error",
                    *sum((["-i", str(p)] for p in parts), []),
                    "-filter_complex", "[0][1]acrossfade=d=2[a];[a][2]acrossfade=d=2[b];[b][3]acrossfade=d=2[c]",
                    "-map", "[c]", str(loop)], check=True)
    subprocess.run([str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error", "-stream_loop", "-1", "-i", str(loop),
                    "-t", f"{seconds:.2f}",
                    "-af", f"aecho=0.8:0.6:180|330:0.35|0.22,lowpass=f=2400,highpass=f=60,"
                           f"afade=t=in:d=3,afade=t=out:st={max(0, seconds - 5):.2f}:d=5,volume=0.9",
                    "-ar", "48000", "-ac", "2", str(path)], check=True)


def duration(media: pathlib.Path) -> float:
    probe = subprocess.run([str(FFMPEG), "-i", str(media)], capture_output=True, text=True).stderr
    line = next(l for l in probe.splitlines() if "Duration" in l)
    h, m, s = line.split("Duration:")[1].split(",")[0].strip().split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)


def main():
    from playwright.sync_api import sync_playwright

    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true")
    a = ap.parse_args()
    lengths = json.loads((VOICE_DIR / "lengths.json").read_text())
    cues = json.loads((VOICE_DIR / "cues.json").read_text())
    OUT.mkdir(exist_ok=True)
    tmp = OUT / f".tmp-{NAME}"
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(exist_ok=True)
    # The signed-in person's saved appearance wins over the device's, so hold the theme on <html>
    # for the whole take instead (nobody's saved setting changes).
    theme = (
        "(()=>{const T='" + THEME + "';"
        "try{Object.defineProperty(window,'__MS_APPEARANCE__',{get(){return {theme:T,accent:'paired'}},set(){},configurable:false})}catch(e){}"
        "try{localStorage.setItem('ms-appearance',JSON.stringify({theme:T,accent:'paired'}))}catch(e){}"
        "const fix=()=>{const h=document.documentElement;if(!h||location.pathname==='/__promo2')return;"
        "if(h.getAttribute('data-theme')!==T)h.setAttribute('data-theme',T);"
        "if(h.getAttribute('data-scheme')!=='light')h.setAttribute('data-scheme','light');"
        "if(h.getAttribute('data-accent')!=='paired')h.setAttribute('data-accent','paired');};"
        "setInterval(fix,100);document.addEventListener('DOMContentLoaded',fix);})();"
    )
    neil = staff_token("neil.hensley@medisense.test")
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=["--autoplay-policy=no-user-gesture-required", "--lang=en-AU"])
        # Warm every page once, unrecorded, so the server has it ready.
        warm = b.new_context(viewport={"width": 1440, "height": 900})
        warm.add_init_script(NO_TOUR)
        warm.add_init_script(theme)
        wp = warm.new_page()
        for who, paths in (("neil.hensley@medisense.test", ["/", "/care", "/care/therapists", "/care/schedule",
                                                            "/care/schedule/resources", "/care/schedule/reminders",
                                                            "/care/schedule/exceptions", "/care/sessions",
                                                            "/care/documentation", "/telehealth/recordings",
                                                            "/care/records", "/care/operations", "/care/ai-agent",
                                                            "/care/messages", "/care/funding", "/care/billing",
                                                            "/care/hr", "/care/reports", "/care/reports/system/types",
                                                            "/care/reports/system/therapy", "/care/users",
                                                            "/care/ai-oversight"]),
                           ("sarah.thompson@medisense.test", ["/therapist/today", "/therapist/ai"])):
            warm.add_cookies([{"name": "medisense_session", "value": staff_token(who), "url": BASE}])
            for path in paths:
                try:
                    wp.goto(BASE + path, timeout=180000)
                    wp.wait_for_timeout(3500)
                except Exception as error:
                    print("warm-up note:", path, str(error).splitlines()[0][:80])
        warm.close()

        extra = {} if a.dry else {"record_video_dir": str(tmp), "record_video_size": {"width": W, "height": H}}
        ctx = b.new_context(viewport={"width": W, "height": H}, locale="en-AU", timezone_id="Australia/Brisbane", **extra)
        ctx.add_init_script(NO_TOUR)
        ctx.add_init_script(theme)
        ctx.route(STAGE_URL, lambda r: r.fulfill(status=200, content_type="text/html; charset=utf-8", body=STAGE))
        ctx.add_cookies([{"name": "medisense_session", "value": neil, "url": BASE}])
        page = ctx.new_page()
        page.goto(STAGE_URL)
        pr = Promo2(page, ctx, a.dry, lengths, cues)
        keys = [s[0] for s in SCENES]
        acc, ticks = 0.0, []
        for k in keys:
            if k in CHAPTER_AT:
                ticks.append(acc / pr.total)
            acc += lengths[k]
        pr.js("t => promo.ticks(t)", ticks)
        ok = True
        try:
            record_promo.run(pr, lengths)
            pr.js("promo.cap('')")
        except Exception as error:
            ok = False
            print("stopped:", str(error).splitlines()[0][:160])
        total = time.time() - pr.t0
        video = page.video
        ctx.close()
        video_path = video.path() if video and not a.dry else None
        b.close()
    print("scenes:", [(k, round(t, 1)) for k, t in pr.marks])
    if a.dry or not video_path:
        print("dry run", "ok" if ok else "stopped", f"{total:.0f}s")
        return
    raw = tmp / "raw.webm"
    pathlib.Path(video_path).rename(raw)
    # The recording starts a moment before t0; shift voice and subtitles by that much.
    length = duration(raw)
    offset = max(0.0, length - total)
    print(f"video {length:.2f}s, script {total:.2f}s, offset {offset:.2f}s")
    voice = tmp / "voice.wav"
    mix(pr.marks, lengths, length, offset, voice)
    bed = tmp / "music.wav"
    music(length, bed)
    # Not named after the video: players such as VLC load a same-named .srt on their own, which
    # would show the subtitles twice (they are already drawn into the picture).
    srt(pr.marks, cues, offset, OUT / "Captions - Product Tour v2.srt")
    final = OUT / f"{NAME}{'' if ok else '-incomplete'}.mp4"
    subprocess.run([str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error", "-i", str(raw), "-i", str(voice), "-i", str(bed),
                    "-filter_complex",
                    "[1:a]aformat=channel_layouts=stereo,asplit=2[v1][v2];"
                    "[2:a]volume=0.20[m];[m][v1]sidechaincompress=threshold=0.03:ratio=8:attack=30:release=600[duck];"
                    "[v2][duck]amix=inputs=2:normalize=0,alimiter=limit=0.95[a];"
                    f"[0:v]fade=t=in:d=0.8,fade=t=out:st={max(0, length - 1.5):.2f}:d=1.5,fps=30[v]",
                    "-map", "[v]", "-map", "[a]",
                    "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", str(final)], check=True)
    shutil.rmtree(tmp, ignore_errors=True)
    print(f"Saved {final} ({length:.0f}s)")


if __name__ == "__main__":
    main()
