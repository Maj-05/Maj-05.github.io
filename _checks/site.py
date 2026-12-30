"""Run python _checks/site.py with Python 3.10+, Playwright and Chromium installed.
No server or network needed. Uses local pages, CSS, scripts, the harbor font and project README metadata.
"""
import re
import shutil
from pathlib import Path
from urllib.parse import parse_qs, unquote, urljoin, urlsplit

from playwright.sync_api import sync_playwright
from harbor import audit_harbor

ROOT = Path(__file__).resolve().parents[1]
SITE = 'https://maj-05.github.io/'
VERSION = r'\d+\.\d+\.\d+(?:-[\w.-]+)?'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def local(base, href, ids):
    url = urlsplit(urljoin(base, href))
    if url.hostname != 'maj-05.github.io':
        return
    path = (ROOT / unquote(url.path).lstrip('/')).resolve()
    require(path.is_relative_to(ROOT), f'{base}: outside site: {href}')
    if path.is_dir():
        path /= 'index.html' if (path / 'index.html').exists() else 'README.md'
    require(path.is_file(), f'{base}: missing {href}')
    if path == ROOT / 'project.html':
        require(parse_qs(url.query).get('id', [''])[0] in ids, f'{base}: bad id: {href}')


def releases(p, links):
    # Compare current actions only. Historical links still need matching captions.
    current = set()
    stable = re.search(r'(?:正式版|稳定版)\s*v?(' + VERSION + ')', p.get('status', ''))
    for href, caption in links:
        tag = re.search(r'/(?:releases/tag|archive/refs/tags)/v?([^/?#]+)', href)
        if not tag:
            continue
        version = tag[1].removesuffix('.zip')
        require(href.startswith(p.get('url', '') + '/') and re.fullmatch(VERSION, version),
                f"{p['slug']}: invalid release path {href}")
        if '/archive/' in href:
            require(tag[1].endswith('.zip'), f"{p['slug']}: expected ZIP: {href}")
        label = re.search(VERSION, caption)
        require(not label or label[0] == version, f"{p['slug']}: {caption} vs {href}")
        if not re.search('历史|旧版|往期|预览|测试版', caption) and '-' not in version:
            current.add(version)
    if stable:
        require(current == {stable[1]}, f"{p['slug']}: {stable[0]} vs {current}")
    require(len(current) <= 1, f"{p['slug']}: inconsistent release and ZIP: {current}")
    # Some plugin cards carry only a single vX.Y.Z in the description.
    versions = set(re.findall(r'v(\d+\.\d+\.\d+)(?![\d-])', p['desc']))
    if current and len(versions) == 1 and not re.search('历史|旧版|往期', p['desc']):
        require(current == versions, f"{p['slug']}: description {versions} vs {current}")


def detail(page, p, ids):
    slug = p['slug']
    page.goto(SITE + 'project.html?id=' + slug)
    require(page.text_content('#detail-title') == p['name'], f'{slug}: wrong detail')
    index = ids.index(slug)
    for direction, offset in [('prev', -1), ('next', 1)]:
        target = ids[(index + offset) % len(ids)]
        require(page.get_attribute('#detail-' + direction, 'href') == 'project.html?id=' + target,
                f'{slug}: wrong {direction} link')
    if p.get('status'):
        require(page.text_content('#detail-status') == p['status'], f'{slug}: wrong status')
    links = page.eval_on_selector_all('main a[href]', 'as => as.map(a=>[a.getAttribute("href"),a.textContent])')
    for href, _ in links:
        local(page.url, href, ids)
    private = re.search(r'PRIVATE|CONCEPT|私有|不公开|概念展示', ' '.join(
        p.get(k, '') for k in ('label', 'status', 'desc')), re.I)
    if private or not p.get('url'):
        extra = page.eval_on_selector_all('main a[href]', '''as => as.filter(a =>
          !a.matches('#detail-prev,#detail-next') && !['#','catalog.html'].includes(a.getAttribute('href'))
        ).map(a=>a.href)''')
        require(not p.get('url') and not extra and not page.is_visible('#detail-link'),
                f'{slug}: private/concept link')
    else:
        require(page.get_attribute('#detail-link', 'href') == p['url'] and page.is_visible('#detail-link'),
                f'{slug}: wrong or hidden target')
    releases(p, links)


