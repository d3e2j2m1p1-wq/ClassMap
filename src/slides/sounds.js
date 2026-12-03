// ═══════════════════════════════════════════════
//  ClassMap Slides: the sound library. 21 music loops and 88 sound effects, original works by the
//  Doory contributors, given to the public domain (CC0 1.0: https://creativecommons.org/publicdomain/zero/1.0/),
//  from github.com/shaongitbd/doory (backend/data/audio). Made into MP3 so every browser plays them,
//  in public/sounds/. A sound is fetched only when it's played (then kept for offline use).
//    [id, kind: 'music'|'sfx', title, group, seconds, words to search]
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { el, esc, $, $$, openDialog } from './ui.js';

export const SOUNDS = [
  ['sunrise-run', 'music', "Sunrise Run", 'upbeat', 31.0, "happy energetic intro summer"],
  ['good-morning-energy', 'music', "Good Morning Energy", 'upbeat', 32.0, "positive bright vlog morning"],
  ['bright-side', 'music', "Bright Side", 'upbeat', 30.0, "feel good party dance promo"],
  ['still-water', 'music', "Still Water", 'calm', 42.4, "peaceful piano relax meditation"],
  ['morning-mist', 'music', "Morning Mist", 'calm', 40.0, "soft dreamy wellness slow"],
  ['gentle-tide', 'music', "Gentle Tide", 'calm', 45.0, "harp gentle spa sleep"],
  ['rising-horizon', 'music', "Rising Horizon", 'cinematic', 42.7, "epic trailer drums build"],
  ['epic-journey', 'music', "Epic Journey", 'cinematic', 38.4, "adventure heroic film bells"],
  ['vast-skies', 'music', "Vast Skies", 'cinematic', 48.0, "atmospheric documentary wide slow"],
  ['rainy-window', 'music', "Rainy Window", 'lofi', 50.5, "chill study jazzy vinyl"],
  ['late-night-study', 'music', "Late Night Study", 'lofi', 46.8, "focus guitar night mellow"],
  ['coffee-break', 'music', "Coffee Break", 'lofi', 43.6, "cafe relaxed warm tape"],
  ['forward-motion', 'music', "Forward Motion", 'corporate', 35.6, "business presentation success positive"],
  ['clear-vision', 'music', "Clear Vision", 'corporate', 38.4, "technology innovation startup clean"],
  ['team-spirit', 'music', "Team Spirit", 'corporate', 34.3, "teamwork inspiring piano explainer"],
  ['jelly-bounce', 'music', "Jelly Bounce", 'playful', 33.1, "fun kids cartoon bouncy"],
  ['pogo-parade', 'music', "Pogo Parade", 'playful', 30.5, "happy toys upbeat cheeky"],
  ['tiny-circus', 'music', "Tiny Circus", 'playful', 36.4, "circus silly comedy march"],
  ['tension-rising', 'music', "Tension Rising", 'dramatic', 34.9, "suspense urgent trailer strings"],
  ['final-stand', 'music', "Final Stand", 'dramatic', 32.0, "battle intense drums power"],
  ['dark-pulse', 'music', "Dark Pulse", 'dramatic', 38.4, "mystery night tech heavy"],
  ['click-soft', 'sfx', "Soft Click", 'everyday', 0.1, "click button tap"],
  ['click-sharp', 'sfx', "Sharp Click", 'everyday', 0.1, "click button mouse"],
  ['tap', 'sfx', "Tap", 'everyday', 0.1, "tap touch screen"],
  ['tick', 'sfx', "Tick", 'everyday', 0.1, "tick clock timer"],
  ['tock', 'sfx', "Tock", 'everyday', 0.1, "tock clock timer"],
  ['toggle-on', 'sfx', "Toggle On", 'everyday', 0.2, "switch on enable"],
  ['toggle-off', 'sfx', "Toggle Off", 'everyday', 0.2, "switch off disable"],
  ['pop-small', 'sfx', "Small Pop", 'fun', 0.1, "pop bubble appear"],
  ['pop-bright', 'sfx', "Bright Pop", 'fun', 0.2, "pop appear notification"],
  ['notification-bright', 'sfx', "Notification", 'answers', 1.1, "notification alert message"],
  ['notification-soft', 'sfx', "Soft Notification", 'everyday', 1.2, "notification gentle message"],
  ['message-sent', 'sfx', "Message Sent", 'everyday', 0.3, "send message whoosh"],
  ['message-received', 'sfx', "Message Received", 'everyday', 1.1, "receive message ding"],
  ['success', 'sfx', "Success", 'answers', 1.3, "success done complete win"],
  ['error', 'sfx', "Error", 'answers', 0.4, "error wrong fail buzz"],
  ['warning', 'sfx', "Warning", 'answers', 0.6, "warning alert caution"],
  ['select', 'sfx', "Select", 'everyday', 0.3, "select choose pick"],
  ['deselect', 'sfx', "Deselect", 'everyday', 0.3, "deselect release drop"],
  ['drop-in', 'sfx', "Drop In", 'everyday', 0.2, "drop place snap"],
  ['camera-shutter', 'sfx', "Camera Shutter", 'everyday', 0.2, "camera photo shutter capture"],
  ['key-press', 'sfx', "Key Press", 'everyday', 0.1, "keyboard type key"],
  ['typing', 'sfx', "Typing", 'everyday', 1.0, "keyboard typing type writing"],
  ['crumple', 'sfx', "Paper Crumple", 'everyday', 0.6, "paper delete trash crumple"],
  ['whoosh-fast', 'sfx', "Fast Whoosh", 'motion', 0.5, "whoosh fast transition swoosh"],
  ['whoosh-soft', 'sfx', "Soft Whoosh", 'motion', 0.9, "whoosh soft air transition"],
  ['whoosh-deep', 'sfx', "Deep Whoosh", 'motion', 1.1, "whoosh deep heavy transition"],
  ['whoosh-airy', 'sfx', "Airy Whoosh", 'motion', 0.8, "whoosh airy light transition"],
  ['swoosh-up', 'sfx', "Swoosh Up", 'motion', 0.6, "swoosh up rise transition"],
  ['swoosh-down', 'sfx', "Swoosh Down", 'motion', 0.6, "swoosh down fall transition"],
  ['swipe-left', 'sfx', "Swipe Left", 'motion', 0.4, "swipe left slide transition"],
  ['swipe-right', 'sfx', "Swipe Right", 'motion', 0.4, "swipe right slide transition"],
  ['swipe-quick', 'sfx', "Quick Swipe", 'motion', 0.2, "swipe quick flick ui"],
  ['air-burst', 'sfx', "Air Burst", 'motion', 0.4, "air burst puff blow"],
  ['transition-sweep', 'sfx', "Transition Sweep", 'motion', 1.9, "transition sweep cut scene"],
  ['reverse-swell', 'sfx', "Reverse Swell", 'reveal', 1.4, "reverse swell build transition"],
  ['riser-short', 'sfx', "Short Riser", 'reveal', 1.5, "riser build rise short"],
  ['riser-long', 'sfx', "Long Riser", 'reveal', 3.5, "riser build rise tension"],
  ['riser-tension', 'sfx', "Tension Riser", 'reveal', 3.0, "riser tension suspense cinematic"],
  ['downer', 'sfx', "Downer", 'motion', 1.4, "downer fall drop descend"],
  ['hit-soft', 'sfx', "Soft Hit", 'everyday', 0.3, "hit soft thud impact"],
  ['hit-medium', 'sfx', "Hit", 'everyday', 0.5, "hit punch impact"],
  ['hit-heavy', 'sfx', "Heavy Hit", 'everyday', 1.7, "hit heavy slam impact"],
  ['hit-cinematic', 'sfx', "Cinematic Hit", 'reveal', 2.9, "hit cinematic trailer boom"],
  ['boom', 'sfx', "Boom", 'reveal', 3.0, "boom explosion low bass"],
  ['thud', 'sfx', "Thud", 'everyday', 0.4, "thud drop low impact"],
  ['slam', 'sfx', "Slam", 'everyday', 1.0, "slam door bang impact"],
  ['stomp', 'sfx', "Stomp", 'everyday', 0.3, "stomp foot step impact"],
  ['cymbal-crash', 'sfx', "Cymbal Crash", 'reveal', 2.6, "crash cymbal accent impact"],
  ['stinger-brass', 'sfx', "Brass Stinger", 'reveal', 2.1, "stinger brass dramatic sting"],
  ['drum-roll', 'sfx', "Drum Roll", 'reveal', 2.5, "drum roll build reveal"],
  ['sparkle', 'sfx', "Sparkle", 'reveal', 1.6, "sparkle magic shine glitter"],
  ['twinkle', 'sfx', "Twinkle", 'reveal', 1.3, "twinkle star magic fairy"],
  ['shimmer', 'sfx', "Shimmer", 'reveal', 3.2, "shimmer glow magic dreamy"],
  ['glitter', 'sfx', "Glitter", 'reveal', 1.5, "glitter sparkle confetti celebrate"],
  ['chime-high', 'sfx', "High Chime", 'answers', 3.8, "chime bell ding high"],
  ['chime-low', 'sfx', "Low Chime", 'answers', 5.8, "chime bell gong low"],
  ['ding', 'sfx', "Ding", 'answers', 2.1, "ding bell ping service"],
  ['ding-dong', 'sfx', "Ding Dong", 'answers', 1.8, "doorbell ding dong bell"],
  ['wind-chimes', 'sfx', "Wind Chimes", 'everyday', 3.6, "chimes wind bells calm"],
  ['harp-gliss', 'sfx', "Harp Glissando", 'reveal', 2.2, "harp gliss magic transition"],
  ['magic-wand', 'sfx', "Magic Wand", 'reveal', 1.4, "magic wand spell fairy"],
  ['level-up', 'sfx', "Level Up", 'answers', 1.4, "level up win game achievement"],
  ['coin', 'sfx', "Coin", 'answers', 0.7, "coin collect game reward"],
  ['boing', 'sfx', "Boing", 'fun', 0.7, "boing spring bounce cartoon"],
  ['bubble-pop', 'sfx', "Bubble Pop", 'fun', 0.1, "bubble pop water cute"],
  ['bloop', 'sfx', "Bloop", 'fun', 0.2, "bloop bubble water cute"],
  ['slide-whistle-up', 'sfx', "Slide Whistle Up", 'fun', 0.7, "whistle slide up cartoon"],
  ['slide-whistle-down', 'sfx', "Slide Whistle Down", 'fun', 0.8, "whistle slide down cartoon"],
  ['squeak', 'sfx', "Squeak", 'fun', 0.2, "squeak toy rubber cute"],
  ['balloon-pop', 'sfx', "Balloon Pop", 'fun', 0.2, "balloon pop burst party"],
  ['party-horn', 'sfx', "Party Horn", 'answers', 0.7, "party horn celebrate birthday"],
  ['applause-clap', 'sfx', "Hand Clap", 'answers', 0.4, "clap hands applause cheer"],
  ['finger-snap', 'sfx', "Finger Snap", 'fun', 0.1, "snap finger click cool"],
  ['zap', 'sfx', "Zap", 'fun', 0.3, "zap electric spark laser"],
  ['laser', 'sfx', "Laser", 'fun', 0.4, "laser sci-fi shoot game"],
  ['beep', 'sfx', "Beep", 'everyday', 0.2, "beep tone computer signal"],
  ['double-beep', 'sfx', "Double Beep", 'answers', 0.3, "beep confirm computer signal"],
  ['data-burst', 'sfx', "Data Burst", 'everyday', 0.6, "data computer transfer digital"],
  ['glitch', 'sfx', "Glitch", 'everyday', 0.5, "glitch digital error distort"],
  ['power-up', 'sfx', "Power Up", 'fun', 0.8, "power up charge game"],
  ['power-down', 'sfx', "Power Down", 'fun', 0.9, "power down shutdown off"],
  ['boot', 'sfx', "Boot Up", 'everyday', 1.5, "boot start computer startup"],
  ['scan', 'sfx', "Scan", 'everyday', 0.9, "scan search radar sci-fi"],
  ['radar-ping', 'sfx', "Radar Ping", 'everyday', 1.5, "radar sonar ping detect"],
  ['water-drop', 'sfx', "Water Drop", 'everyday', 1.2, "water drop drip calm"],
  ['wind-gust', 'sfx', "Wind Gust", 'everyday', 2.4, "wind gust air storm"],
  ['bird-chirp', 'sfx', "Bird Chirp", 'everyday', 0.4, "bird chirp tweet morning"],
  ['heartbeat', 'sfx', "Heartbeat", 'everyday', 0.6, "heartbeat pulse tension life"],
];
export const SOUND_GROUPS = {
  music: [['upbeat', 'Upbeat'], ['calm', 'Calm'], ['lofi', 'Lo-fi'], ['playful', 'Playful'], ['cinematic', 'Cinematic'], ['corporate', 'Business'], ['dramatic', 'Dramatic']],
  sfx: [['answers', 'Right and wrong'], ['reveal', 'Reveal'], ['motion', 'Whoosh'], ['fun', 'Fun'], ['everyday', 'Everyday']],
};
const byId = new Map(SOUNDS.map(s => [s[0], s]));
export const soundInfo = id => byId.get(id) || null;
export const soundTitle = id => (byId.get(id) ? t(byId.get(id)[2]) : '');
export const soundURL = id => { const s = byId.get(id); return s ? `/sounds/${s[1]}/${s[0]}.mp3` : ''; };

