"""
"Medisense in three minutes": a narrated product video in a browser frame, with camera zooms,
highlights, a cursor and captions, timed to the voice lines from promo_voice.py.

    python scripts/demo-videos/promo_voice.py
    E2E_BASE=http://localhost:3002 python scripts/demo-videos/record_promo.py [--dry]

Read-only: it opens pages, tabs and the AI assistant, and never saves or changes a setting.
The output is an MP4 (H.264 + AAC) in "New Demo Videos".
"""

import argparse
import json
import pathlib
import re
import shutil
import subprocess
import time
import wave

from e2e_stage import BASE, staff_token
from promo_script import SCENES
from promo_voice import VOICE_DIR
from record_features_web import NO_TOUR, ROOT

OUT = ROOT / "New Demo Videos"
NAME = "Medisense-in-3-Minutes"
STAGE_URL = f"{BASE}/__promo"
FFMPEG = pathlib.Path.home() / "AppData/Local/Microsoft/WinGet/Links/ffmpeg.exe"
W, H = 1920, 1080

# The app sits in a browser window (scaled 1.05) on a soft background; the camera moves the lot.
STAGE = r"""<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;width:1920px;height:1080px;overflow:hidden;font-family:'Segoe UI',system-ui,sans-serif}
body{background:radial-gradient(1400px 900px at 25% 15%,#f1f5fb,#dde5f1)}
#cam{position:absolute;left:0;top:0;width:1920px;height:1080px;transform-origin:0 0;transition:transform 1.4s cubic-bezier(.45,0,.2,1)}
#win{position:absolute;left:204px;top:46px;width:1512px;border-radius:14px;overflow:hidden;background:#fff;box-shadow:0 30px 80px rgba(30,45,80,.22),0 0 0 1px rgba(30,45,80,.08)}
#bar{height:40px;background:#f5f6f9;display:flex;align-items:center;gap:8px;padding:0 16px;border-bottom:1px solid #e4e7ee}
.dot{width:12px;height:12px;border-radius:50%}
#url{margin-left:18px;width:560px;height:24px;border-radius:7px;background:#fff;border:1px solid #e4e7ee;font-size:13px;color:#5b6475;display:flex;align-items:center;padding:0 12px}
#view{position:relative;width:1512px;height:945px;overflow:hidden;background:#fff}
#app{width:1440px;height:900px;border:0;transform:scale(1.05);transform-origin:0 0;display:block}
#veil{position:absolute;inset:0;background:#f4f6fa;opacity:0;transition:opacity .45s;pointer-events:none}
#hl{position:absolute;border:3px solid #3b82f6;border-radius:14px;box-shadow:0 0 0 7px rgba(59,130,246,.16);opacity:0;transition:all .7s cubic-bezier(.45,0,.2,1);pointer-events:none}
#cursor{position:absolute;left:1500px;top:700px;width:28px;height:28px;z-index:5;transition:left 1s cubic-bezier(.45,0,.2,1),top 1s cubic-bezier(.45,0,.2,1);pointer-events:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.3))}
#cap{position:absolute;left:50%;bottom:40px;transform:translate(-50%,12px);background:rgba(17,24,39,.9);color:#fff;padding:15px 28px;border-radius:16px;font-size:27px;font-weight:600;display:flex;gap:14px;align-items:center;opacity:0;transition:opacity .45s,transform .45s;white-space:nowrap;z-index:8}
#cap.on{opacity:1;transform:translate(-50%,0)}
#cap i{width:11px;height:11px;border-radius:50%;background:#3b82f6;box-shadow:0 0 0 4px rgba(59,130,246,.25)}
#card{position:absolute;inset:0;z-index:9;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:radial-gradient(1100px 700px at 50% 40%,#1d3b34,#0a1512);color:#f4f1ea;transition:opacity .8s}
#card .e{font-size:16px;letter-spacing:.32em;text-transform:uppercase;opacity:.65}
#card .t{font-family:Georgia,serif;font-size:84px;margin-top:18px}
#card .s{margin-top:20px;font-size:26px;opacity:.78;max-width:1100px;line-height:1.45}
</style></head><body>
<div id="cam"><div id="win"><div id="bar"><span class="dot" style="background:#ff5f57"></span><span class="dot" style="background:#febc2e"></span><span class="dot" style="background:#28c840"></span><div id="url">medisense-mu.vercel.app</div></div>
<div id="view"><iframe id="app"></iframe><div id="veil"></div><div id="hl"></div></div></div>
<svg id="cursor" viewBox="0 0 24 24"><path d="M4 2l15 11-6.5 1.2L16 21l-3 1.4-3.4-7L4 19z" fill="#111827" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg></div>
<div id="cap"><i></i><span></span></div>
<div id="card"><div class="e"></div><div class="t"></div><div class="s"></div></div>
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
// The rectangle around several anchors, in view pixels (the iframe is scaled by K).
function union(texts, pad){
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, n = 0;
  for (const t of texts) { const el = typeof t === 'string' ? find(t) : t; if (!el) continue; n++;
    const r = el.getBoundingClientRect(); x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); }
  if (!n) return null; pad = pad ?? 14;
  return { x: (x0 - pad) * K, y: (y0 - pad) * K, w: (x1 - x0 + 2 * pad) * K, h: (y1 - y0 + 2 * pad) * K };
}
window.promo = {
  go(path){ $('app').src = path; $('url').textContent = 'medisense-mu.vercel.app' + (path === '/' ? '' : path); },
  veil(on){ $('veil').style.opacity = on ? '1' : '0'; },
  has(text){ return Boolean(find(text)); },
  reveal(text){ const el = find(text); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); return Boolean(el); },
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
  cap(text){ const c = $('cap'); if (!text) { c.classList.remove('on'); return; } c.querySelector('span').textContent = text; c.classList.add('on'); },
  card(e, t, s){ const c = $('card'); c.querySelector('.e').textContent = e; c.querySelector('.t').textContent = t; c.querySelector('.s').textContent = s; c.style.opacity = '1'; },
  lift(){ $('card').style.opacity = '0'; },
};
</script></body></html>"""