def audit(browser):
    # Use real layout for pagination, without fetching external resources.
    allowed = {'style.css', 'catalog.html', 'project.html', 'projects.js', 'catalog.js', 'shared.js',
               'file.js', 'looks/index.html', 'looks/models.js', 'looks/app.js'}
    context = browser.new_context(offline=True, service_workers='block')

    def serve(route):
        url = urlsplit(route.request.url)
        name = url.path.lstrip('/')
        if route.request.url.startswith(SITE) and name in allowed:
            route.fulfill(path=ROOT / name, headers={'Content-Security-Policy':
                "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'"})
        else:
            route.abort()

    context.route('**/*', serve)
    page = context.new_page()
    page.set_default_timeout(3000)
    errors = []
    page.on('pageerror', lambda error: errors.append(f'{page.url}: {error}'))
    page.goto(SITE + 'catalog.html')
    projects = page.evaluate('projects')
    ids = [p['slug'] for p in projects]
    require(ids and all(ids) and len(ids) == len(set(ids)), 'empty or duplicate slug')
    pages = page.eval_on_selector_all('#pager a', 'as=>as.map(a=>a.href)') or [page.url]
    for width in (320, 390, 1440):
        page.set_viewport_size({'width': width, 'height': 840})
        require(page.evaluate('document.documentElement.scrollWidth <= innerWidth'),
                f'catalog overflow at {width}px')
        for link in page.locator('#pager a').all():
            link.click(trial=True)
            rect = link.bounding_box()
            require(rect and rect['width'] >= 42 and rect['height'] >= 42
                    and rect['x'] >= 0 and rect['x'] + rect['width'] <= width,
                    f'pager outside {width}px or too small: {rect}')
    cards = []
    for url in pages:
        require(url.startswith(SITE + 'catalog.html'), f'bad pager: {url}')
        page.goto(url)
        cards.extend(page.eval_on_selector_all('#project-grid .card',
            '''as=>as.map(a=>[a.getAttribute('href'),a.querySelector('h3').textContent])'''))
    expected = [['project.html?id=' + p['slug'], p['name']] for p in projects]
    require(len(cards) == len(expected), f'catalog: {len(cards)} cards for {len(ids)} slugs')
    for card, target in zip(cards, expected):
        require(card == target, f'catalog mismatch: {card} vs {target}')
    page.goto(SITE + 'catalog.html')
    page.select_option('#sort', 'recent')
    recent = []
    for url in page.eval_on_selector_all('#pager a', 'as=>as.map(a=>a.href)') or [page.url]:
        require(parse_qs(urlsplit(url).query).get('sort') == ['recent'], f'lost sort: {url}')
        page.goto(url)
        recent.extend(page.eval_on_selector_all('#project-grid .card',
            "as=>as.map(a=>a.getAttribute('href'))"))
    require(recent == [href for href, _ in reversed(expected)], 'recent catalog order mismatch')
    for p in projects:
        detail(page, p, ids)

    page.goto(SITE + 'looks/index.html')
    models = page.evaluate('models')
    require(models, 'empty looks archive')
    for index, model in enumerate(models):
        page.locator('#grid .open').nth(index).evaluate('button => button.click()')
        for key in ('preview', 'pack'):
            require(page.get_attribute('#' + key, 'href') == model.get(key),
                    f"{model['id']}: wrong {key} link")
        page.locator('dialog').evaluate('dialog => dialog.close()')
        for key in ('cover', 'back', 'preview', 'pack'):
            if model.get(key):
                local(page.url, model[key], ids)

    # Parse other entry points as inert HTML, without executing their scripts.
    for path in [*ROOT.glob('*.html'), ROOT / 'looks/index.html']:
        base = SITE + path.relative_to(ROOT).as_posix()
        refs = page.evaluate('''html => Array.from(
            new DOMParser().parseFromString(html,'text/html').querySelectorAll('[href],[src]'),
            el=>el.getAttribute('href') ?? el.getAttribute('src'))''', path.read_text('utf8'))
        for ref in refs:
            if not ref.startswith('#'):
                local(base, ref, ids)
    for path in ROOT.glob('projects/*/README.md'):
        for ref in re.findall(r'\]\(([^)\s]+)\)', path.read_text('utf8')):
            local(SITE + path.relative_to(ROOT).as_posix(), ref, ids)
    require(not errors, '\n'.join(errors))
    print(f'OK: {len(ids)} projects, {len(pages)} catalog pages, {len(models)} looks')


if __name__ == '__main__':
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome')) as browser:
            audit(browser)
            audit_harbor(browser)
