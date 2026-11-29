// ═══════════════════════════════════════════════
//  The starter wizard's deck types: 14 of them, for class, for students and for everyone, in
//  English and Spanish. No AI: each type is a well-tried shape for that kind of deck, filled in
//  with your topic and your answers, with prompts where your own words go.
//  A slide is { title, points: [text], layout?, extra?: (lang) => [block data], pic? }.
//  "{T}" is the topic.
// ═══════════════════════════════════════════════
export const GROUPS = [['class', 'For class'], ['students', 'For students'], ['everyone', 'For everyone']];

const T = (en, es) => ({ en, es });
const toggle = (q, a) => ({ type: 'toggle', title: q, open: false, doc: { type: 'doc', content: [{ type: 'paragraph', content: a ? [{ type: 'text', text: a }] : undefined }] } });
const table = rows => ({ type: 'table', header: true, rows });
const card = text => ({ type: 'card', tone: 'accent', doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } });
const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);
const qa = s => lines(s).map(l => { const m = l.split(/\s*[|=]\s*|\s+[-–—]\s+/); return [m[0], m.slice(1).join(' ') || '']; });
// how many points a slide gets, by "text amount"
const pts = (a, list) => list.slice(0, { little: 2, some: 3, lots: 5 }[a.text] || 3);
const extra = (a, n) => ({ short: 0, medium: 1, long: 2 }[a.length] ?? 1) * n;