class Promo:
    def __init__(self, page, ctx, dry: bool):
        self.p, self.ctx, self.dry = page, ctx, dry
        self.t0 = time.time()
        self.marks: list[tuple[str, float]] = []
        self.app = page.frame_locator("#app")

    def js(self, code: str, *args):
        try:
            if not args:
                return self.p.evaluate(code)
            return self.p.evaluate(code, args[0] if len(args) == 1 else list(args))
        except Exception as error:
            print("  js note:", str(error).splitlines()[0][:100])
            return None

    def wait(self, s: float):
        self.p.wait_for_timeout(s * (0.25 if self.dry else 1) * 1000)

    def go(self, path: str, ready: str, veil=True):
        if veil:
            self.js("promo.veil(true)")
            self.wait(0.5)
        self.js("p => promo.go(p)", path)
        deadline = time.time() + 45
        while time.time() < deadline and not self.js("t => promo.has(t)", ready):
            self.p.wait_for_timeout(400)
        if time.time() >= deadline:
            print(f"  not ready: {path} ({ready})")
            self.p.screenshot(path=str(OUT / f"promo-{path.strip('/').replace('/', '-') or 'home'}-notready.png"))
        self.p.wait_for_timeout(1200)
        self.js("promo.veil(false)")
        self.wait(0.5)

    def as_user(self, email: str):
        self.ctx.add_cookies([{"name": "medisense_session", "value": staff_token(email), "url": BASE}])

    def zoom(self, texts, scale=None, pad=None):
        self.js("([t, s, p]) => promo.zoom(t, s, p)", texts, scale, pad)

    def mark(self, texts, pad=None):
        self.js("([t, p]) => promo.mark(t, p)", texts, pad)

    def point(self, text, dx=0.5, dy=0.55):
        self.js("([t, x, y]) => promo.point(t, x, y)", text, dx, dy)

    def click(self, role: str, name: str):
        """Clicks inside the app without screen coordinates, so the zoom never misplaces it."""
        try:
            self.app.get_by_role(role, name=re.compile(rf"^\s*{re.escape(name)}", re.I)).first.dispatch_event("click", timeout=8000)
        except Exception:
            print(f"  skipped click: {name}")

    def scene(self, key: str, caption: str, length: float, body):
        start = time.time()
        print(f"scene {key} at {start - self.t0:.0f}s", flush=True)
        self.marks.append((key, start - self.t0))
        self.js("c => promo.cap(c)", caption)
        body()
        rest = length + 0.9 - (time.time() - start)
        if rest > 0:
            self.wait(rest)
        self.js("promo.cap('')")
        self.js("promo.unmark()")


