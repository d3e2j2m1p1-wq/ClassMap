// Guides, privacy and contact pages (English and Spanish): the back-to-top button, the language link,
// and the contact form
const ES = document.documentElement.lang === 'es';
// Español / English: remember the choice for every ClassMap app (cm-lang), so pages and apps open in it
document.querySelectorAll('.lang-link').forEach(a => a.addEventListener('click', () => {
  try { localStorage.setItem('cm-lang', a.dataset.lang); } catch {}
}));
const up = document.querySelector('.to-top');
if (up) {
  const show = () => up.classList.toggle('show', scrollY > innerHeight * 0.8);
  addEventListener('scroll', show, { passive: true });
  show();
}
document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });

// ── Contact: the message opens in the teacher's own email app (nothing goes through a server) ──
const EMAIL = 'ClassMapCreate@gmail.com';
const form = document.getElementById('contactForm');
if (form) {
  form.addEventListener('submit', e => {
    e.preventDefault();
    const topic = form.querySelector('input[name=topic]:checked')?.value || 'Question';
    const name = form.name.value.trim(), school = form.school.value.trim(), msg = form.message.value.trim();
    if (!msg) { form.message.focus(); return; }
    const body = [msg, '', '—', name && `${ES ? 'De' : 'From'}: ${name}`, school && `${ES ? 'Escuela / puesto' : 'School / role'}: ${school}`,
      `${ES ? 'Enviado desde classmap.dev/es/contacto' : 'Sent from classmap.dev/contact'} · ${navigator.userAgent}`]
      .filter(x => x !== false && x !== '').join('\n');
    // the subject stays in English (the topic's value) so every message sorts the same way
    const url = `mailto:${EMAIL}?subject=${encodeURIComponent(`ClassMap: ${topic}${ES ? ' (ES)' : ''}`)}&body=${encodeURIComponent(body)}`;
    (window.__cmOpenMail || (u => { location.href = u; }))(url);   // the hook is for tests
    document.getElementById('contactSent').hidden = false;
  });
  document.querySelector('.copy-btn')?.addEventListener('click', async e => {
    try { await navigator.clipboard.writeText(EMAIL); e.target.textContent = ES ? 'Copiado ✓' : 'Copied ✓'; } catch { e.target.textContent = ES ? 'Selecciona y copia' : 'Select & copy'; }
    setTimeout(() => { e.target.textContent = ES ? 'Copiar' : 'Copy'; }, 2000);
  });
}
