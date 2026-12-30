"""The screen walk: open the game's screens in a real browser and check them.

    python3 tools/screens.py                    walk every screen: desktop, a phone, and a small phone (360 wide)
    python3 tools/screens.py norfolk menu-ship  only screens whose name starts so
    python3 tools/screens.py --compare DIR      walk, then compare with an earlier walk's folder
    python3 tools/screens.py --wander 400       press 400 buttons as a player might, on several seeds
    python3 tools/screens.py --root DIR         walk another copy of the game (to compare two versions)
    python3 tools/screens.py --out DIR          where the pictures go (default build/screens)

The list of screens is tools/screen_states.js. A screen fails the walk if it
raises an error, a picture is missing, it comes up empty, its expected words
aren't there, its text is hard to read, or it scrolls sideways on a phone. Beside each picture the walk
saves the screen's HTML, so two versions can be compared exactly.
Needs Python's playwright with Chromium, and Pillow for --compare.
"""
import argparse
import hashlib
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
SIZES = {"desktop": (1280, 900), "phone": (390, 844), "small": (360, 740)}
STILL = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}"
SETTINGS = json.dumps({"dev": True, "reduceMotion": True})
HTML = "()=>document.querySelector('#app').innerHTML"


class Walk:
    def __init__(self, browser, root, size):
        self.url = (root / "index.html").as_uri()
        self.errors = []
        w, h = SIZES[size]
        self.page = browser.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce").new_page()
        self.page.on("pageerror", lambda e: self.errors.append("error: " + str(e.stack or e)))
        self.page.on("console", lambda m: self.errors.append("console: " + m.text) if m.type == "error" else None)
        self.page.set_default_timeout(3000)
        # The same clock and the same new-game seeds every time, so two runs match.
        self.page.clock.set_fixed_time("2026-01-01T12:00:00Z")
        self.page.add_init_script("(() => { let n = 7; Math.random = () => (n = (n * 1103515245 + 12345) % 2147483648) / 2147483648; })()")

    def load(self):
        self.page.goto(self.url)
        self.page.add_style_tag(content=STILL)

    def tools(self):
        self.page.add_script_tag(path=str(HERE / "screen_states.js"))

    def put(self, save=None, draft=None):
        """Start from a clean browser holding only this save (or creator draft)."""
        self.page.evaluate("""([save, draft, settings]) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('pirate-chronicle-settings', settings);
          if (save) localStorage.setItem('pirate-chronicle-save', save); if (draft) localStorage.setItem('pirate-chronicle-draft', draft); }""",
                           [save, draft, SETTINGS])
        self.load()

    def open(self, name):
        self.load()
        self.tools()
        entry = self.page.evaluate("n => { const e = SCREENS.find(x => x[0] === n); return { kind: e[1] && typeof e[1] === 'object' ? e[1] : null, clicks: e[2], expect: e[3] }; }", name)
        save = self.page.evaluate("n => screenSave(n)", name)
        if entry["kind"]:
            draft = self.page.evaluate("n => screenDraft(n)", name)
            self.put(draft=draft)
            self.page.click('[data-act="new"]')
            self.page.click("#pskip, .pro-skip, button:has-text('Skip')")
        else:
            self.put(save=save)
            if save and entry["clicks"] is not None:
                self.page.click('[data-act="continue"]')
        for c in entry["clicks"] or []:
            hit = self.page.locator(c)
            shown = [hit.nth(i) for i in range(hit.count()) if hit.nth(i).is_visible()]
            if not shown:
                raise RuntimeError("no button for " + c)
            shown[0].click()
        # Fonts and pictures in, then still.
        self.page.evaluate("() => document.fonts.ready.then(() => Promise.all([...document.images].filter(i => i.offsetParent || i.loading !== 'lazy').map(i => { i.loading = 'eager'; return i.decode().catch(() => 0); }))).then(() => 1)")
        self.page.wait_for_timeout(900 if name.startswith("prologue") else 60)
        return entry