export const TYPES = [
  // ── for class ──
  {
    id: 'topic', group: 'class', name: 'New topic', emoji: '💡', desc: 'Teach something new: goals, ideas, examples, practice, a check',
    pics: ['library/lightbulb.webp', 'pencil.webp'], tone: 'friendly',
    build: (a, L) => [
      { title: '{T}', points: [L(T('Grade {G}', 'Grado {G}'))], layout: 'title', pic: true },
      { title: L(T('What we will learn', 'Lo que vamos a aprender')), layout: 'agenda', points: pts(a, L(T(['What {T} is', 'Why it matters', 'Some examples', 'How to use it', 'A quick check'], ['Qué es {T}', 'Por qué importa', 'Algunos ejemplos', 'Cómo usarlo', 'Una comprobación rápida']))) },
      ...(a.length !== 'short' ? [{ title: L(T('Warm-up', 'Para empezar')), layout: 'big', points: [L(T('What do you already know about {T}?', '¿Qué sabes ya sobre {T}?'))] }] : []),
      { title: L(T('What is {T}?', '¿Qué es {T}?')), points: pts(a, L(T(['{T} is…', 'A key word: …', 'You can find it…', 'It matters because…', 'Remember: …'], ['{T} es…', 'Una palabra clave: …', 'Lo encontramos…', 'Importa porque…', 'Recuerda: …']))) },
      ...Array.from({ length: extra(a, 2) }, (_, i) => ({ title: L(T('Key idea {n}', 'Idea clave {n}')).replace('{n}', i + 1), points: pts(a, L(T(['The idea in one sentence: …', 'An example: …', 'Why it works: …', 'Watch out for: …', 'Try it: …'], ['La idea en una oración: …', 'Un ejemplo: …', 'Por qué funciona: …', 'Cuidado con: …', 'Pruébalo: …']))) })),
      { title: L(T('An example', 'Un ejemplo')), layout: 'image-left', points: pts(a, L(T(['Look at this: …', 'What do you notice?', 'How does it show {T}?', 'What would change if…?', 'Turn and talk.'], ['Mira esto: …', '¿Qué notas?', '¿Cómo muestra {T}?', '¿Qué cambiaría si…?', 'Coméntalo con un compañero.']))) },
      { title: L(T("Let's practice", 'A practicar')), layout: 'steps', points: L(T(['Try it on your own', 'Compare with a partner', 'Share with the class'], ['Inténtalo solo', 'Compara con un compañero', 'Compártelo con la clase'])) },
      ...(a.length !== 'short' ? [{ title: L(T('Check for understanding', 'Comprueba lo que aprendiste')), points: [], extra: L2 => [toggle(L2(T('Question 1: …', 'Pregunta 1: …')), L2(T('Answer: …', 'Respuesta: …'))), toggle(L2(T('Question 2: …', 'Pregunta 2: …')), L2(T('Answer: …', 'Respuesta: …')))] }] : []),
      { title: L(T('Today I learned', 'Hoy aprendí')), points: pts(a, L(T(['One thing I learned: …', 'One question I still have: …', 'One way I can use it: …', '…', '…'], ['Algo que aprendí: …', 'Una pregunta que todavía tengo: …', 'Una forma de usarlo: …', '…', '…']))) },
    ],
  },
  {
    id: 'vocabulary', group: 'class', name: 'Vocabulary', emoji: '🔤', desc: 'One slide a word: meaning, a sentence, a picture, then a check',
    ask: [{ id: 'words', label: 'The words (one a line; add a meaning after a dash: word - meaning)', rows: 6 }],
    pics: ['sticky.webp'], tone: 'friendly',
    build: (a, L) => {
      const words = qa(a.words);
      const list = words.length ? words : [[L(T('Word 1', 'Palabra 1')), ''], [L(T('Word 2', 'Palabra 2')), ''], [L(T('Word 3', 'Palabra 3')), '']];
      return [
        { title: L(T('{T} vocabulary', 'Vocabulario: {T}')), points: [L(T('{n} new words', '{n} palabras nuevas')).replace('{n}', list.length)], layout: 'title', pic: true },
        { title: L(T("Today's words", 'Las palabras de hoy')), layout: 'agenda', points: list.map(w => w[0]) },
        ...list.map(([w, m]) => ({ title: w, layout: 'image-right', points: [L(T('Meaning: ', 'Significado: ')) + (m || '…'), L(T('In a sentence: …', 'En una oración: …')), L(T('Sounds like / looks like: …', 'Se parece a: …'))].slice(0, a.text === 'little' ? 2 : 3) })),
        { title: L(T('Word check', 'Repaso de palabras')), points: [], extra: () => list.map(([w, m]) => toggle(w, m || '…')) },
      ];
    },
  },
  {
    id: 'review', group: 'class', name: 'Review game', emoji: '🎯', desc: 'Questions one at a time, with the answer behind a tap, and a score table',
    ask: [{ id: 'questions', label: 'Questions (one a line; add the answer after |: question | answer)', rows: 6 }],
    pics: ['star.webp'], tone: 'fun',
    build: (a, L) => {
      const qs = qa(a.questions);
      const n = { short: 5, medium: 8, long: 12 }[a.length] || 8;
      const list = qs.length ? qs : Array.from({ length: n }, (_, i) => [L(T('Question {n} about {T}?', '¿Pregunta {n} sobre {T}?')).replace('{n}', i + 1), L(T('Answer: …', 'Respuesta: …'))]);
      return [
        { title: L(T('{T}: review game', 'Juego de repaso: {T}')), points: [L(T('Get your team ready!', '¡Prepara a tu equipo!'))], layout: 'title', pic: true },
        { title: L(T('How to play', 'Cómo se juega')), layout: 'steps', points: L(T(['Make teams', 'Read the question together', 'Agree on one answer', 'Tap to check: a point if you got it'], ['Formen equipos', 'Lean la pregunta juntos', 'Pónganse de acuerdo en una respuesta', 'Toquen para comprobar: un punto si acertaron'])) },
        ...list.map(([q, ans], i) => ({ title: L(T('Question {n}', 'Pregunta {n}')).replace('{n}', i + 1), layout: 'big', points: [q], extra: L2 => [toggle(L2(T('Show the answer', 'Ver la respuesta')), ans || '…')] })),
        { title: L(T('Scores', 'Puntos')), points: [], extra: L2 => [table([[L2(T('Team', 'Equipo')), L2(T('Points', 'Puntos'))], [L2(T('Team 1', 'Equipo 1')), '0'], [L2(T('Team 2', 'Equipo 2')), '0'], [L2(T('Team 3', 'Equipo 3')), '0']])] },
      ];
    },
  },
  {
    id: 'bell', group: 'class', name: 'Bell ringer', emoji: '🔔', desc: 'A short warm-up question to start class',
    ask: [{ id: 'questions', label: 'The question (or a few, one a line)', rows: 3 }],
    pics: ['clock.webp'], tone: 'friendly',
    build: (a, L) => {
      const qs = lines(a.questions);
      return [
        { title: L(T('Bell ringer', 'Para empezar la clase')), points: ['{T}'], layout: 'title', pic: true },
        ...(qs.length ? qs : [L(T('What do you remember about {T}?', '¿Qué recuerdas sobre {T}?'))]).map(q => ({ title: L(T('Answer in your notebook', 'Responde en tu cuaderno')), layout: 'big', points: [q] })),
        { title: L(T('Talk about it', 'Coméntalo')), layout: 'steps', points: L(T(['Think on your own', 'Share with a partner', 'Share with the class'], ['Piensa solo', 'Compártelo con un compañero', 'Compártelo con la clase'])) },
      ];
    },
  },
  {
    id: 'exit', group: 'class', name: 'Exit ticket', emoji: '🎟️', desc: '3-2-1 or your own questions, to check what stuck',
    ask: [{ id: 'questions', label: 'Your own questions (optional, one a line)', rows: 3 }],
    pics: ['sticky.webp'], tone: 'friendly',
    build: (a, L) => {
      const qs = lines(a.questions);
      return [
        { title: L(T('Exit ticket', 'Boleto de salida')), points: ['{T}'], layout: 'title', pic: true },
        ...(qs.length ? qs.map((q, i) => ({ title: L(T('Question {n}', 'Pregunta {n}')).replace('{n}', i + 1), layout: 'big', points: [q] })) : [
          { title: L(T('3 things I learned', '3 cosas que aprendí')), points: ['…', '…', '…'] },
          { title: L(T('2 questions I still have', '2 preguntas que todavía tengo')), points: ['…', '…'] },
          { title: L(T("1 way I'll use this", '1 forma en que lo usaré')), points: ['…'] },
        ]),
        { title: L(T('Thank you!', '¡Gracias!')), layout: 'title', points: [L(T('Leave your ticket on the way out.', 'Deja tu boleto al salir.'))] },
      ];
    },
  },
  {
    id: 'sub', group: 'class', name: 'Sub plan', emoji: '🗒️', desc: 'Everything a guest teacher needs for the day',
    ask: [{ id: 'periods', label: "The day's schedule (one a line: time | class | plan)", rows: 5 }],
    pics: ['teacher-wave.webp'], tone: 'neutral',
    build: (a, L) => {
      const rows = lines(a.periods).map(l => l.split(/\s*\|\s*/));
      const sched = rows.length ? rows.map(r => [r[0] || '', r[1] || '', r.slice(2).join(' | ') || '']) : [['8:00', L(T('Homeroom', 'Tutoría')), '…'], ['9:00', '…', '…'], ['10:00', '…', '…']];
      return [
        { title: L(T('Welcome, guest teacher!', '¡Bienvenido, maestro suplente!')), points: ['{T}'], layout: 'title', pic: true },
        { title: L(T('About the class', 'Sobre la clase')), points: L(T(['Class rules: …', 'Helpful students: …', 'Seating chart: on my desk / in ClassMap', 'Students with needs to know: …'], ['Reglas de la clase: …', 'Estudiantes que ayudan: …', 'Mapa de asientos: en mi escritorio / en ClassMap', 'Necesidades a tener en cuenta: …'])) },
        { title: L(T("Today's schedule", 'El horario de hoy')), points: [], extra: L2 => [table([[L2(T('Time', 'Hora')), L2(T('Class', 'Clase')), L2(T('Plan', 'Plan'))], ...sched])] },
        { title: L(T('The lesson', 'La lección')), layout: 'steps', points: L(T(['Warm-up: …', 'Main task: …', 'If they finish early: …'], ['Para empezar: …', 'Tarea principal: …', 'Si terminan antes: …'])) },
        { title: L(T('Routines', 'Rutinas')), layout: 'two', points: L(T(['Bathroom: …', 'Attendance: …', 'Lunch and recess: …', 'End of day: …'], ['Baño: …', 'Asistencia: …', 'Almuerzo y recreo: …', 'Fin del día: …'])) },
        { title: L(T('In an emergency', 'En una emergencia')), points: L(T(['Exit route: …', 'Office phone: …', 'Nurse: …', 'Emergency folder: …'], ['Ruta de salida: …', 'Teléfono de la oficina: …', 'Enfermería: …', 'Carpeta de emergencias: …'])) },
        { title: L(T('Notes for me', 'Notas para mí')), points: L(T(['How it went: …', 'Who was a big help: …', 'Anything I should know: …'], ['Cómo fue: …', 'Quién ayudó mucho: …', 'Algo que deba saber: …'])) },
      ];
    },
  },
  // ── for students ──
  {
    id: 'project', group: 'students', name: 'School project', emoji: '📚', desc: 'Your question, what you found, pictures and sources',
    pics: ['library/books.webp', 'pencil.webp'], tone: 'friendly',
    build: (a, L) => [
      { title: '{T}', points: [L(T('By: …', 'Por: …'))], layout: 'title', pic: true },
      { title: L(T('Our question', 'Nuestra pregunta')), layout: 'big', points: [L(T('What do we want to find out about {T}?', '¿Qué queremos averiguar sobre {T}?'))] },
      { title: L(T('What we found', 'Lo que encontramos')), points: pts(a, L(T(['Fact 1: …', 'Fact 2: …', 'Fact 3: …', 'Fact 4: …', 'Fact 5: …'], ['Dato 1: …', 'Dato 2: …', 'Dato 3: …', 'Dato 4: …', 'Dato 5: …']))) },
      ...Array.from({ length: extra(a, 2) }, (_, i) => ({ title: L(T('Part {n}', 'Parte {n}')).replace('{n}', i + 1), layout: 'image-right', points: pts(a, L(T(['…', 'An example: …', 'Why it is interesting: …', '…', '…'], ['…', 'Un ejemplo: …', 'Por qué es interesante: …', '…', '…']))) })),
      { title: L(T('Pictures', 'Imágenes')), layout: 'gallery', points: [] },
      { title: L(T('What we learned', 'Lo que aprendimos')), points: pts(a, L(T(['…', '…', 'If we did it again, we would…', '…', '…'], ['…', '…', 'Si lo hiciéramos otra vez…', '…', '…']))) },
      { title: L(T('Sources', 'Fuentes')), points: [L(T('Add the books and websites you used.', 'Añade los libros y sitios web que usaste.'))] },
    ],
  },
  {
    id: 'book', group: 'students', name: 'Book report', emoji: '📖', desc: 'The book, its characters, what happens, your favourite part',
    ask: [{ id: 'author', label: 'The author', rows: 1 }],
    pics: ['library/books.webp', 'wren-card.webp'], tone: 'friendly', topicLabel: 'The book',
    build: (a, L) => [
      { title: '{T}', points: [a.author ? L(T('by {A}', 'de {A}')).replace('{A}', a.author) : L(T('by …', 'de …')), L(T('A book report by …', 'Un reporte de lectura de …'))], layout: 'title', pic: true },
      { title: L(T('About the book', 'Sobre el libro')), points: L(T(['Genre: …', 'Setting: …', 'Main characters: …'], ['Género: …', 'Lugar y época: …', 'Personajes principales: …'])) },
      { title: L(T('Main characters', 'Personajes principales')), layout: 'two', points: L(T(['Character 1: …', 'What they are like: …', 'Character 2: …', 'What they are like: …'], ['Personaje 1: …', 'Cómo es: …', 'Personaje 2: …', 'Cómo es: …'])) },
      { title: L(T('What happens', 'Qué pasa')), layout: 'timeline', points: L(T(['Beginning: …', 'Middle: …', 'End: …'], ['Inicio: …', 'Desarrollo: …', 'Final: …'])) },
      { title: L(T('My favourite part', 'Mi parte favorita')), layout: 'quote', points: [L(T('"A line I loved…"', '"Una frase que me encantó…"')), L(T('page …', 'página …'))] },
      { title: L(T('My rating', 'Mi calificación')), layout: 'big', points: ['★★★★☆', L(T('Because…', 'Porque…'))] },
      { title: L(T('Would I recommend it?', '¿Lo recomendaría?')), points: L(T(['Yes / No, because…', 'It is great for readers who…'], ['Sí / No, porque…', 'Es ideal para lectores que…'])) },
    ],
  },
  {
    id: 'science', group: 'students', name: 'Science fair', emoji: '🔬', desc: 'Question, hypothesis, materials, steps, data and conclusion',
    pics: ['library/microscope.webp', 'apple.webp'], tone: 'neutral', topicLabel: 'Your question',
    build: (a, L) => [
      { title: '{T}', points: [L(T('A science fair project by …', 'Un proyecto de feria de ciencias de …'))], layout: 'title', pic: true },
      { title: L(T('Question', 'Pregunta')), layout: 'big', points: ['{T}'] },
      { title: L(T('Hypothesis', 'Hipótesis')), layout: 'quote', points: [L(T('If …, then …, because …', 'Si …, entonces …, porque …'))] },
      { title: L(T('Materials', 'Materiales')), layout: 'two', points: ['…', '…', '…', '…'] },
      { title: L(T('Procedure', 'Procedimiento')), layout: 'steps', points: L(T(['Step 1: …', 'Step 2: …', 'Step 3: …', 'Step 4: …'], ['Paso 1: …', 'Paso 2: …', 'Paso 3: …', 'Paso 4: …'])) },
      { title: L(T('Data', 'Datos')), points: [], extra: L2 => [{ type: 'chart', kind: 'bar', head: ['', L2(T('Result', 'Resultado'))], rows: [[L2(T('Test 1', 'Prueba 1')), '3'], [L2(T('Test 2', 'Prueba 2')), '5'], [L2(T('Test 3', 'Prueba 3')), '4']], size: 'l' }] },
      { title: L(T('Results', 'Resultados')), points: pts(a, L(T(['What happened: …', 'What surprised me: …', 'Patterns: …', '…', '…'], ['Lo que pasó: …', 'Lo que me sorprendió: …', 'Patrones: …', '…', '…']))) },
      { title: L(T('Conclusion', 'Conclusión')), points: L(T(['My hypothesis was right / wrong because…', 'Next time I would…'], ['Mi hipótesis fue correcta / incorrecta porque…', 'La próxima vez yo…'])) },
    ],
  },
  // ── for everyone ──
  {
    id: 'meeting', group: 'everyone', name: 'Meeting', emoji: '🤝', desc: 'Agenda, one slide a topic, decisions and action items',
    ask: [{ id: 'items', label: 'Agenda items (one a line)', rows: 4 }],
    pics: ['calendar.webp'], tone: 'neutral', topicLabel: 'The meeting',
    build: (a, L) => {
      const items = lines(a.items);
      const list = items.length ? items : [L(T('Updates', 'Novedades')), L(T('Discussion', 'Conversación')), L(T('Next steps', 'Próximos pasos'))];
      return [
        { title: '{T}', points: [L(T('Date: …', 'Fecha: …'))], layout: 'title', pic: true },
        { title: L(T('Agenda', 'Agenda')), layout: 'agenda', points: list },
        ...list.map(it => ({ title: it, points: pts(a, L(T(['Where we are: …', 'Decision needed: …', 'Next step: …', 'Who: …', 'By when: …'], ['Dónde estamos: …', 'Decisión pendiente: …', 'Siguiente paso: …', 'Quién: …', 'Para cuándo: …']))) })),
        { title: L(T('Action items', 'Tareas')), points: [], extra: L2 => [table([[L2(T('Who', 'Quién')), L2(T('What', 'Qué')), L2(T('When', 'Cuándo'))], ['…', '…', '…'], ['…', '…', '…']])] },
        { title: L(T('Next meeting', 'Próxima reunión')), layout: 'title', points: [L(T('Date and time: …', 'Fecha y hora: …'))] },
      ];
    },
  },
  {
    id: 'pitch', group: 'everyone', name: 'Pitch', emoji: '🚀', desc: 'The problem, your idea, how it works and what you are asking for',
    pics: ['plane-side.webp'], tone: 'fun', topicLabel: 'Your idea',
    build: (a, L) => [
      { title: '{T}', points: [L(T('One line that sums it up: …', 'Una frase que lo resume: …'))], layout: 'title', pic: true },
      { title: L(T('The problem', 'El problema')), layout: 'big', points: [L(T('…% of people …', 'El …% de las personas …'))] },
      { title: L(T('Our idea', 'Nuestra idea')), layout: 'image-right', points: pts(a, L(T(['{T} is…', 'It helps by…', 'Unlike others, it…', '…', '…'], ['{T} es…', 'Ayuda porque…', 'A diferencia de otros, …', '…', '…']))) },
      { title: L(T('How it works', 'Cómo funciona')), layout: 'steps', points: L(T(['First…', 'Then…', 'Finally…'], ['Primero…', 'Luego…', 'Por último…'])) },
      { title: L(T('Who it helps', 'A quién ayuda')), layout: 'three', points: L(T(['Group 1: …', 'Group 2: …', 'Group 3: …'], ['Grupo 1: …', 'Grupo 2: …', 'Grupo 3: …'])) },
      ...(a.length !== 'short' ? [{ title: L(T('Why now', 'Por qué ahora')), points: pts(a, ['…', '…', '…', '…', '…']) }] : []),
      { title: L(T('What we are asking for', 'Lo que pedimos')), layout: 'big', points: ['…', L(T('to …', 'para …'))] },
      { title: L(T('Thank you', 'Gracias')), layout: 'title', points: [L(T('Questions?', '¿Preguntas?'))] },
    ],
  },
  {
    id: 'event', group: 'everyone', name: 'Event', emoji: '🎉', desc: 'When and where, what to expect, what to bring, the schedule',
    ask: [{ id: 'when', label: 'When and where (optional)', rows: 1 }],
    pics: ['calendar.webp', 'star.webp'], tone: 'fun', topicLabel: 'The event',
    build: (a, L) => [
      { title: '{T}', points: [a.when || L(T('Date · time · place', 'Fecha · hora · lugar'))], layout: 'title', pic: true },
      { title: L(T('When and where', 'Cuándo y dónde')), layout: 'two', points: [L(T('When: ', 'Cuándo: ')) + (a.when || '…'), L(T('Where: …', 'Dónde: …')), L(T('Getting there: …', 'Cómo llegar: …')), L(T('Parking: …', 'Estacionamiento: …'))] },
      { title: L(T('What to expect', 'Qué esperar')), layout: 'agenda', points: pts(a, ['…', '…', '…', '…', '…']) },
      { title: L(T('Schedule', 'Programa')), layout: 'timeline', points: ['9:00 …', '10:30 …', '12:00 …'] },
      { title: L(T('What to bring', 'Qué traer')), points: pts(a, ['…', '…', '…', '…', '…']) },
      { title: L(T('Questions?', '¿Preguntas?')), layout: 'title', points: [L(T('Contact: …', 'Contacto: …'))] },
    ],
  },
  {
    id: 'photos', group: 'everyone', name: 'Photo story', emoji: '📸', desc: 'Your photos, one a slide, each with a caption',
    pics: [], tone: 'friendly', needsPhotos: true,
    build: (a, L) => {
      const n = Math.max(1, a.photoCount || 0) || { short: 4, medium: 6, long: 10 }[a.length] || 6;
      return [
        { title: '{T}', points: [L(T('A story in pictures', 'Una historia en imágenes'))], layout: 'title', photo: 0 },
        ...Array.from({ length: n }, (_, i) => ({ title: L(T('Photo {n}', 'Foto {n}')).replace('{n}', i + 1), layout: i % 2 ? 'image-right' : 'image-left', points: [L(T("What's happening here: …", 'Qué pasa aquí: …'))], photo: i + (a.photoCount > n ? 1 : 0) })),
        { title: L(T('The end', 'Fin')), layout: 'title', points: [L(T('Thanks for watching!', '¡Gracias por mirar!'))] },
      ];
    },
  },
  {
    id: 'talk', group: 'everyone', name: 'Talk', emoji: '🎤', desc: 'A short talk: why it matters, three big ideas, what to remember',
    pics: ['teacher-hd.webp', 'library/speech-bubbles.webp'], tone: 'neutral',
    build: (a, L) => [
      { title: '{T}', points: [L(T('Your name · date', 'Tu nombre · fecha'))], layout: 'title', pic: true },
      { title: L(T('Why this matters', 'Por qué importa')), layout: 'quote', points: [L(T('A question, a story or a surprising fact: …', 'Una pregunta, una historia o un dato sorprendente: …'))] },
      { title: L(T('Three big ideas', 'Tres grandes ideas')), layout: 'three', points: ['1. …', '2. …', '3. …'] },
      ...Array.from({ length: 3 + extra(a, 1) - 1 }, (_, i) => ({ title: L(T('Idea {n}', 'Idea {n}')).replace('{n}', i + 1), points: pts(a, L(T(['The point: …', 'An example: …', 'What it means for you: …', '…', '…'], ['La idea: …', 'Un ejemplo: …', 'Lo que significa para ti: …', '…', '…']))) })),
      { title: L(T('What to remember', 'Lo que hay que recordar')), layout: 'agenda', points: ['…', '…', '…'] },
      { title: L(T('Thank you', 'Gracias')), layout: 'title', points: [L(T('Questions?', '¿Preguntas?'))] },
    ],
  },
];
// Which theme each tone (and grade) suggests
export const TONE_THEMES = { friendly: 'paper', neutral: 'calm', fun: 'sunny', serious: 'newspaper', dark: 'night' };
export const DEFAULTS = { grade: '3-5', length: 'medium', text: 'some', tone: '', pictures: 'library' };
