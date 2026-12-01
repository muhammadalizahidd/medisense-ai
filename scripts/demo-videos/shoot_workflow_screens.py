"""
Screenshots for the workflow document: one page per workflow, read-only, signed in as the
Super Admin (the patient app as the demo patient).

    E2E_BASE=http://localhost:3000 python scripts/demo-videos/shoot_workflow_screens.py
"""

import pathlib
import re

from e2e_stage import BASE, staff_token
from record_features_web import NO_TOUR, QUIET, ROOT, WHO

OUT = ROOT / "workflow-screens"
PAGES = [
    ("00-dashboard", "/"),
    ("01-patients", "/care"),
    ("02-scheduling", "/care/schedule"),
    ("03-sessions", "/care/sessions"),
    ("03b-clinical-notes", "/care/documentation"),
    ("04-billing", "/care/billing"),
    ("06-operations", "/care/operations"),
    ("06b-reports", "/care/reports"),
]


def settle(page):
    page.locator("main").first.wait_for(timeout=180000)
    try:
        page.wait_for_function(QUIET, timeout=120000)
    except Exception:
        pass
    page.wait_for_timeout(2500)


def main():
    from playwright.sync_api import sync_playwright

    OUT.mkdir(exist_ok=True)
    token = staff_token(WHO)
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        opts = dict(viewport={"width": 1440, "height": 900}, locale="en-AU", timezone_id="Australia/Brisbane",
                    device_scale_factor=1)
        ctx = b.new_context(**opts)
        ctx.add_init_script(NO_TOUR)
        ctx.add_cookies([{"name": "medisense_session", "value": token, "url": BASE}])
        page = ctx.new_page()
        for name, path in PAGES:
            try:
                page.goto(BASE + path, wait_until="domcontentloaded", timeout=180000)
                settle(page)
                page.screenshot(path=str(OUT / f"{name}.png"))
                print("ok", name)
            except Exception as error:
                print("ERR", name, str(error).splitlines()[0][:120])
        ctx.close()

        # The patient app, signed in as the demo patient with one click.
        ctx = b.new_context(**opts)
        ctx.add_init_script(NO_TOUR)
        page = ctx.new_page()
        try:
            page.goto(BASE + "/mobile/patient", wait_until="domcontentloaded", timeout=180000)
            page.get_by_role("button", name=re.compile("Harper Nguyen")).first.click(timeout=60000)
            page.wait_for_timeout(9000)
            page.screenshot(path=str(OUT / "05-patient-app.png"))
            print("ok 05-patient-app")
        except Exception as error:
            print("ERR patient app", str(error).splitlines()[0][:120])
            page.screenshot(path=str(OUT / "05-patient-app.png"))
        ctx.close()
        b.close()


if __name__ == "__main__":
    main()