# Text that's hard to read: every visible piece of text against the solid
# colors behind it (pictures and gradients count as their fallback color).
DIM = """() => {
  const num = c => { const m = c.match(/[\\d.]+/g).map(Number); return m.length < 4 ? [...m, 1] : m; };
  const lum = c => { const l = c.slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * l[0] + .7152 * l[1] + .0722 * l[2]; };
  const out = [], seen = new Set(), walk = document.createTreeWalker(document.querySelector('#app'), NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode, el = n.parentElement;
    if (!n.textContent.trim() || !el.offsetParent || el.closest('svg, option, .pro, .hidden')) continue;
    let layers = [], faint = false;
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e), b = num(s.backgroundColor);
      if (Number(s.opacity) < .9) faint = true;
      if (b[3] > 0) { layers.push(b); if (b[3] === 1) break; }
    }
    if (faint) continue; // greyed out on purpose
    let back = [5, 10, 18];
    for (const l of layers.reverse()) back = back.map((v, i) => l[i] * l[3] + v * (1 - l[3]));
    const a = lum(num(getComputedStyle(el).color)), b = lum(back), c = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    if (c < 3.8) { const key = el.className + c.toFixed(1); if (!seen.has(key)) { seen.add(key); out.push('"' + n.textContent.trim().slice(0, 28) + '" ' + c.toFixed(1)); } }
  }
  return out.slice(0, 6); }"""


def look(w, size, name):
    """What's wrong with the screen now showing, as a list of words."""
    p, bad = w.page, list(w.errors)
    text = p.inner_text("#app")
    if len(text.strip()) < 20 and not name.startswith("prologue"):
        bad.append("the screen is empty")
    dim = p.evaluate(DIM)
    if dim:
        bad.append("hard to read: " + ", ".join(dim))
    for word in ("undefined", "NaN", "[object"):
        if word in text:
            bad.append('the text says "%s"' % word)
    for t in p.eval_on_selector_all(".artmissing", "e => e.map(x => x.textContent)"):
        bad.append(t)
    if size != "desktop":
        over = p.evaluate("() => document.documentElement.scrollWidth - innerWidth")
        if over > 1:
            bad.append("scrolls sideways by %d pixels" % over)
    return bad, text


def walk(browser, root, out, names, sizes):
    failed = 0
    for size in sizes:
        w = Walk(browser, root, size)
        w.load()
        w.tools()
        todo = [n for n in w.page.evaluate("() => SCREENS.map(x => x[0])") if not names or any(n.startswith(x) for x in names)]
        folder = out / size
        folder.mkdir(parents=True, exist_ok=True)
        for old in folder.iterdir():
            if not names:
                old.unlink()
        tall = []
        for name in todo:
            w.errors.clear()
            try:
                entry = w.open(name)
                bad, text = look(w, size, name)
                if entry["expect"] and entry["expect"].lower() not in text.lower():
                    bad.append('"%s" is not on the screen' % entry["expect"])
            except Exception as e:  # a broken screen is a finding, not a crash
                bad = list(w.errors) + [str(e).split("\n")[0]]
            (folder / (name + ".html")).write_text(w.page.evaluate(HTML), encoding="utf-8")
            w.page.screenshot(path=str(folder / (name + ".png")), full_page=True)
            if size == "phone":
                h = w.page.evaluate("() => { const m = document.querySelector('.modal'); return Math.round(m ? m.scrollHeight : document.documentElement.scrollHeight); }")
                if h > SIZES[size][1] + 2:
                    tall.append((h, name))
            if bad:
                failed += 1
                print("  FAIL", size, name, "·", "; ".join(bad))
        print("%s: %d screens" % (size, len(todo)))
        if tall:  # a note, not a failure: some screens are meant to scroll
            print("  taller than one phone screen (%d): %s" % (SIZES[size][1], ", ".join("%s %d" % (n, h) for h, n in sorted(tall, reverse=True))))
    return failed