def run(pr: Promo, lengths: dict[str, float]):
    js, wait = pr.js, pr.wait
    caps = {k: c for k, c, _ in SCENES}

    def intro():
        js("promo.card('Medisense · product tour', 'Medisense in three minutes', 'Clinical operations for allied health: from referral to report, with AI that drafts and people who decide.')")
        pr.go("/", "Active patients", veil=False)
        wait(6.5)
        js("promo.lift()")
        wait(1)
        pr.zoom(["Good morning", "Team capacity"], 1.15)

    def dashboard():
        pr.zoom(["Active patients", "293 of 351"], None, 24)
        pr.mark(["Active patients", "293 of 351"], 18)
        pr.point("Active patients")
        wait(5)
        js("promo.reveal('Live care')")
        wait(1)
        pr.zoom(["Need a therapist", "This week's visits"], None, 30)
        pr.mark(["Need a therapist", "Missed visits, 30 days"], 16)
        pr.point("Need a therapist")

    def ask():
        js("promo.unmark()")
        js("promo.wide()")
        wait(1)
        pr.zoom(["Ask Medisense about"], 1.6, 60)
        pr.mark(["Ask Medisense about"], 8)
        pr.point("Ask Medisense about", 0.3)
        wait(1.2)
        try:
            box = pr.app.get_by_placeholder(re.compile("Ask Medisense", re.I)).first
            # Focus without screen coordinates: the camera zoom moves the frame.
            box.focus(timeout=8000)
            box.press_sequentially("Which patients are waiting for a therapist?", delay=55)
            wait(0.6)
            box.press("Enter")
        except Exception:
            print("  skipped: Ask Medisense box")
        js("promo.unmark()")
        wait(1)
        js("promo.wide()")
        wait(6)

    def patients():
        pr.go("/care", "Needs a therapist")
        js("promo.wide()")
        pr.zoom(["Needs a therapist", "All patients"], None, 24)
        pr.mark(["Needs a therapist", "All patients"], 16)
        pr.point("Needs a therapist")
        wait(4)
        js("promo.unmark()")
        pr.zoom(["Patient", "Treatment plan"], 1.25, 20)
        pr.click("button", "Needs a therapist")
        wait(3)
        pr.click("button", "All")

    def schedule():
        pr.go("/care/schedule", "on duty")
        js("promo.wide()")
        pr.zoom(["Manual", "Auto"], 1.7, 40)
        pr.mark(["Manual", "Auto"], 10)
        pr.point("AI Assisted")
        wait(6.5)
        js("promo.unmark()")
        pr.zoom(["on duty, busiest first", "8 am"], 1.2, 30)
        pr.mark(["on duty, busiest first"], 10)
        pr.point("on duty, busiest first")

    def notes():
        pr.go("/care/documentation", "AI drafts")
        js("promo.wide()")
        pr.zoom(["AI drafts", "Signed"], None, 24)
        pr.mark(["AI drafts"], 14)
        pr.point("AI drafts")
        wait(5)
        js("promo.unmark()")
        js("promo.reveal('AI draft used')")
        wait(1)
        pr.zoom(["AI draft used"], 1.6, 90)
        pr.mark(["AI draft used"], 8)
        pr.point("AI draft used")

    def therapist_ai():
        pr.as_user("sarah.thompson@medisense.test")
        pr.go("/therapist/ai", "My patients")
        js("promo.wide()")
        pr.zoom(["Patient updates to review", "Notes to write"], None, 24)
        pr.mark(["Patient updates to review", "Notes to write"], 14)
        wait(4)
        js("promo.unmark()")
        js("promo.reveal('Pre-visit check-ins')")
        wait(1)
        pr.zoom(["Pre-visit check-ins"], 1.3, 120)
        pr.point("Coach")
        wait(2)
        pr.click("tab", "Insights")
        pr.point("Insights")
        wait(2.5)
        pr.click("tab", "Copilot")
        pr.point("Copilot")
        pr.as_user("neil.hensley@medisense.test")

    def agent():
        pr.go("/care/ai-agent", "Daily operations briefing")
        js("promo.wide()")
        pr.zoom(["Daily operations briefing"], 1.3, 30)
        pr.mark(["Daily operations briefing"], 12)
        pr.point("Daily operations briefing")

    def billing():
        pr.go("/care/billing", "Invoiced and collected")
        js("promo.wide()")
        pr.zoom(["Outstanding", "Invoiced revenue"], None, 24)
        pr.mark(["Outstanding", "Invoiced revenue"], 14)
        pr.point("Outstanding")
        wait(4.5)
        js("promo.unmark()")
        pr.zoom(["Invoiced and collected", "Payer mix"], 1.25, 30)
        pr.point("Payer mix")

    def reports():
        pr.go("/care/reports", "Total visits")
        js("promo.wide()")
        pr.zoom(["Date range", "Reset"], 1.35, 30)
        pr.mark(["Date range"], 10)
        pr.point("Date range")
        wait(3.5)
        js("promo.unmark()")
        pr.zoom(["Total visits", "Community visits"], None, 24)
        pr.mark(["Total visits", "Community visits"], 14)
        pr.point("Home visits")

    def report_table():
        pr.go("/care/reports/system/types", "Download PDF")
        js("promo.wide()")
        pr.zoom(["Appointment Type Summary Report", "Export Excel"], 1.4, 30)
        pr.mark(["Download PDF", "Export Excel"], 10)
        pr.point("Download PDF")
        wait(4)
        js("promo.unmark()")
        js("promo.reveal('Total')")
        wait(1)
        pr.zoom(["Appointment type", "Total"], 1.2, 30)
        pr.click("button", "Home Visit")
        pr.point("Home Visit")

    def oversight():
        pr.go("/care/ai-oversight", "AI features")
        js("promo.wide()")
        pr.zoom(["AI features", "Applies to everyone"], 1.6, 40)
        pr.mark(["AI features", "Applies to everyone"], 14)
        pr.point("AI features", 0.9)

    def patient_app():
        # The patient app signs in its own person; a staff session would be sent back to the office.
        pr.ctx.clear_cookies()
        pr.go("/mobile/patient", "Harper Nguyen")
        pr.click("button", "Harper Nguyen")
        deadline = time.time() + 60
        while time.time() < deadline and not js("t => promo.has(t)", "Your next visit"):
            pr.p.wait_for_timeout(400)
        wait(1)
        js("promo.wide()")
        pr.zoom(["Your next visit", "For you today"], 1.35, 40)
        pr.mark(["Your next visit"], 10)
        pr.point("Your next visit")

    def outro():
        js("promo.wide()")
        js("promo.card('Medisense', 'Systems supporting therapists', 'More time with patients. medisense-mu.vercel.app')")

    bodies = dict(intro=intro, dashboard=dashboard, ask=ask, patients=patients, schedule=schedule, notes=notes,
                  therapist_ai=therapist_ai, agent=agent, billing=billing, reports=reports,
                  report_table=report_table, oversight=oversight, patient_app=patient_app, outro=outro)
    for key, _cap, _text in SCENES:
        pr.scene(key, caps[key] if key not in ("intro", "outro") else "", lengths[key], bodies[key])
    wait(1.5)


