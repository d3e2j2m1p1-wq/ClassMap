// The phone kit's base: the 760 px rule and the on-screen keyboard (see index.js)
export const PHONE_MAX = 760;
const mq = typeof matchMedia === 'function' ? matchMedia(`(max-width: ${PHONE_MAX}px)`) : null;
export const isPhone = () => !!mq && mq.matches;
export function onPhoneChange(fn) { mq?.addEventListener?.('change', () => fn(isPhone())); }

// The keyboard: the visual viewport gets much shorter than the window while it's up
let watching = false;
export function watchKeyboard() {
  if (watching || !window.visualViewport) return;
  watching = true;
  const vv = window.visualViewport;
  const check = () => {
    const typing = !!document.activeElement?.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]), textarea, select, [contenteditable="true"]');
    document.body.classList.toggle('ph-keyboard', isPhone() && typing && vv.height < innerHeight * 0.78);
  };
  vv.addEventListener('resize', check);
  document.addEventListener('focusin', () => setTimeout(check, 350));
  document.addEventListener('focusout', () => setTimeout(check, 50));
}
