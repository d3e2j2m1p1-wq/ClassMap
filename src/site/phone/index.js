// ═══════════════════════════════════════════════
//  The phone kit (see phone.css): shared by every ClassMap app on a phone.
//  · isPhone()        the 760 px rule, live
//  · watchKeyboard()  body.ph-keyboard while the on-screen keyboard is up (the tab bar steps aside,
//                     sheets sit on the keyboard)
//  · tabbar.js, sheet.js, topbar.js: the three pieces
// ═══════════════════════════════════════════════
import './phone.css';

export { PHONE_MAX, isPhone, onPhoneChange, watchKeyboard } from './core.js';
export { enhanceTabBar, phoneTabBar } from './tabbar.js';
export { openSheet, swipeSheet, closeSheets } from './sheet.js';
export { phoneTopBar } from './topbar.js';
