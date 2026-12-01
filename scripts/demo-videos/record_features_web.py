"""
One short video per feature of the admin web portal, about a minute each, signed in as the
Super Admin so every page is open.

    E2E_BASE=http://localhost:3002 python scripts/demo-videos/record_features_web.py [--dry] [--only 05,12]

Videos land in "New Demo Videos" next to the project. Nothing is saved: the videos open pages,
tabs, filters and forms, and close forms without submitting, because the database is shared.
Every page is warmed first (unrecorded) so no take shows a loading frame.
"""

import argparse
import pathlib
import re
import shutil
import time

from app_stage import PAGE as APP_PAGE
from e2e_stage import BASE, staff_token
from record import OVERLAY
from record_tour import APP_URL, COVER, Tour

ROOT = pathlib.Path(__file__).resolve().parents[3]
OUT = ROOT / "New Demo Videos"
WHO = "neil.hensley@medisense.test"
# The welcome tour opens once per browser; these takes start in a fresh browser every time.
NO_TOUR = """(() => { const get = Storage.prototype.getItem;
  Storage.prototype.getItem = function (k) { return String(k).startsWith('medisense-tour:') ? '1' : get.call(this, k); }; })();"""
QUIET = """() => { const m = document.querySelector('main'); if (!m) return false;
  return !m.querySelector('.animate-pulse, [aria-busy="true"]'); }"""


class Feature:
    """Read-only steps that never stop a take: a missing control is skipped, not fatal."""

    def __init__(self, t: Tour):
        self.t, self.d, self.p = t, t.d, t.page

    def open(self, path: str):
        p = self.p
        p.goto(BASE + path, wait_until="domcontentloaded", timeout=180000)
        p.locator("main").first.wait_for(timeout=120000)
        try:
            p.wait_for_function(QUIET, timeout=90000)
        except Exception:
            pass
        self.t.wait(1500)

    def _first(self, loc, timeout=12000, what="control"):
        # Only what is on screen: hidden copies (phone layouts, closed menus) are skipped.
        try:
            loc = loc.filter(visible=True).first
            loc.wait_for(timeout=timeout)
            return loc
        except Exception:
            print(f"  skipped: {what} not found")
            return None

    def _named(self, name: str, roles=("tab", "button", "link")):
        pattern = re.compile(rf"^\s*{re.escape(name)}", re.I)
        for role in roles:
            loc = self.p.get_by_role(role, name=pattern).filter(visible=True)
            if loc.count():
                return loc.first
        return None

    def settle(self):
        try:
            self.p.wait_for_function(QUIET, timeout=30000)
        except Exception:
            pass

    def click(self, loc, after=1200, what="control"):
        el = self._first(loc, what=what)
        if not el:
            return
        try:
            self.d.click(el, pause_after=after)
        except Exception as error:
            print(f"  skipped: {what} click failed ({str(error).splitlines()[0][:60]})")
            self.p.keyboard.press("Escape")
        self.settle()

    def pick(self, name: str, after=1400, roles=("tab", "button", "link")):
        """A tab, button or link whose name starts with this text, wherever it is on screen."""
        deadline = time.time() + 12
        el = None
        while time.time() < deadline and el is None:
            el = self._named(name, roles)
            if el is None:
                self.p.wait_for_timeout(500)
        if el is None:
            print(f"  skipped: '{name}' not found")
            return
        self.click(el, after, what=f"'{name}'")

    def hover(self, loc, hold=900):
        el = self._first(loc)
        if el:
            self.d.hover(el, hold)

    def tab(self, name: str, after=1400):
        self.pick(name, after)

    def button(self, name: str, after=1200, exact=True):
        self.pick(name, after, roles=("button", "tab", "link"))

    def link(self, name: str, after=1400):
        self.pick(name, after, roles=("link", "button"))

    def rows(self, n=3, hold=600):
        for i in range(n):
            self.hover(self.p.locator("main tbody tr").nth(i), hold)

    def scroll(self, px: int, steps: int = 14):
        self.d.scroll(px, steps)

    def top(self):
        self.p.evaluate("window.scrollTo({ top: 0, behavior: 'smooth' })")
        self.t.wait(900)

    def escape(self, after=900):
        self.p.keyboard.press("Escape")
        self.t.wait(after)

    def type(self, loc, text: str):
        el = self._first(loc)
        if el:
            self.d.type(el, text, delay=45)
            self.t.wait(900)

    def say(self, n: str, text: str, hold: float = 3400):
        self.t.say(n, text, hold)