// ── Playing ──
let fx = [], musicEl = null, musicId = '';
export function playSound(id, { volume = 1 } = {}) {
  const u = soundURL(id);
  if (!u) return null;
  const a = new Audio(u);
  a.volume = Math.max(0, Math.min(1, volume));
  fx = fx.filter(x => !x.ended && !x.paused);
  fx.push(a);
  a.play().catch(() => {});
  return a;
}
// One music loop at a time; asking for the one that's playing keeps it going
export function playMusic(id, { volume = 0.6 } = {}) {
  if (!id || id === 'stop' || !soundURL(id)) { stopMusic(); return; }
  if (musicEl && musicId === id) { musicEl.volume = volume; return; }
  stopMusic();
  musicEl = new Audio(soundURL(id));
  musicEl.loop = true;
  musicEl.volume = volume;
  musicId = id;
  musicEl.play().catch(() => {});
}
export function stopMusic() {
  if (musicEl) { musicEl.pause(); musicEl.removeAttribute('src'); musicEl.load(); }
  musicEl = null; musicId = '';
}
export const musicPlaying = () => musicId;
export function stopAllSounds() { fx.forEach(a => a.pause()); fx = []; stopMusic(); }

// ── Choosing a sound: groups, search, ▶ to listen. → Promise<id | '' (no sound) | null (cancelled)>
const PLAY = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg>';
const STOP = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor"/></svg>';
export async function pickSound({ kind = 'sfx', value = '', title } = {}) {
  let chosen = value || '', group = '', query = '', listening = null, listenId = '';
  const groups = SOUND_GROUPS[kind];
  const body = el('div', { class: 'sl-sndpick' });
  body.innerHTML = `<input type="search" class="sl-snd-q" placeholder="${esc(t('Search sounds'))}" aria-label="${esc(t('Search sounds'))}">
    <div class="sl-snd-groups" role="group" aria-label="${esc(t('Kinds of sound'))}">
      <button type="button" class="sl-mood" data-g="" aria-pressed="true">${esc(t('All'))}</button>
      ${groups.map(([g, l]) => `<button type="button" class="sl-mood" data-g="${g}" aria-pressed="false">${esc(t(l))}</button>`).join('')}
    </div>
    <div class="sl-snd-list" role="listbox" aria-label="${esc(kind === 'music' ? t('Music') : t('Sound effects'))}"></div>
    <p class="sl-snd-note">${esc(t('Sounds from the Doory sound library, free to use (public domain).'))}</p>`;
  const list = $('.sl-snd-list', body);
  const stopListening = () => { listening?.pause(); listening = null; listenId = ''; };
  const paint = () => {
    const q = query.toLowerCase();
    const rows = SOUNDS.filter(s => s[1] === kind && (!group || s[3] === group) && (!q || (s[2] + ' ' + t(s[2]) + ' ' + s[5]).toLowerCase().includes(q)));
    list.innerHTML = `<div class="sl-snd-row${!chosen ? ' on' : ''}" role="option" aria-selected="${!chosen}" data-id="" tabindex="0"><span class="sl-snd-name">${esc(t('No sound'))}</span></div>` +
      rows.map(s => `<div class="sl-snd-row${chosen === s[0] ? ' on' : ''}" role="option" aria-selected="${chosen === s[0]}" data-id="${s[0]}" tabindex="0">
        <button type="button" class="sl-snd-play" data-play="${s[0]}" aria-label="${esc(t('Listen to {}', t(s[2])))}">${listenId === s[0] ? STOP : PLAY}</button>
        <span class="sl-snd-name">${esc(t(s[2]))}</span><span class="sl-snd-len">${s[4] < 1 ? '<1' : Math.round(s[4])} s</span></div>`).join('');
  };
  body.addEventListener('click', e => {
    const g = e.target.closest('[data-g]');
    if (g) { group = g.dataset.g; $$('[data-g]', body).forEach(b => b.setAttribute('aria-pressed', String(b === g))); paint(); return; }
    const p = e.target.closest('[data-play]');
    if (p) {
      const id = p.dataset.play;
      if (listenId === id) stopListening();
      else { stopListening(); listenId = id; listening = new Audio(soundURL(id)); listening.addEventListener('ended', () => { listenId = ''; paint(); }); listening.play().catch(() => {}); }
      paint(); return;
    }
    const r = e.target.closest('.sl-snd-row');
    if (r) { chosen = r.dataset.id; paint(); }
  });
  body.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('sl-snd-row')) { e.preventDefault(); chosen = e.target.dataset.id; paint(); list.querySelector(`[data-id="${chosen}"]`)?.focus(); } });
  // typing searches every kind of sound
  $('.sl-snd-q', body).addEventListener('input', e => {
    query = e.target.value;
    if (query && group) { group = ''; $$('[data-g]', body).forEach(b => b.setAttribute('aria-pressed', String(!b.dataset.g))); }
    paint();
  });
  paint();
  const r = await openDialog({ title: title || (kind === 'music' ? t('Music') : t('Sound effect')), body, className: 'sl-snd-dialog',
    actions: [{ label: t('Cancel'), value: null }, { label: t('Done'), kind: 'primary', value: 'ok' }] });
  stopListening();
  return r === 'ok' ? chosen : null;
}