def mix(marks, lengths, total: float, path: pathlib.Path):
    """One voice track: each scene's line placed at the moment its scene started."""
    rate = 24000
    track = bytearray(int((total + 1) * rate) * 2)
    for key, at in marks:
        with wave.open(str(VOICE_DIR / f"{key}.wav")) as w:
            data = w.readframes(w.getnframes())
        start = int((at + 0.35) * rate) * 2
        track[start:start + len(data)] = data[: max(0, len(track) - start)]
    with wave.open(str(path), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(bytes(track))


def main():
    from playwright.sync_api import sync_playwright

    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true")
    a = ap.parse_args()
    lengths = json.loads((VOICE_DIR / "lengths.json").read_text())
    OUT.mkdir(exist_ok=True)
    tmp = OUT / f".tmp-{NAME}"
    shutil.rmtree(tmp, ignore_errors=True)
    neil = staff_token("neil.hensley@medisense.test")
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=["--autoplay-policy=no-user-gesture-required", "--lang=en-AU"])
        opts = dict(viewport={"width": W, "height": H}, locale="en-AU", timezone_id="Australia/Brisbane")
        # Warm every page once, unrecorded.
        warm = b.new_context(viewport={"width": 1440, "height": 900})
        warm.add_init_script(NO_TOUR)
        wp = warm.new_page()
        for who, paths in (("neil.hensley@medisense.test", ["/", "/care", "/care/schedule", "/care/documentation", "/care/ai-agent", "/care/billing", "/care/reports", "/care/reports/system/types", "/care/ai-oversight"]),
                           ("sarah.thompson@medisense.test", ["/therapist/ai"])):
            warm.add_cookies([{"name": "medisense_session", "value": staff_token(who), "url": BASE}])
            for path in paths:
                try:
                    wp.goto(BASE + path, timeout=180000)
                    wp.wait_for_timeout(4000)
                except Exception as error:
                    print("warm-up note:", path, str(error).splitlines()[0][:80])
        warm.close()

        extra = {} if a.dry else {"record_video_dir": str(tmp), "record_video_size": {"width": W, "height": H}}
        ctx = b.new_context(**opts, **extra)
        ctx.add_init_script(NO_TOUR)
        ctx.route(STAGE_URL, lambda r: r.fulfill(status=200, content_type="text/html; charset=utf-8", body=STAGE))
        ctx.add_cookies([{"name": "medisense_session", "value": neil, "url": BASE}])
        page = ctx.new_page()
        pr = Promo(page, ctx, a.dry)
        page.goto(STAGE_URL)
        ok = True
        try:
            run(pr, lengths)
        except Exception as error:
            ok = False
            print("stopped:", str(error).splitlines()[0][:160])
        total = time.time() - pr.t0
        video = page.video
        ctx.close()
        b.close()
    print("scenes:", [(k, round(t, 1)) for k, t in pr.marks])
    if a.dry or not video:
        print("dry run", "ok" if ok else "stopped", f"{total:.0f}s")
        return
    raw = tmp / "raw.webm"
    pathlib.Path(video.path()).rename(raw)
    voice = tmp / "voice.wav"
    mix(pr.marks, lengths, total, voice)
    final = OUT / f"{NAME}{'' if ok else '-incomplete'}.mp4"
    subprocess.run([str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error", "-i", str(raw), "-i", str(voice),
                    "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30",
                    "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", str(final)], check=True)
    shutil.rmtree(tmp, ignore_errors=True)
    print(f"Saved {final} ({total:.0f}s)")


if __name__ == "__main__":
    main()