# ------------------------------------------------------------------ the features
# Each entry: file name, title card (eyebrow, title, line), path, steps.


def dashboard(f: Feature):
    f.say("1", "The Super Admin's dashboard: the whole practice on one screen, counted from live records.")
    f.scroll(420)
    f.say("2", "Caseload health, capacity and the patients who need attention, side by side.")
    f.scroll(520)
    f.say("3", "Every figure opens the list behind it, so nothing is a dead end.")
    f.top()
    f.say("4", "The menu on the left is grouped by the work people do: care, sessions, scheduling, finance and reports.", 3800)


def messages(f: Feature):
    f.say("1", "Admin messages: chat with any therapist or staff member, in one place.")
    f.hover(f.p.locator("main li, main button").nth(1), 1200)
    f.say("2", "Conversations are listed with the newest first, with unread counts.")
    f.click(f.p.locator("main ul button, main ul a").first, 1800)
    f.say("3", "Open a conversation to read the thread and reply. Messages arrive live.", 3800)
    f.say("4", "Every message is kept with the account, so the conversation history stays complete.")


def operations(f: Feature):
    f.say("1", "Work and approvals: every task, approval and automated check in one queue.")
    f.rows(3)
    f.tab("All work")
    f.say("2", "All work: filter by team, owner, priority and status.")
    f.tab("Trends")
    f.say("3", "Trends show how much work arrives, how fast it is done and where it waits.")
    f.tab("Automation")
    f.say("4", "Automation lists the rules that raise tasks, with their run history. Rules are labelled rules, never AI.", 3800)
    f.tab("Needs you")
    f.say("5", "Needs you: only the items waiting on this person.")


def patients(f: Feature):
    f.say("1", "Patients: every referral and patient, with what each one needs next.")
    f.rows(3)
    f.button("Needs a therapist")
    f.say("2", "Quick views narrow the list: patients who need a therapist, those waiting, and active care.")
    f.button("Waiting")
    f.button("Active")
    f.say("3", "Each row shows the therapies, assessment and treatment plan progress, with one-click actions.")
    f.button("All")
    f.scroll(400)
    f.say("4", "Each row opens the patient's record.")


def patient_record(f: Feature):
    f.say("1", "Opening one patient from the list.")
    f.click(f.p.locator("main tbody tr a").first, 2400)
    f.say("2", "The patient record: details, funding, services and the care team, under one MRN.")
    f.tab("Consent")
    f.say("3", "Consent is recorded with who gave it and when.")
    f.tab("History")
    f.say("4", "History lists every change to the record, with the person who made it.")
    f.scroll(400)
    f.say("5", "Everything about one patient, one click from the patient list.")


def clinical(f: Feature):
    f.say("1", "Clinical records for every patient, shown at the level each role allows.")
    f.click(f.p.locator("main section[aria-label='Therapy types'] button").nth(1), 1600)
    f.say("2", "Therapy type cards count the patients in each therapy. Click one to filter the list.")
    f.click(f.p.locator("main section[aria-label='Therapy types'] button").first, 1400)
    f.rows(3)
    f.say("3", "Each row shows courses of care, the next visit, open risks and whether history is verified.")
    f.scroll(500)
    f.say("4", "Locked rows show the name only: nothing clinical is revealed without access.")


