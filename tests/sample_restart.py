"""Two fresh sample servers, one browser tab, no stored credentials."""
from pathlib import Path
import shutil
import subprocess
import sys
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page()
    for stage in range(2):
        with subprocess.Popen([sys.executable, '-B', str(ROOT/'dot/gateway.py'), 'panel', '--sample'],
                              stdout=subprocess.PIPE, encoding='utf8') as proc:
            try:
                proc.stdout.readline()
                url = proc.stdout.readline().strip()
                assert url.startswith('http://127.0.0.1:47631/#')
                page.goto(url)
                if stage:
                    page.wait_for_function("()=>!location.hash && !window.previousSample", timeout=5000)
                expect(page.locator('#total')).to_have_text('2')
                assert page.evaluate("!location.hash")
                with page.expect_response(lambda r:r.url.endswith('/accounts')) as result:
                    page.click('#refresh')
                assert result.value.status == 200
                expect(page.locator('#error')).to_be_hidden()
                page.click('[data-tab="rules"]')
                expect(page.locator('#stClear')).to_be_visible()
                page.evaluate("window.previousSample=true")
                print('PASS sample session',stage+1,'fresh page, clean URL, authorized refresh, visible controls')
            finally:
                proc.terminate()
                proc.wait(timeout=8)
    browser.close()
