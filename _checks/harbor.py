"""Exercise the actual harbor module in an offline Chromium context."""
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]

# Append inside the module only in the test browser. Fixed time steps exercise
# the game's movement and collision checks independently of the GPU frame rate.
PROBE = """
window.checkHarbor = () => {
  const failures = []
  const check = (ok, label) => { if (!ok) failures.push(label) }
  const travel = $('travel')
  for (const option of travel.options) {
    if (!option.value) continue
    travel.value = option.value
    travel.dispatchEvent(new Event('change'))
    const [u,v] = destinations[option.value]
    check(x === u && z === v && Number.isFinite(ground(x,z)), option.value)
  }
  function drive(u,v,key,distance) {
    x=u; z=v; angle=0
    keys.add(key)
    for (let i=0; i<distance; i+=.04) step(.04/1.46)
    keys.clear()
  }
  const {west,east,z:mid} = causeway
  // From the south bridge, skirt the observatory and reach the island street.
  drive(-1.1,9.73,'KeyS',1.68)
  check(z>11.35, 'south landing')
  drive(x,z,'KeyD',6.04)
  check(x>4.9, 'quay approach '+[x,z])
  drive(x,z,'KeyS',2.12)
  check(Math.abs(z-mid)<.1, 'west landing '+[x,z])
  drive(x,z,'KeyD',11.4)
  check(x>16, 'island street '+[x,z])
  for (const offset of [-.48,0,.48]) {
    drive(west-.5,mid+offset,'KeyD',east-west+1)
    check(x>east+.4, 'eastbound '+offset)
    drive(east+.5,mid+offset,'KeyA',east-west+1)
    check(x<west-.4, 'westbound '+offset)
  }
  for (const side of [-1,1]) {
    for (const u of [east-.62,east-.24]) {
      drive(u,mid,side>0?'KeyS':'KeyW',1)
      check(Math.abs(z-mid)<.7, 'crossed island rail '+[u,side])
    }
  }
  for (const [u,start,end] of bridges) {
    drive(u,start-.2,'KeyS',end-start+.5)
    check(z>end+.2, 'lamp bridge '+u)
    for (const side of [-1,1])
      check(ground(u+side*.677,end)===null, 'quay post '+[u,side])
  }
  for (const v of crossings) {
    drive(-9.3,v,'KeyD',3.4)
    check(x>-6, 'canal '+v)
  }
  return failures
}
"""


def audit_harbor(browser):
    with browser.new_context(offline=True, service_workers='block',
                             viewport={'width': 480, 'height': 320}) as context:
        def serve(route):
            name = urlsplit(route.request.url).path.lstrip('/')
            if name == 'harbor.js':
                route.fulfill(body=(ROOT / name).read_text('utf8') + PROBE,
                              content_type='text/javascript')
            elif name in ('harbor.html', 'vendor/three.module.min.js', 'vendor/harbor.woff'):
                route.fulfill(path=ROOT / name)
            else:
                route.abort()

        context.route('**/*', serve)
        page = context.new_page()
        page.goto('https://harbor.invalid/harbor.html')
        page.wait_for_function("document.getElementById('hint').hidden && window.checkHarbor !== undefined", timeout=60000)
        failures = page.evaluate('checkHarbor()')
        if failures:
            raise ValueError(f'Harbor: {failures}')
        print('OK: harbor travel, bridges and rails')