def therapists(f: Feature):
    f.say("1", "Therapists: the whole team with credentials, caseload and ratings.")
    f.rows(4)
    f.say("2", "Credentials show Current or Expired, so nobody is offered work they can't do.")
    f.click(f.p.locator("main tbody tr a").first, 2400)
    f.say("3", "One therapist's profile: overview, sessions and patients.")
    f.tab("Sessions")
    f.tab("Capacity and coverage")
    f.say("4", "Capacity and coverage: rostered hours, leave and how full the caseload is.")


def add_therapist(f: Feature):
    f.say("1", "Adding a therapist creates their profile and their sign-in together.")
    f.button("Add therapist", 1800, exact=False)
    f.say("2", "Profile on the left: photo, name, work email, therapy type, region and seniority.")
    f.say("3", "Work on the right: caseload capacity, session length and working days.")
    f.scroll(350)
    f.say("4", "Credentials: registration, expiry dates and the assessments they may run.")
    f.escape(1200)
    f.say("5", "Matching checks these credentials before a therapist is offered any patient.")


def sessions(f: Feature):
    f.say("1", "Sessions: every visit across the team, with attendance and what happens next.")
    f.click(f.p.locator("main section[aria-label='Therapy types'] button").nth(1), 1400)
    f.say("2", "Therapy type cards filter the list in one click.")
    f.click(f.p.locator("main section[aria-label='Therapy types'] button").first, 1000)
    f.button("This week")
    f.say("3", "Mode, note status and attendance are tags, so the list reads at a glance.")
    f.rows(3)
    f.scroll(900)
    f.say("4", "The table pages through every session, with rows per page you can change.")


def notes(f: Feature):
    f.say("1", "Clinical notes: the note from every visit, with what is late, drafted or awaiting signature.")
    f.rows(3)
    f.say("2", "Priority and status are tags: overdue and escalated notes stand out in red.")
    f.scroll(600)
    f.say("3", "Notes drafted with AI are marked, and a clinician always signs.")
    f.top()
    f.say("4", "Open any note to review, edit and sign it.")


def recordings(f: Feature):
    f.say("1", "Telehealth recordings: kept only with the patient's consent and the clinician's permission.")
    f.say("2", "Each recording shows the clinician, the length, the therapy and when it is due for review.")
    f.scroll(450)
    f.say("3", "To play one, state a purpose. Every review is logged, and downloads are disabled.", 3800)
    f.say("4", "The consented transcript and the access log sit beside the player.")


def calendar(f: Feature):
    f.say("1", "The scheduling calendar. Day view: every clinician's day on one timeline.")
    f.hover(f.p.locator("main ul li").first, 1000)
    f.say("2", "Each row shows the clinician's photo, therapy type and how full their day is.")
    f.button("Week", 1800)
    f.say("3", "Week view: the same rows, with Monday to Friday side by side.")
    f.button("Month", 1800)
    f.say("4", "Month view for the bigger picture.")
    f.button("Day", 1600)
    f.say("5", "Ten clinicians at a time, busiest first. Visits ahead can be dragged to a new time.")


def book_visit(f: Feature):
    f.say("1", "Booking a visit: for an existing patient, or someone new from a name and phone.")
    f.button("Book a visit", 2000)
    f.say("2", "Choose the patient and clinician, and pick from real free times, checked against visits and leave.", 3800)
    f.scroll(300)
    f.say("3", "Nothing is booked until you confirm. Closing without booking for this demo.")
    f.escape(1200)
    f.say("4", "Booked visits appear on the calendar straight away for everyone.")


def resources(f: Feature):
    f.say("1", "Resources and leave: each clinician's week, hours free and hours booked.")
    f.rows(4)
    f.say("2", "Off roster days are marked in red, and leave in amber.")
    f.say("3", "The week column shows how much of their rostered time is used.")
    f.scroll(500)
    f.say("4", "Add leave from here, and the calendar and matching respect it.")


def reminders(f: Feature):
    f.say("1", "Reminders: the messages sent to patients before each visit.")
    f.rows(3)
    f.say("2", "Booking confirmation, 48 hours, 24 hours and 2 hours before.")
    f.scroll(500)
    f.say("3", "Failed reminders are listed so the team can fix the contact details and resend.")