def compare(new, old):
    from PIL import Image, ImageChops
    diff = 0
    for f in sorted(new.rglob("*.html")):
        rel, o = f.relative_to(new), old / f.relative_to(new)
        if not o.exists():
            print("  NEW ", rel)
            continue
        words = []
        if f.read_text(encoding="utf-8") != o.read_text(encoding="utf-8"):
            words.append("the page's HTML differs")
        a, b = Image.open(f.with_suffix(".png")).convert("RGB"), Image.open(o.with_suffix(".png")).convert("RGB")
        if a.size != b.size:
            words.append("size %s, was %s" % (a.size, b.size))
        else:  # the browser rounds colors a little differently from run to run
            box = ImageChops.difference(a, b).convert("L").point(lambda v: 255 if v > 8 else 0).getbbox()
            if box:
                words.append("the picture differs at %s" % (box,))
        if words:
            diff += 1
            print("  DIFF", rel.with_suffix(""), "·", "; ".join(words))
    print("compared: %d different" % diff)
    return diff


# Buttons the wanderer leaves alone: they leave the page, or wipe the run.
SKIP = ["download", "copy", "loadfile", "pickfile", "title", "new", "quickstart", "exportlog", "copylog", "devjump"]
PRESS = """([n, skip]) => {
  const top = document.querySelector('.modal') || document;
  const b = [...top.querySelectorAll('button[data-act], button[data-lb], button[data-m]')].filter(x => !x.disabled && x.offsetParent && !skip.includes(x.dataset.act) && !/^dev/.test(x.dataset.act || ''));
  if (!b.length) return null;
  const x = b[n % b.length]; const label = (x.dataset.act || x.dataset.m || 'lb') + ' ' + x.textContent.trim().slice(0, 40); x.click(); return label; }"""


def wander(browser, root, out, steps, starts):
    """Press buttons in a fixed pseudo-random order. The trail of screens is
    hashed, so two versions of the game can be checked against each other."""
    failed, trail = 0, []
    for start in starts:
        w = Walk(browser, root, "desktop")
        w.load()
        w.tools()
        making = start.startswith("creator")
        if making:
            w.open(start)
        else:
            w.put(save=w.page.evaluate("n => screenSave(n)", start))
            w.page.click('[data-act="continue"]')
        n, h, pressed = int(hashlib.md5(start.encode()).hexdigest()[:8], 16), hashlib.md5(), []
        for _ in range(steps):
            n = (n * 1103515245 + 12345) % 2147483648
            try:
                label = w.page.evaluate(PRESS, [n >> 8, SKIP + (["quit", "begin"] if making else [])])
            except Exception as e:
                label = "(crash) " + str(e).split("\n")[0]
            if label is None:
                break
            pressed.append(label)
            page = w.page.evaluate(HTML)
            h.update(page.encode("utf-8"))
            trail.append("%s %4d %s | %s" % (start, len(pressed), hashlib.md5(page.encode("utf-8")).hexdigest()[:10], label))
            if w.errors:
                failed += 1
                print("  FAIL", start, "after", pressed[-3:], "·", w.errors[0])
                w.errors.clear()
        print("wander %-22s %4d presses  %s" % (start, len(pressed), h.hexdigest()[:12]))
    out.mkdir(parents=True, exist_ok=True)
    (out / "wander.txt").write_text("\n".join(trail), encoding="utf-8")
    return failed


def main():
    a = argparse.ArgumentParser()
    a.add_argument("names", nargs="*")
    a.add_argument("--root", default=str(HERE.parent))
    a.add_argument("--out", default=str(HERE.parent / "build" / "screens"))
    a.add_argument("--compare")
    a.add_argument("--wander", type=int)
    a.add_argument("--size", choices=list(SIZES))
    o = a.parse_args()
    root, out = pathlib.Path(o.root).resolve(), pathlib.Path(o.out).resolve()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        if o.wander:
            bad = wander(browser, root, out, o.wander, o.names or ["ocracoke", "norfolk", "battle-start", "scene-first-visit", "sea-hatteras", "jail", "winter-split"])
        else:
            bad = walk(browser, root, out, o.names, [o.size] if o.size else list(SIZES))
        browser.close()
    if o.compare:
        bad += compare(out, pathlib.Path(o.compare).resolve())
    print("%d problem%s" % (bad, "" if bad == 1 else "s"))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
