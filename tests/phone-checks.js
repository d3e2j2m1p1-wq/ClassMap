// Shared checks for the phone tests (tests/phone-*.spec.js): the same rules for every app on a phone.
// See the phone plan: 44 px to tap, 16 px text in text boxes, nothing scrolls sideways, nothing covers the work.

export const PHONE = {
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
};

// Nothing on the page is wider than the screen
export const noSideways = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.body.scrollWidth <= innerWidth);

// Buttons inside `root` that are on screen and smaller than 44 × 44 px (their labels, for the error message).
// `allow`: selectors that may be smaller, each named on purpose in the test.
export const smallTargets = (page, root, allow = []) => page.evaluate(([root, allow]) => {
  const out = [];
  document.querySelectorAll(`${root} button, ${root} [role=button], ${root} [role=tab], ${root} a[href]`).forEach(el => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (!r.width || !r.height || s.visibility === 'hidden' || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return;
    if (allow.some(a => el.matches(a))) return;
    if (r.width < 43.5 || r.height < 43.5) out.push(`${Math.round(r.width)}×${Math.round(r.height)} ${(el.getAttribute('aria-label') || el.textContent || el.className).trim().slice(0, 30)}`);
  });
  return out;
}, [root, allow]);

// Text boxes on screen whose text is under 16 px (Safari zooms the page when they're tapped)
export const smallInputs = page => page.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]), textarea, select')]
  .filter(e => e.getBoundingClientRect().width && getComputedStyle(e).visibility !== 'hidden')
  .filter(e => parseFloat(getComputedStyle(e).fontSize) < 16)
  .map(e => e.id || e.className || e.name || e.tagName));

// What is drawn at a point of the screen is inside `selector` (nothing covers it)
export const shows = (page, x, y, selector) => page.evaluate(([x, y, sel]) => !!document.elementFromPoint(x, y)?.closest(sel), [x, y, selector]);

// The box of an element once it has stopped moving (sheets slide when they open and fold)
export async function settledBox(locator) {
  let last = null;
  for (let i = 0; i < 40; i++) {
    const b = await locator.boundingBox();
    if (b && last && Math.abs(b.y - last.y) < 0.5 && Math.abs(b.height - last.height) < 0.5) return b;
    last = b;
    await locator.page().waitForTimeout(60);
  }
  return last;
}