def exceptions(f: Feature):
    f.say("1", "Exceptions and audit: clashes, leave conflicts, blocked bookings and change requests.")
    f.rows(3)
    f.say("2", "Each exception opens the visit, to move or cancel it with a reason.")
    f.scroll(500)
    f.say("3", "The audit trail keeps every booking change with who made it and when.")


def funding(f: Feature):
    f.say("1", "Funding and agreements: every patient's NDIS, aged care or private funding.")
    f.tab("Alerts")
    f.say("2", "Alerts flag plans ending soon and funding that isn't verified.")
    f.tab("Service agreements")
    f.say("3", "Service agreements, drafted, sent and signed.")
    f.tab("Payer directory")
    f.tab("Price catalogue")
    f.say("4", "The price catalogue holds the support items and rates used for billing.")


def billing(f: Feature):
    f.say("1", "Billing and finance: from delivered visits to paid invoices.")
    f.tab("To bill")
    f.say("2", "To bill: delivered and verified visits ready to invoice.")
    f.tab("Invoices")
    f.say("3", "Invoices with their status: draft, issued, part-paid and paid.")
    f.tab("Claims")
    f.tab("Payments")
    f.say("4", "Payments and bank matching close the loop. Finance sees no clinical narrative.")


def hr(f: Feature):
    f.say("1", "People and HR: credentials and compliance for every clinician.")
    f.rows(3)
    f.tab("Leave and absence")
    f.say("2", "Leave and absence: requests, approvals and who is away.")
    f.tab("Timesheets")
    f.say("3", "Timesheets: hours worked, checked against visits delivered.")
    f.tab("Credentials and compliance")
    f.say("4", "Expired or expiring credentials stand out, before they block any booking.")


def reports_overview(f: Feature):
    f.say("1", "Reports and analytics: an overview of every system report for the chosen period.")
    f.say("2", "Total visits, patients visited, and a card for each appointment type.")
    f.scroll(520)
    f.say("3", "Visits over time by outcome, and the status of every visit.")
    f.scroll(560)
    f.say("4", "Appointment types, therapy services, patients by funding, and therapists by hours.")
    f.scroll(500)
    f.say("5", "Every chart links to its full report, ready to search, sort and download.")


def report_types(f: Feature):
    f.say("1", "Appointment type reports: home visits, telehealth, school and more.")
    f.scroll(380)
    f.say("2", "The summary counts each type, with cancellations and did not attend highlighted.")
    f.top()
    f.button("Home Visit", 1800, exact=False)
    f.say("3", "Each type has its own report: every visit with the patient, MRN, address and status.")
    f.say("4", "Download the PDF or export to Excel, with the same filters as on screen.")


def report_therapy(f: Feature):
    f.say("1", "Therapy service reports: every therapy and where its visits happened.")
    f.scroll(380)
    f.say("2", "Each therapy split by home, telehealth, school, daycare, day program and community.")
    f.top()
    f.button("Occupational Therapy", 1800, exact=False)
    f.say("3", "One therapy's report lists every visit with the patient's details.")


def report_patients(f: Feature):
    f.say("1", "Patient reports: activity for each patient, and the patient register.")
    f.scroll(380)
    f.say("2", "Visits, cancellations, hours given and the therapists who saw them.")
    f.top()
    f.button("Patient Register", 1800, exact=False)
    f.say("3", "The register lists every patient with their details and funding.")


def report_therapists(f: Feature):
    f.say("1", "Therapist reports: activity, hours with each patient, and caseload.")
    f.scroll(380)
    f.say("2", "Patients visited, visits, hours delivered and completion rate per therapist.")
    f.top()
    f.button("Therapist Caseload", 1800, exact=False)
    f.say("3", "Caseload against capacity, with the Healthy, Watch and At Risk scale.")


def report_visits(f: Feature):
    f.say("1", "Visit reports: the visit register, cancellations and daily activity.")
    f.scroll(380)
    f.say("2", "Every visit with the MRN first, status tags and booked against actual minutes.")
    f.top()
    f.button("Cancellation and DNA", 1800, exact=False)
    f.say("3", "Cancellations and did not attend, with who cancelled and why.")


