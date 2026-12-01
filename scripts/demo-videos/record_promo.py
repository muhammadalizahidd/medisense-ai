"""
The Medisense product tour (about seven minutes): a narrated product video in a browser frame, with camera zooms,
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
NAME = "Medisense-Product-Tour"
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
#hl{position:absolute;border:3px solid #16a34a;border-radius:14px;box-shadow:0 0 0 7px rgba(22,163,74,.16);opacity:0;transition:all .7s cubic-bezier(.45,0,.2,1);pointer-events:none}
#cursor{position:absolute;left:1500px;top:700px;width:28px;height:28px;z-index:5;transition:left 1s cubic-bezier(.45,0,.2,1),top 1s cubic-bezier(.45,0,.2,1);pointer-events:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.3))}
#cap{position:absolute;left:50%;bottom:40px;transform:translate(-50%,12px);background:rgba(17,24,39,.9);color:#fff;padding:15px 28px;border-radius:16px;font-size:27px;font-weight:600;display:flex;gap:14px;align-items:center;opacity:0;transition:opacity .45s,transform .45s;white-space:nowrap;z-index:8}
#cap.on{opacity:1;transform:translate(-50%,0)}
#cap i{width:11px;height:11px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 4px rgba(34,197,94,.25)}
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

    def look(go, ready, first, second=None):
        """Opens a page, then frames and outlines one part of it; optionally a second part."""
        pr.go(go, ready)
        js("promo.wide()")
        pr.zoom(first[0], first[1] if len(first) > 1 else None, first[2] if len(first) > 2 else 24)
        pr.mark(first[0], 14)
        pr.point(first[0][0])
        if second:
            wait(second[0])
            js("promo.unmark()")
            js("promo.wide()")
            wait(0.8)
            pr.zoom(second[1], second[2] if len(second) > 2 else None, 24)
            pr.mark(second[1], 14)
            pr.point(second[1][0])

    def intro():
        js("promo.card('Medisense · product tour', 'Medisense', 'Clinical operations for allied health: from referral to report, with AI that drafts and people who decide.')")
        pr.go("/", "Appointments and visits", veil=False)
        wait(10)
        js("promo.lift()")
        wait(1.2)
        pr.zoom(["Welcome"], None, 16)

    def welcome():
        pr.zoom(["Welcome"], None, 16)
        pr.mark(["Book a visit", "View reports"], 10)
        pr.point("Book a visit")

    def visits():
        js("promo.unmark()")
        pr.zoom(["Appointments and visits", "Community visits"], None, 20)
        pr.mark(["Total visits", "Community visits"], 12)
        pr.point("Telehealth")
        wait(6)
        js("promo.unmark()")
        pr.click("button", "This week")
        pr.point("This week")
        wait(4)
        pr.click("button", "This month")
        pr.point("This month")

    def dash_tabs():
        js("promo.unmark()")
        js("promo.wide()")
        pr.click("tab", "Team and caseload")
        wait(1.5)
        js("promo.reveal('Team and caseload')")
        wait(1)
        pr.zoom(["Team status", "Patients to review"], None, 24)
        pr.mark(["Team status"], 12)
        pr.point("Team status")
        wait(5)
        js("promo.unmark()")
        pr.click("tab", "Notes and reminders")
        wait(1.5)
        pr.zoom(["Recent AI notes", "Automated reminders"], None, 24)
        pr.mark(["Recent AI notes", "Automated reminders"], 12)
        pr.point("Automated reminders")

    def ask():
        js("promo.unmark()")
        js("promo.wide()")
        pr.click("tab", "Overview")
        js("promo.scroll(0)")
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

    def patients():
        pr.go("/care", "All Patients")
        js("promo.wide()")
        pr.zoom(["Needs a therapist", "All patients 1"], None, 24)
        pr.mark(["Needs a therapist", "Added this week"], 14)
        pr.point("Needs a therapist")
        wait(4)
        pr.click("button", "Needs a therapist")
        js("promo.unmark()")
        js("promo.wide()")
        wait(5)
        pr.click("button", "All patients 1")

    def referrals():
        js("promo.wide()")
        pr.click("tab", "Referrals")
        wait(2.5)
        pr.zoom(["All Patients", "Patient requests"], 1.7, 40)
        pr.mark(["Referrals"], 8)
        pr.point("Referrals")
        wait(5)
        js("promo.unmark()")
        pr.click("tab", "Patient requests")
        pr.point("Patient requests")
        wait(1)
        js("promo.wide()")

    def therapists():
        look("/care/therapists", "Add therapist", (["Therapists", "Add therapist"], 1.35))
        wait(5)
        js("promo.unmark()")
        js("promo.wide()")
        pr.point("Eligible for service")

    def calendar():
        look("/care/schedule", "Scheduling calendar", (["Manual", "Auto"], 1.7, 40),
             (7, ["Day", "Next"], 1.4))
        wait(2)
        pr.click("button", "Week")
        pr.point("Week")

    def month():
        js("promo.unmark()")
        pr.click("button", "Month")
        js("promo.wide()")
        wait(2.5)
        js("promo.reveal('Mon')")
        pr.point("Month")

    def resources():
        look("/care/schedule/resources", "Week of", (["Resources and leave"], 1.5, 30))
        wait(3)
        js("promo.unmark()")
        js("promo.wide()")
        wait(0.8)
        pr.zoom(["Off roster"], 1.6, 140)
        pr.mark(["Off roster"], 6)
        pr.point("Off roster")

    def reminders():
        look("/care/schedule/reminders", "Approved templates", (["Queued", "Suppressed"], 1.5, 30),
             (5, ["Patient", "Status"], 1.15))
        wait(4)
        js("promo.unmark()")
        pr.click("button", "Preview message")
        js("promo.wide()")
        wait(4)
        pr.click("button", "Done")

    def exceptions():
        look("/care/schedule/exceptions", "Scheduling audit", (["Everything", "Funding not verified"], 1.3, 30))
        wait(5)
        js("promo.unmark()")
        pr.point("Risk precaution")

    def sessions():
        look("/care/sessions", "Notes to sign", (["Today", "Sync issues"], None),
             (6, ["Patient", "Attendance"], 1.15))

    def notes():
        look("/care/documentation", "AI drafts", (["Open notes", "Signed"], None))
        wait(4)
        js("promo.unmark()")
        pr.mark(["AI drafts"], 10)
        pr.point("AI drafts")
        pr.click("button", "AI drafts")
        wait(3)
        js("promo.wide()")

    def recordings():
        look("/telehealth/recordings", "Review recording", (["Telehealth recordings"], 1.35, 60))
        wait(4)
        js("promo.unmark()")
        pr.mark(["Transcript (consented)", "Access log"], 10)
        pr.point("Restrict access")

    def clinical():
        look("/care/records", "Active courses of care", (["Records", "Next 7 days"], None),
             (6, ["All therapy types", "Trauma Therapy"], None))

    def therapist_today():
        pr.as_user("sarah.thompson@medisense.test")
        look("/therapist/today", "Today's visits", (["Welcome"], None, 16),
             (5, ["Visits today", "Alerts"], None))

    def therapist_ai():
        pr.go("/therapist/ai", "Pre-visit check-ins")
        js("promo.wide()")
        pr.zoom(["Patient updates to review", "Alex Chen"], None, 24)
        pr.mark(["Patient updates to review"], 14)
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

    def operations():
        look("/care/operations", "Needs a decision", (["Needs you", "Care coordination"], 1.3, 30),
             (5, ["Needs a decision", "Due today"], None))

    def agent():
        look("/care/ai-agent", "Ask the work agent", (["Explain the briefing", "Which agreements are unsigned?"], None))
        wait(5)
        js("promo.unmark()")
        js("promo.wide()")
        js("promo.reveal('A01')")
        wait(1)
        pr.zoom(["A01", "A04"], 1.3, 40)
        pr.point("A01")

    def messages():
        look("/care/messages", "Everyone else", (["Recent", "Patients"], 1.5, 30))
        wait(4)
        js("promo.unmark()")
        pr.click("button", "Therapists")
        pr.point("Therapists")
        wait(3)
        pr.click("button", "All")

    def funding():
        look("/care/funding", "Service agreements", (["Participants", "Policy settings"], 1.3, 30),
             (5, ["Participants with a plan", "Open alerts"], None))

    def billing():
        look("/care/billing", "Invoiced and collected", (["Outstanding", "Invoiced revenue"], None),
             (6, ["Invoiced and collected", "Payer mix"], 1.25))

    def hr():
        look("/care/hr", "Team compliance", (["Credentials and compliance", "Pay rates"], 1.4, 30))
        wait(5)
        js("promo.unmark()")
        js("promo.wide()")
        pr.point("Request renewal")

    def reports():
        look("/care/reports", "Reports overview", (["All branches", "Reset"], 1.35, 30))
        wait(4)
        js("promo.unmark()")
        js("promo.wide()")
        js("promo.reveal('Visits over time')")
        wait(1)
        pr.zoom(["Visits over time", "Visit status"], None, 24)
        pr.point("Visits over time")

    def report_table():
        look("/care/reports/system/types", "Download PDF", (["Appointment Type Summary Report", "Export Excel"], 1.4, 30))
        pr.mark(["Download PDF", "Export Excel"], 10)
        pr.point("Download PDF")
        wait(5)
        js("promo.unmark()")
        js("promo.wide()")
        pr.click("button", "Home Visit")
        pr.point("Home Visit")

    def report_therapy():
        look("/care/reports/system/therapy", "Download PDF", (["Therapy Service Summary Report", "Export Excel"], 1.4, 30))
        wait(4)
        js("promo.unmark()")
        js("promo.wide()")
        js("promo.reveal('Therapy type')")
        wait(1)
        pr.zoom(["Therapy type", "Community visits"], None, 24)

    def users():
        look("/care/users", "Create user", (["All staff", "Roles & permissions"], 1.4, 30))
        wait(4)
        js("promo.unmark()")
        pr.click("tab", "Roles & permissions")
        js("promo.wide()")
        wait(2)
        pr.point("Roles & permissions")

    def oversight():
        look("/care/ai-oversight", "AI features", (["AI features", "Applies to everyone"], 1.6, 40))
        wait(6)
        js("promo.unmark()")
        js("promo.wide()")
        js("promo.reveal('Safety escalations')")

    def apps():
        js("promo.wide()")
        js("promo.scroll(0)")
        pr.go("/", "Appointments and visits")
        js("promo.wide()")
        pr.zoom(["Admin", "Patient"], 2.2, 40)
        pr.mark(["Admin", "Patient"], 8)
        pr.point("Therapist")

    def patient_app():
        # The patient app signs in its own person; a staff session would be sent back to the office.
        js("promo.unmark()")
        pr.ctx.clear_cookies()
        pr.go("/mobile/patient", "Sign in as Harper")
        js("promo.wide()")
        pr.zoom(["Sign in as Harper"], 1.4, 260)
        pr.point("Sign in as Harper")
        wait(1.5)
        pr.click("button", "Sign in as Harper")
        deadline = time.time() + 60
        while time.time() < deadline and not js("t => promo.has(t)", "Your next visit"):
            pr.p.wait_for_timeout(400)
        wait(1)
        js("promo.wide()")
        pr.zoom(["Your next visit"], 1.35, 160)
        pr.mark(["Your next visit"], 10)
        pr.point("Your next visit")

    def outro():
        js("promo.unmark()")
        js("promo.wide()")
        js("promo.card('Medisense', 'Systems supporting therapists', 'More time with patients. medisense-mu.vercel.app')")

    scope = dict(locals())
    bodies = {k: scope[k] for k in caps}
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
        # Ask for the file while Playwright is still running; afterwards it can't answer.
        video_path = video.path() if video and not a.dry else None
        b.close()
    print("scenes:", [(k, round(t, 1)) for k, t in pr.marks])
    if a.dry or not video_path:
        print("dry run", "ok" if ok else "stopped", f"{total:.0f}s")
        return
    raw = tmp / "raw.webm"
    pathlib.Path(video_path).rename(raw)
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