def ai_oversight(f: Feature):
    f.say("1", "AI oversight: one switch turns AI features on or off for everyone.")
    f.say("2", "A named person still approves everything AI drafts.")
    f.scroll(420)
    f.say("3", "Counts only: admins see how the assistants are used, never private chats or clinical text.", 3800)


def users(f: Feature):
    f.say("1", "User control: the Super Admin creates users and decides what they can open.")
    f.rows(4)
    f.say("2", "Each person has staff roles, and the menu follows their access.")
    f.scroll(450)
    f.say("3", "New users get a temporary password and must set their own at first sign-in.")


def work_agent(f: Feature):
    f.say("1", "The work agent starts the day with a briefing counted from live records.")
    f.scroll(350)
    f.say("2", "Ask it in plain English. It drafts the action as a proposal, and nothing happens until a person confirms.", 4000)
    f.top()
    f.say("3", "AI drafts and suggests; people decide.")


FEATURES = [
    ("01-Dashboard", ("Admin portal", "Dashboard", "The whole practice at a glance"), "/", dashboard),
    ("02-Messages", ("Home", "Messages", "Chat with the whole team"), "/care/messages", messages),
    ("03-Work-and-Approvals", ("Home", "Work and approvals", "Tasks, approvals and automation in one queue"), "/care/operations", operations),
    ("04-Patients", ("Care", "Patients", "Every referral and patient, with what's next"), "/care", patients),
    ("05-Patient-Record", ("Care", "Patient record", "One patient, one MRN, everything in one place"), "/care", patient_record),
    ("06-Clinical-Records", ("Care", "Clinical records", "Records at the level each role allows"), "/care/records", clinical),
    ("07-Therapists", ("Care", "Therapists", "The team, credentials and caseloads"), "/care/therapists", therapists),
    ("08-Add-a-Therapist", ("Care", "Add a therapist", "Profile, work and credentials in one form"), "/care/therapists", add_therapist),
    ("09-Sessions", ("Sessions and notes", "Sessions", "Every visit across the team"), "/care/sessions", sessions),
    ("10-Clinical-Notes", ("Sessions and notes", "Clinical notes", "Drafted, reviewed and signed"), "/care/documentation", notes),
    ("11-Telehealth-Recordings", ("Sessions and notes", "Telehealth recordings", "Consented, logged and never downloaded"), "/telehealth/recordings", recordings),
    ("12-Scheduling-Calendar", ("Scheduling", "Calendar", "Day, week and month for the whole team"), "/care/schedule", calendar),
    ("13-Book-a-Visit", ("Scheduling", "Book a visit", "Real free times, checked against leave"), "/care/schedule", book_visit),
    ("14-Resources-and-Leave", ("Scheduling", "Resources and leave", "Who is free, booked or away"), "/care/schedule/resources", resources),
    ("15-Reminders", ("Scheduling", "Reminders", "Patients reminded before every visit"), "/care/schedule/reminders", reminders),
    ("16-Exceptions-and-Audit", ("Scheduling", "Exceptions and audit", "Clashes and conflicts, resolved and recorded"), "/care/schedule/exceptions", exceptions),
    ("17-Funding-and-Agreements", ("Finance and HR", "Funding and agreements", "Funding verified before care starts"), "/care/funding", funding),
    ("18-Billing-and-Finance", ("Finance and HR", "Billing and finance", "From delivered visits to paid invoices"), "/care/billing", billing),
    ("19-People-and-HR", ("Finance and HR", "People and HR", "Credentials, leave and timesheets"), "/care/hr", hr),
    ("20-Reports-Overview", ("Reports", "Analytics dashboard", "Every system report at a glance"), "/care/reports", reports_overview),
    ("21-Appointment-Type-Reports", ("Reports", "Appointment type reports", "Home, telehealth, school and more"), "/care/reports/system/types", report_types),
    ("22-Therapy-Service-Reports", ("Reports", "Therapy service reports", "Each therapy, by where care happened"), "/care/reports/system/therapy", report_therapy),
    ("23-Patient-Reports", ("Reports", "Patient reports", "Activity and the patient register"), "/care/reports/system/patients", report_patients),
    ("24-Therapist-Reports", ("Reports", "Therapist reports", "Activity, hours and caseload"), "/care/reports/system/therapists", report_therapists),
    ("25-Visit-Reports", ("Reports", "Visit reports", "Every visit, cancellation and day"), "/care/reports/system/visits", report_visits),
    ("26-AI-Oversight", ("Settings", "AI oversight", "One switch, and people approve everything"), "/care/ai-oversight", ai_oversight),
    ("27-User-Control", ("Settings", "User control", "Users, roles and access"), "/care/users", users),
    ("28-Work-Agent", ("Home", "Work agent", "A daily briefing and proposals you confirm"), "/care/ai-agent", work_agent),
]


def take(browser, opts, token, feature, dry: bool):
    name, (eyebrow, title, line), path, steps = feature
    tmp = OUT / f".tmp-{name}"
    shutil.rmtree(tmp, ignore_errors=True)
    extra = {} if dry else {"record_video_dir": str(tmp), "record_video_size": {"width": 1440, "height": 900}}
    ctx = browser.new_context(**opts, **extra)
    ctx.add_init_script(NO_TOUR)
    ctx.add_init_script(OVERLAY)
    ctx.add_init_script(COVER)
    ctx.route(APP_URL, lambda route: route.fulfill(status=200, content_type="text/html; charset=utf-8", body=APP_PAGE))
    ctx.add_cookies([{"name": "medisense_session", "value": token, "url": BASE}])
    page = ctx.new_page()
    page.set_default_timeout(60000)
    page.goto(APP_URL)
    t = Tour(page, ctx, 0.3 if dry else 1.0)
    f = Feature(t)
    ok = True
    started = time.time()
    try:
        t.card(f"Medisense · {eyebrow}", title, line, 1800)
        f.open(path)
        t.lift()
        steps(f)
        t.card("Medisense", title, line, 1400)
    except Exception as error:
        ok = False
        print(f"  stopped: {str(error).splitlines()[0][:160]}")
        page.screenshot(path=str(OUT / f"{name}-failed.png"))
    video = page.video
    ctx.close()
    if video and not dry:
        final = OUT / f"{name}{'' if ok else '-incomplete'}.webm"
        final.unlink(missing_ok=True)
        pathlib.Path(video.path()).rename(final)
        shutil.rmtree(tmp, ignore_errors=True)
    print(f"{'ok ' if ok else 'ERR'} {name} {time.time() - started:.0f}s")


def main():
    from playwright.sync_api import sync_playwright

    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true")
    ap.add_argument("--only", default="", help="comma-separated numbers, e.g. 05,12")
    a = ap.parse_args()
    only = {x.strip() for x in a.only.split(",") if x.strip()}
    chosen = [f for f in FEATURES if not only or f[0][:2] in only]
    OUT.mkdir(exist_ok=True)
    token = staff_token(WHO)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=["--autoplay-policy=no-user-gesture-required", "--lang=en-AU"])
        opts = dict(viewport={"width": 1440, "height": 900}, locale="en-AU", timezone_id="Australia/Brisbane")
        # Warm every page once, unrecorded, so each take opens instantly.
        warm = browser.new_context(**opts)
        warm.add_init_script(NO_TOUR)
        warm.add_cookies([{"name": "medisense_session", "value": token, "url": BASE}])
        wp = warm.new_page()
        for path in dict.fromkeys(f[2] for f in chosen):
            try:
                wp.goto(BASE + path, timeout=180000)
                wp.wait_for_function(QUIET, timeout=90000)
            except Exception as error:
                print("warm-up note:", path, str(error).splitlines()[0][:100])
        warm.close()
        for feature in chosen:
            take(browser, opts, token, feature, a.dry)
        browser.close()


if __name__ == "__main__":
    main()
