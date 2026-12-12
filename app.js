/* Enfermería + English v4.0 Fase 1 — motor de la app.
   Fase 1: migración de la v1 corregida, borrado definitivo, importación
   validada con esquema v4 y exámenes con conteo real.
   Los datos viven en data-enfermeria-1.js, data-enfermeria-2.js y
   data-ingles.js. Si un archivo falta o viene vacío, la sección
   muestra "Contenido en preparación" y la app sigue funcionando. */
(function () {
'use strict';

var KEY_V3 = 'enfermeria-english-progress-v3';
var KEY_V1 = 'enfermeria-english-progress-v1';
/* La clave de progreso NO cambia en la v4.0: se conserva la clave de la v3
   para no arriesgar los datos guardados. La versión del formato viaja
   dentro del JSON (campo schema). */
var KEY_BORRADO = 'enfermeria-english-progress-v3-borrado';
var ESQUEMA = 4;

var NURSING = [];
try { NURSING = (window.NURSING_1 || []).concat(window.NURSING_2 || []); } catch (e) { NURSING = []; }
var ENGLISH = null;
try { ENGLISH = window.ENGLISH || null; } catch (e) { ENGLISH = null; }
var LEVELS = (ENGLISH && Array.isArray(ENGLISH.levels)) ? ENGLISH.levels : [];
var MEDICAL = (ENGLISH && Array.isArray(ENGLISH.medical)) ? ENGLISH.medical : [];

/* ---------- utilidades ---------- */
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function escAttr(s) { return esc(s); }
function $(id) { return document.getElementById(id); }
function hoyISO(d) {
  var f = d || new Date();
  var m = String(f.getMonth() + 1); if (m.length < 2) { m = '0' + m; }
  var dia = String(f.getDate()); if (dia.length < 2) { dia = '0' + dia; }
  return f.getFullYear() + '-' + m + '-' + dia;
}
function mezclar(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function normalizarTexto(s) {
  return String(s || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[.,;:!?¿¡]+$/g, '').replace(/\s+/g, ' ').trim();
}

/* ---------- progreso (clave v3, formato esquema 4) ---------- */
function progresoVacio() {
  return { schema: ESQUEMA, lessons: {}, quizzes: {}, cards: {}, exams: [], days: {}, timeMin: 0, goal: { type: 'lessons', value: 2 }, wrong: [], legacy: {}, migracion: null };
}
function cargarProgreso() {
  try {
    var raw = localStorage.getItem(KEY_V3);
    if (!raw) { return progresoVacio(); }
    var p = JSON.parse(raw);
    if (!p || typeof p !== 'object') { return progresoVacio(); }
    p.lessons = p.lessons || {}; p.quizzes = p.quizzes || {}; p.cards = p.cards || {};
    p.exams = Array.isArray(p.exams) ? p.exams : []; p.days = p.days || {};
    p.timeMin = typeof p.timeMin === 'number' ? p.timeMin : 0;
    p.goal = p.goal || { type: 'lessons', value: 2 };
    p.wrong = Array.isArray(p.wrong) ? p.wrong : []; p.legacy = p.legacy || {};
    p.schema = (typeof p.schema === 'number' && p.schema >= 3) ? p.schema : 3;
    p.migracion = (p.migracion && typeof p.migracion === 'object') ? p.migracion : null;
    return p;
  } catch (e) { return progresoVacio(); }
}
var progreso = cargarProgreso();
function guardarProgreso() {
  try { progreso.schema = ESQUEMA; localStorage.setItem(KEY_V3, JSON.stringify(progreso)); } catch (e) {}
}

function todosLosIdsLeccion() {
  var ids = {};
  NURSING.forEach(function (asig) {
    (asig.topics || []).forEach(function (t) { if (t && t.id) { ids[t.id] = true; } });
  });
  LEVELS.forEach(function (niv) {
    (niv.lessons || []).forEach(function (l) { if (l && l.id) { ids[l.id] = true; } });
  });
  MEDICAL.forEach(function (m) { if (m && m.id) { ids[m.id] = true; } });
  return ids;
}

/* Migración v1 -> v4 (Fase 1). La clave v1 NUNCA se borra.
   Formatos REALES de la v1 (verificados contra el código de la v1):
   - lessons: { "pae": true, "a1-1": true, "med-1": true } (identificadores pelados)
   - quizzes: { "quiz-pae": 4 } (número = aciertos, de 5 preguntas)
   - cards: { "nur-higiene": { known, review, seen: { "0": true } },
              "en-A1": {...}, "en-MED": {...} }
   Cambios de identificador v1 -> v4: a1-1 -> a1-l1, a1-2 -> a1-l2,
   a2-1 -> a2-l1, a2-2 -> a2-l2, b1-1 -> b1-l1, b1-2 -> b1-l2,
   b2-1 -> b2-l1, b2-2 -> b2-l2, c1-1 -> c1-l1, c1-2 -> c1-l2,
   med-1 -> med-l1 y med-l2 (esa lección se dividió en dos),
   med-2 -> med-l4. Las lecciones de enfermería conservan su identificador.
   Las tarjetas de inglés de la v1 NO se migran a los mazos: los mazos de
   la v4 tienen tarjetas nuevas y no coinciden con las de la v1; se
   reportan en el resumen visible de la pantalla de Progreso, no se esconden.
   La migración solo se ejecuta una vez con la lógica corregida: si la v3
   ya migró (con la lógica anterior, incompleta), la v4 vuelve a migrar
   para completar lo que faltó, sin sobrescribir el progreso actual. */
var MAPA_IDS_V1 = {
  'a1-1': ['a1-l1'], 'a1-2': ['a1-l2'], 'a2-1': ['a2-l1'], 'a2-2': ['a2-l2'],
  'b1-1': ['b1-l1'], 'b1-2': ['b1-l2'], 'b2-1': ['b2-l1'], 'b2-2': ['b2-l2'],
  'c1-1': ['c1-l1'], 'c1-2': ['c1-l2'],
  'med-1': ['med-l1', 'med-l2'], 'med-2': ['med-l4']
};
function mapearIdV1(id) {
  if (!id) { return []; }
  if (MAPA_IDS_V1[id]) { return MAPA_IDS_V1[id].slice(); }
  if (todosLosIdsLeccion()[id]) { return [id]; }
  return [];
}
function resumenMigracionVacio() {
  return { fecha: hoyISO(), lecciones: 0, puntajes: 0, tarjetas: 0, noMigrados: [] };
}
function migrarV1(forzar) {
  var raw = null;
  try { raw = localStorage.getItem(KEY_V1); } catch (e) { raw = null; }
  if (!raw) { return null; }
  var v1 = null;
  try { v1 = JSON.parse(raw); } catch (e) { return null; }
  if (!v1 || typeof v1 !== 'object') { return null; }
  if (!forzar) {
    if (progreso.migracion) { return null; }
    try { if (localStorage.getItem(KEY_BORRADO)) { return null; } } catch (e) {}
  }
  var resumen = resumenMigracionVacio();
  /* --- lecciones --- */
  Object.keys(v1.lessons || {}).forEach(function (idViejo) {
    if (!v1.lessons[idViejo]) { return; }
    var nuevos = mapearIdV1(idViejo);
    if (!nuevos.length) { resumen.noMigrados.push('Lección "' + idViejo + '" (ya no existe en la app)'); return; }
    nuevos.forEach(function (idNuevo) {
      if (!progreso.lessons[idNuevo]) { progreso.lessons[idNuevo] = true; resumen.lecciones++; }
    });
  });
  /* --- puntajes: "quiz-<id>": N aciertos de 5 preguntas --- */
  Object.keys(v1.quizzes || {}).forEach(function (clave) {
    var idViejo = (clave.indexOf('quiz-') === 0) ? clave.slice(5) : clave;
    var aciertos = v1.quizzes[clave];
    if (typeof aciertos !== 'number' || aciertos < 0) { resumen.noMigrados.push('Puntaje "' + clave + '" (valor no válido)'); return; }
    var nuevos = mapearIdV1(idViejo);
    if (!nuevos.length) { resumen.noMigrados.push('Puntaje de "' + idViejo + '" (lección ya no existe)'); return; }
    /* med-1 se dividió en dos lecciones: el puntaje se asigna solo a la
       primera mitad (med-l1) para no duplicar intentos en las estadísticas. */
    var destino = nuevos[0];
    var aciertosLimpios = Math.max(0, Math.min(5, aciertos));
    var mejor = Math.round((aciertosLimpios / 5) * 100);
    var existente = progreso.quizzes[destino];
    if (!existente || typeof existente !== 'object') {
      progreso.quizzes[destino] = { attempts: 1, correct: aciertosLimpios, best: mejor };
      resumen.puntajes++;
    } else if ((existente.best || 0) < mejor) {
      progreso.quizzes[destino] = { attempts: Math.max(existente.attempts || 0, 1), correct: Math.max(existente.correct || 0, aciertosLimpios), best: mejor };
      resumen.puntajes++;
    }
  });
  /* --- tarjetas --- */
  Object.keys(v1.cards || {}).forEach(function (clave) {
    var reg = v1.cards[clave] || {};
    var vistos = Object.keys(reg.seen || {});
    if (clave.indexOf('nur-') === 0) {
      var idTema = clave.slice(4);
      var mazo = null;
      NURSING.forEach(function (a) { (a.topics || []).forEach(function (t) { if (t.id === idTema) { mazo = t; } }); });
      if (!mazo || !Array.isArray(mazo.cards)) { resumen.noMigrados.push('Tarjetas de "' + clave + '" (tema ya no existe)'); return; }
      var conocidos = reg.known || 0;
      vistos.forEach(function (idxStr) {
        var idx = parseInt(idxStr, 10);
        if (isNaN(idx) || idx < 0 || idx >= mazo.cards.length) { return; }
        var claveV4 = 'nursing:' + idTema + ':' + idx;
        if (claveV4 in progreso.cards) { return; }
        /* La v1 guardaba CUÁNTAS se sabían, pero no CUÁLES: solo si todas
           las vistas se sabían, la tarjeta queda marcada como sabida. */
        progreso.cards[claveV4] = (vistos.length > 0 && conocidos >= vistos.length);
        resumen.tarjetas++;
      });
    } else if (clave.indexOf('en-') === 0) {
      resumen.noMigrados.push('Tarjetas de inglés "' + clave + '" (' + vistos.length + ' vistas): los mazos de la v4 tienen tarjetas nuevas y no coinciden con las de la v1; empieza esos mazos de nuevo');
    } else {
      resumen.noMigrados.push('Tarjetas "' + clave + '" (mazo desconocido)');
    }
  });
  progreso.legacy.migradoV1 = true;
  progreso.migracion = resumen;
  guardarProgreso();
  return resumen;
}
function reimportarV1() {
  var r = migrarV1(true);
  if (r) {
    alert('Progreso de la versión 1 importado: ' + r.lecciones + ' lecciones, ' + r.puntajes + ' puntajes y ' + r.tarjetas + ' tarjetas. Revisa el resumen de abajo para ver lo que no se pudo migrar.');
  } else {
    alert('No se encontró progreso de la versión 1 para importar.');
  }
  renderProgress();
}
window.reimportarV1 = reimportarV1;

function marcarDia() {
  progreso.days[hoyISO()] = true;
  guardarProgreso();
}
function contarRacha() {
  var racha = 0;
  var f = new Date();
  if (!progreso.days[hoyISO(f)]) { f.setDate(f.getDate() - 1); }
  while (progreso.days[hoyISO(f)]) {
    racha++;
    f.setDate(f.getDate() - 1);
    if (racha > 3660) { break; }
  }
  return racha;
}

/* Tiempo de estudio por sesión */
var inicioSesion = Date.now();
function sumarTiempoSesion() {
  var min = (Date.now() - inicioSesion) / 60000;
  if (min >= 0.25) {
    progreso.timeMin = Math.round((progreso.timeMin + min) * 10) / 10;
    guardarProgreso();
  }
  inicioSesion = Date.now();
}
document.addEventListener('visibilitychange', function () {
  if (document.hidden) { sumarTiempoSesion(); }
});
window.addEventListener('pagehide', function () { sumarTiempoSesion(); });

/* ---------- búsquedas en los datos ---------- */
function buscarTema(id) {
  for (var i = 0; i < NURSING.length; i++) {
    var temas = NURSING[i].topics || [];
    for (var j = 0; j < temas.length; j++) {
      if (temas[j] && temas[j].id === id) { return { asig: NURSING[i], tema: temas[j] }; }
    }
  }
  return null;
}
function buscarLeccionIngles(id) {
  for (var i = 0; i < LEVELS.length; i++) {
    var ls = LEVELS[i].lessons || [];
    for (var j = 0; j < ls.length; j++) {
      if (ls[j] && ls[j].id === id) { return { nivel: LEVELS[i], leccion: ls[j] }; }
    }
  }
  return null;
}
function etiquetaTema(id) {
  var t = buscarTema(id);
  if (t) { return t.asig.title + ' · ' + t.tema.title; }
  var l = buscarLeccionIngles(id);
  if (l) { return l.nivel.title + ' · ' + l.leccion.title; }
  for (var i = 0; i < MEDICAL.length; i++) {
    if (MEDICAL[i] && MEDICAL[i].id === id) { return 'Inglés médico · ' + (MEDICAL[i].title || id); }
  }
  return id;
}
function totalLecciones() {
  var n = 0;
  NURSING.forEach(function (a) { n += (a.topics || []).length; });
  LEVELS.forEach(function (v) { n += (v.lessons || []).length; });
  n += MEDICAL.length;
  return n;
}
function leccionesCompletadas() {
  var n = 0;
  Object.keys(progreso.lessons).forEach(function (id) { if (progreso.lessons[id]) { n++; } });
  return n;
}
function contenidoVacio(titulo) {
  return '<div class="tarjeta"><h3>Contenido en preparación</h3><p>' + esc(titulo) +
    ' aún no tiene contenido cargado. Vuelve pronto: la app seguirá funcionando con el resto de las secciones.</p></div>';
}
function botonVolver(destino, texto, param) {
  var llamada = param ? "go('" + destino + "','" + escAttr(param) + "')" : "go('" + destino + "')";
  return '<button type="button" class="volver" onclick="' + llamada + '">← ' + esc(texto || 'Volver') + '</button>';
}

/* ---------- navegación ---------- */
var PANTALLAS = ['home', 'nursing', 'subject', 'lesson', 'quiz', 'exams', 'exam', 'decks', 'cards', 'english', 'level', 'medical', 'yoe', 'calendar', 'stats', 'progress'];
var pantallaActual = 'home';
var parametroActual = null;

function mostrarPantalla(nombre) {
  PANTALLAS.forEach(function (p) {
    var el = $('screen-' + p);
    if (el) { el.classList.toggle('activa', p === nombre); }
  });
  document.querySelectorAll('nav.inferior button').forEach(function (b) {
    b.classList.toggle('activo', b.getAttribute('data-nav') === nombre);
  });
  pantallaActual = nombre;
  window.scrollTo(0, 0);
}
function go(pantalla, param, sinHistorial) {
  if (PANTALLAS.indexOf(pantalla) < 0) { pantalla = 'home'; }
  parametroActual = (param === undefined || param === null) ? null : String(param);
  if (pantalla === 'home') { renderHome(); }
  else if (pantalla === 'nursing') { renderNursing(); }
  else if (pantalla === 'subject') { renderSubject(parametroActual); }
  else if (pantalla === 'lesson') { renderLesson(parametroActual); }
  else if (pantalla === 'quiz') { renderQuizPantalla(); }
  else if (pantalla === 'exams') { renderExams(); }
  else if (pantalla === 'exam') { renderExamPantalla(); }
  else if (pantalla === 'decks') { renderDecks(); }
  else if (pantalla === 'cards') { renderCardsPantalla(parametroActual); }
  else if (pantalla === 'english') { renderEnglish(); }
  else if (pantalla === 'level') { renderLevel(parametroActual); }
  else if (pantalla === 'medical') { renderMedical(); }
  else if (pantalla === 'yoe') { renderYoe(); }
  else if (pantalla === 'calendar') { renderCalendar(); }
  else if (pantalla === 'stats') { renderStats(); }
  else if (pantalla === 'progress') { renderProgress(); }
  mostrarPantalla(pantalla);
  /* Cada pantalla deja una entrada en el historial, así el botón
     "atrás" de Android vuelve a la pantalla anterior en vez de cerrar
     la aplicación (M7). Las navegaciones que vienen del propio botón
     "atrás" (sinHistorial) no agregan otra entrada. */
  if (!sinHistorial) { empujarHistorial(pantalla); }
}
window.go = go;

/* ---------- botón "atrás" de Android (M7) ---------- */
function empujarHistorial(pantalla) {
  try {
    if (window.history && window.history.pushState) {
      window.history.pushState({ pantalla: pantalla, param: parametroActual }, '');
    }
  } catch (e) {}
}
window.addEventListener('popstate', function (event) {
  var estado = (event && event.state) || null;
  var destino = (estado && estado.pantalla) ? estado.pantalla : 'home';
  var param = (estado && estado.param) ? estado.param : null;
  go(destino, param, true);
});

/* ---------- pantalla principal ---------- */
function renderHome() {
  var total = totalLecciones();
  var hechas = Math.min(leccionesCompletadas(), total);
  var pct = total ? Math.round((hechas / total) * 100) : 0;
  var racha = contarRacha();
  var el = $('screen-home');
  el.innerHTML =
    '<h2>Hola, Pauli 💗</h2>' +
    '<p>¿Qué quieres estudiar hoy?</p>' +
    '<div class="tarjeta rosa"><h3>Tu progreso general</h3>' +
    '<div class="progreso-num">' + hechas + ' / ' + total + ' lecciones</div>' +
    '<div class="barra"><div style="width:' + pct + '%"></div></div>' +
    '<p class="pequeno">' + pct + '% completado · Racha: ' + racha + (racha === 1 ? ' día' : ' días') + ' 🔥</p></div>' +
    '<div class="grid">' +
    '<div class="tarjeta" onclick="go(\'nursing\')"><span class="emoji">🩺</span><strong>Enfermería</strong><br><span class="pequeno">Asignaturas y temas</span></div>' +
    '<div class="tarjeta" onclick="go(\'english\')"><span class="emoji">📘</span><strong>Inglés</strong><br><span class="pequeno">Niveles y lecciones</span></div>' +
    '<div class="tarjeta" onclick="go(\'medical\')"><span class="emoji">🏥</span><strong>Inglés médico</strong><br><span class="pequeno">Vocabulario clínico</span></div>' +
    '<div class="tarjeta" onclick="go(\'yoe\')"><span class="emoji">🤖</span><strong>Yoe</strong><br><span class="pequeno">Tus temas débiles</span></div>' +
    '<div class="tarjeta" onclick="go(\'exams\')"><span class="emoji">📝</span><strong>Exámenes</strong><br><span class="pequeno">Simulacros de 10</span></div>' +
    '<div class="tarjeta" onclick="go(\'decks\')"><span class="emoji">🃏</span><strong>Tarjetas</strong><br><span class="pequeno">Repaso rápido</span></div>' +
    '<div class="tarjeta" onclick="go(\'calendar\')"><span class="emoji">📅</span><strong>Calendario de estudio</strong><br><span class="pequeno">Tus días de estudio</span></div>' +
    '<div class="tarjeta" onclick="go(\'stats\')"><span class="emoji">📊</span><strong>Estadísticas</strong><br><span class="pequeno">Puntajes y rachas</span></div>' +
    '</div>' +
    (total === 0 ? contenidoVacio('El contenido') : '');
}

/* ---------- enfermería ---------- */
function renderNursing() {
  var el = $('screen-nursing');
  var html = '<h2>🩺 Enfermería</h2>';
  if (!NURSING.length) { el.innerHTML = html + contenidoVacio('Enfermería'); return; }
  NURSING.forEach(function (asig) {
    var temas = asig.topics || [];
    var hechas = temas.filter(function (t) { return t && progreso.lessons[t.id]; }).length;
    html += '<div class="tarjeta" onclick="go(\'subject\',\'' + escAttr(asig.id) + '\')">' +
      '<h3>' + esc(asig.title) + '</h3><p>' + esc(asig.desc || '') + '</p>' +
      '<span class="etiqueta">' + temas.length + ' temas</span>' +
      '<span class="etiqueta">' + hechas + ' estudiados</span></div>';
  });
  el.innerHTML = html;
}
function renderSubject(id) {
  var el = $('screen-subject');
  var asig = null;
  NURSING.forEach(function (a) { if (a.id === id) { asig = a; } });
  if (!asig) { el.innerHTML = botonVolver('nursing', 'Enfermería') + contenidoVacio('Esta asignatura'); return; }
  var html = botonVolver('nursing', 'Enfermería') + '<h2>' + esc(asig.title) + '</h2><p>' + esc(asig.desc || '') + '</p>';
  var temas = asig.topics || [];
  if (!temas.length) { el.innerHTML = html + contenidoVacio(asig.title); return; }
  temas.forEach(function (t) {
    var hecho = progreso.lessons[t.id] ? ' ✅' : '';
    html += '<div class="tarjeta" onclick="go(\'lesson\',\'nursing:' + escAttr(t.id) + '\')">' +
      '<strong>' + esc(t.title) + hecho + '</strong></div>';
  });
  el.innerHTML = html;
}

/* ---------- lecciones ---------- */
function seccion(titulo, texto) {
  if (texto === null || texto === undefined || String(texto).trim() === '') { return ''; }
  return '<h3>' + esc(titulo) + '</h3><p>' + esc(texto) + '</p>';
}
function renderLesson(param) {
  var el = $('screen-lesson');
  if (!param) { el.innerHTML = contenidoVacio('La lección'); return; }
  var partes = param.split(':');
  var tipo = partes[0];
  var id = partes.slice(1).join(':');
  if (tipo === 'nursing') { renderLeccionEnfermeria(el, id); }
  else if (tipo === 'english') { renderLeccionIngles(el, id); }
  else if (tipo === 'medical') { renderLeccionMedica(el, id); }
  else { el.innerHTML = contenidoVacio('La lección'); }
}
function renderLeccionEnfermeria(el, id) {
  var hallado = buscarTema(id);
  if (!hallado) { el.innerHTML = botonVolver('nursing', 'Enfermería') + contenidoVacio('Este tema'); return; }
  var asig = hallado.asig, t = hallado.tema;
  var html = botonVolver('subject', 'Volver a ' + asig.title, asig.id) +
    '<span class="etiqueta">' + esc(asig.title) + '</span>' +
    '<h2>' + esc(t.title) + '</h2>';
  html += seccion('Introducción', t.intro);
  var objetivos = Array.isArray(t.objetivos) ? t.objetivos : [];
  if (objetivos.length) {
    html += '<h3>Objetivos de aprendizaje</h3><ul>';
    objetivos.forEach(function (o) { html += '<li>' + esc(o || '') + '</li>'; });
    html += '</ul>';
  }
  html += seccion('Conocimientos previos', t.previos);
  html += seccion('Definición', t.def);
  html += seccion('Explicación completa', t.expl);
  if (t.fisio !== null && t.fisio !== undefined) { html += seccion('Fisiología / fundamento', t.fisio); }
  html += seccion('Aplicación en Enfermería', t.aplicacion);
  if (t.manif !== null && t.manif !== undefined) { html += seccion('Manifestaciones clínicas', t.manif); }
  html += seccion('Valoración', t.valor);
  var cuidados = Array.isArray(t.cuidados) ? t.cuidados : [];
  if (cuidados.length) {
    html += '<h3>Cuidados</h3><ul>';
    cuidados.forEach(function (c) {
      html += '<li><strong>' + esc(c.c || '') + '</strong>' +
        (c.j ? '<br><span class="pequeno">¿Por qué? ' + esc(c.j) + '</span>' : '') + '</li>';
    });
    html += '</ul>';
  }
  html += seccion('Complicaciones', t.compl);
  var terminos = Array.isArray(t.termino) ? t.termino : [];
  if (terminos.length) {
    html += '<h3>Terminología</h3><ul>';
    terminos.forEach(function (x) {
      html += '<li><strong>' + esc(x.t || '') + ':</strong> ' + esc(x.d || '') + '</li>';
    });
    html += '</ul>';
  }
  if (t.caso && (t.caso.titulo || t.caso.texto)) {
    html += '<h3>Caso clínico ficticio</h3>';
    if (t.caso.titulo) { html += '<p><strong>' + esc(t.caso.titulo) + '</strong></p>'; }
    if (t.caso.texto) { html += '<p>' + esc(t.caso.texto) + '</p>'; }
  }
  html += seccion('Ejemplos clínicos', t.ejemplos);
  html += seccion('Resumen', t.resumen);
  var biblio = Array.isArray(t.biblio) ? t.biblio : [];
  if (biblio.length) {
    html += '<h3>Bibliografía y fuentes</h3><ul>';
    biblio.forEach(function (b) {
      html += '<li>' + esc(b.ref || '');
      if (b.url) { html += '<br><a href="' + escAttr(b.url) + '" target="_blank" rel="noopener">' + esc(b.url) + '</a>'; }
      html += '</li>';
    });
    html += '</ul>';
  }
  var tieneQuiz = Array.isArray(t.quiz) && t.quiz.length > 0;
  var tieneCards = Array.isArray(t.cards) && t.cards.length > 0;
  html += '<div class="tarjeta"><h3>Practica este tema</h3>';
  if (tieneQuiz) { html += '<button type="button" onclick="iniciarQuizTema(\'' + escAttr(t.id) + '\')">Hacer cuestionario</button>'; }
  else { html += '<p class="pequeno">Este tema aún no tiene cuestionario.</p>'; }
  if (tieneCards) { html += '<button type="button" class="secundario" onclick="abrirMazo(\'nursing:' + escAttr(t.id) + '\')">Tarjetas</button>'; }
  html += '<button type="button" class="claro" onclick="marcarEstudiada(\'' + escAttr(t.id) + '\')">Marcar como estudiada</button>';
  if (progreso.lessons[t.id]) { html += '<p>✅ Ya marcaste este tema como estudiado.</p>'; }
  html += '</div>';
  el.innerHTML = html;
}
function renderLeccionIngles(el, id) {
  var hallado = buscarLeccionIngles(id);
  if (!hallado) { el.innerHTML = botonVolver('english', 'Inglés') + contenidoVacio('Esta lección'); return; }
  var niv = hallado.nivel, l = hallado.leccion;
  var html = botonVolver('level', 'Volver a ' + niv.title, niv.id) +
    '<span class="etiqueta">' + esc(niv.title) + '</span><h2>' + esc(l.title) + '</h2>';
  html += seccion('Gramática', l.grammar);
  var vocab = Array.isArray(l.vocab) ? l.vocab : [];
  if (vocab.length) {
    html += '<h3>Vocabulario</h3><table><tr><th>Inglés</th><th>Español</th><th>Ejemplo</th></tr>';
    vocab.forEach(function (v) {
      html += '<tr><td><strong>' + esc(v.en || '') + '</strong></td><td>' + esc(v.es || '') + '</td><td>' + esc(v.ex || '') + '</td></tr>';
    });
    html += '</table>';
  }
  if (l.reading) {
    html += '<h3>Lectura' + (l.reading.title ? ': ' + esc(l.reading.title) : '') + '</h3><p>' + esc(l.reading.text || '') + '</p>';
    html += '<button type="button" onclick="escucharLectura(\'' + escAttr(l.id) + '\')">🔊 Escuchar</button>';
    html += '<p class="pequeno">La voz depende de tu teléfono y puede necesitar internet en algunos modelos.</p>';
  }
  html += seccion('Escritura', l.writing);
  if (l.writing) { html += '<p class="pequeno">La consigna de escritura se evalúa dentro del cuestionario de esta lección, como pregunta de escritura revisada por Yoe.</p>'; }
  var dialogo = Array.isArray(l.dialogue) ? l.dialogue : [];
  if (dialogo.length) {
    html += '<h3>Diálogo</h3>';
    dialogo.forEach(function (d) {
      html += '<p><strong>' + esc(d.who || '') + ':</strong> ' + esc(d.line || '') + '</p>';
    });
  }
  var tieneQuiz = Array.isArray(l.quiz) && l.quiz.length > 0;
  html += '<div class="tarjeta"><h3>Practica esta lección</h3>';
  if (tieneQuiz || l.writing) { html += '<button type="button" onclick="iniciarQuizIngles(\'' + escAttr(l.id) + '\')">Hacer cuestionario</button>'; }
  else { html += '<p class="pequeno">Esta lección aún no tiene cuestionario.</p>'; }
  if (Array.isArray(l.cards) && l.cards.length) { html += '<button type="button" class="secundario" onclick="abrirMazo(\'english:' + escAttr(l.id) + '\')">Tarjetas</button>'; }
  html += '<button type="button" class="claro" onclick="marcarEstudiada(\'' + escAttr(l.id) + '\')">Marcar como estudiada</button>';
  if (progreso.lessons[l.id]) { html += '<p>✅ Ya marcaste esta lección como estudiada.</p>'; }
  html += '</div>';
  el.innerHTML = html;
}
function buscarLeccionMedica(id) {
  for (var i = 0; i < MEDICAL.length; i++) {
    if (MEDICAL[i] && MEDICAL[i].id === id) { return MEDICAL[i]; }
  }
  if (id && id.indexOf('idx') === 0) { return MEDICAL[parseInt(id.slice(3), 10)] || null; }
  return null;
}
function renderLeccionMedica(el, id) {
  var item = buscarLeccionMedica(id);
  if (!item) { el.innerHTML = botonVolver('medical', 'Inglés médico') + contenidoVacio('Este tema médico'); return; }
  var claveMedica = item.id || id;
  var html = botonVolver('medical', 'Inglés médico') + '<span class="etiqueta">Inglés médico</span><h2>' + esc(item.title || 'Inglés médico') + '</h2>';
  html += seccion('Gramática', item.grammar);
  if (Array.isArray(item.vocab) && item.vocab.length) {
    html += '<h3>Vocabulario</h3><table><tr><th>Inglés</th><th>Español</th><th>Ejemplo</th></tr>';
    item.vocab.forEach(function (v) {
      html += '<tr><td><strong>' + esc(v.en || '') + '</strong></td><td>' + esc(v.es || '') + '</td><td>' + esc(v.ex || '') + '</td></tr>';
    });
    html += '</table>';
  }
  if (item.reading) {
    html += '<h3>Lectura' + (item.reading.title ? ': ' + esc(item.reading.title) : '') + '</h3><p>' + esc(item.reading.text || '') + '</p>';
    html += '<button type="button" onclick="escucharLectura(\'' + escAttr(claveMedica) + '\')">🔊 Escuchar</button>';
    html += '<p class="pequeno">La voz depende de tu teléfono y puede necesitar internet en algunos modelos.</p>';
  }
  html += seccion('Escritura', item.writing);
  if (item.writing) { html += '<p class="pequeno">La consigna de escritura se evalúa dentro del cuestionario de esta lección, como pregunta de escritura revisada por Yoe.</p>'; }
  var dialogo = Array.isArray(item.dialogue) ? item.dialogue : [];
  if (dialogo.length) {
    html += '<h3>Diálogo</h3>';
    dialogo.forEach(function (d) {
      html += '<p><strong>' + esc(d.who || '') + ':</strong> ' + esc(d.line || '') + '</p>';
    });
  }
  var tieneQuizMed = Array.isArray(item.quiz) && item.quiz.length > 0;
  html += '<div class="tarjeta"><h3>Practica esta lección</h3>';
  if (tieneQuizMed || item.writing) { html += '<button type="button" onclick="iniciarQuizMedico(\'' + escAttr(claveMedica) + '\')">Hacer cuestionario</button>'; }
  else { html += '<p class="pequeno">Esta lección aún no tiene cuestionario.</p>'; }
  if (Array.isArray(item.cards) && item.cards.length) { html += '<button type="button" class="secundario" onclick="abrirMazo(\'medical:' + escAttr(claveMedica) + '\')">Tarjetas</button>'; }
  html += '<button type="button" class="claro" onclick="marcarEstudiada(\'' + escAttr(claveMedica) + '\')">Marcar como estudiada</button>';
  if (progreso.lessons[claveMedica]) { html += '<p>✅ Ya marcaste esta lección como estudiada.</p>'; }
  html += '</div>';
  el.innerHTML = html;
}
function iniciarQuizMedico(id) {
  var item = buscarLeccionMedica(id);
  if (!item) { return; }
  var preguntas = Array.isArray(item.quiz) ? item.quiz.slice() : [];
  if (item.writing) { preguntas.push(preguntaWriteEscritura(item)); }
  if (!preguntas.length) { return; }
  quizActual = { titulo: item.title || 'Inglés médico', topicId: item.id || id, preguntas: mezclar(preguntas), indice: 0, correctas: 0, respondida: false, modo: 'quiz' };
  go('quiz');
}
window.iniciarQuizMedico = iniciarQuizMedico;
function marcarEstudiada(id) {
  progreso.lessons[id] = true;
  marcarDia();
  guardarProgreso();
  renderLesson(parametroActual);
}
window.marcarEstudiada = marcarEstudiada;

function escucharLectura(id) {
  var hallado = buscarLeccionIngles(id);
  var texto = '';
  if (hallado && hallado.leccion.reading) { texto = hallado.leccion.reading.text || ''; }
  if (!texto) {
    var med = buscarLeccionMedica(id);
    if (med && med.reading) { texto = med.reading.text || ''; }
  }
  if (!texto) { return; }
  if (!('speechSynthesis' in window) || !window.speechSynthesis) {
    alert('Tu teléfono no tiene voz disponible para escuchar esta lectura. Puedes leerla en pantalla.');
    return;
  }
  try {
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(texto);
    u.lang = 'en-US';
    var voces = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
    var vozEn = null;
    voces.forEach(function (v) { if (!vozEn && v.lang && v.lang.toLowerCase().indexOf('en') === 0) { vozEn = v; } });
    if (vozEn) { u.voice = vozEn; }
    window.speechSynthesis.speak(u);
  } catch (e) {
    alert('No se pudo reproducir la voz en este teléfono.');
  }
}
window.escucharLectura = escucharLectura;

/* ---------- inglés: niveles y médico ---------- */
function renderEnglish() {
  var el = $('screen-english');
  var html = '<h2>📘 Inglés</h2>';
  if (!LEVELS.length && !MEDICAL.length) { el.innerHTML = html + contenidoVacio('Inglés'); return; }
  LEVELS.forEach(function (niv) {
    var ls = niv.lessons || [];
    var hechas = ls.filter(function (l) { return l && progreso.lessons[l.id]; }).length;
    html += '<div class="tarjeta" onclick="go(\'level\',\'' + escAttr(niv.id) + '\')"><h3>' + esc(niv.title) + '</h3>' +
      '<p>' + esc(niv.desc || '') + '</p><span class="etiqueta">' + ls.length + ' lecciones</span>' +
      '<span class="etiqueta">' + hechas + ' estudiadas</span></div>';
  });
  if (MEDICAL.length) {
    html += '<div class="tarjeta" onclick="go(\'medical\')"><h3>🏥 Inglés médico</h3><p>Vocabulario clínico en inglés.</p></div>';
  }
  el.innerHTML = html;
}
function renderLevel(id) {
  var el = $('screen-level');
  var niv = null;
  LEVELS.forEach(function (v) { if (v.id === id) { niv = v; } });
  if (!niv) { el.innerHTML = botonVolver('english', 'Inglés') + contenidoVacio('Este nivel'); return; }
  var html = botonVolver('english', 'Inglés') + '<h2>' + esc(niv.title) + '</h2><p>' + esc(niv.desc || '') + '</p>';
  var ls = niv.lessons || [];
  if (!ls.length) { el.innerHTML = html + contenidoVacio(niv.title); return; }
  ls.forEach(function (l) {
    var hecho = progreso.lessons[l.id] ? ' ✅' : '';
    html += '<div class="tarjeta" onclick="go(\'lesson\',\'english:' + escAttr(l.id) + '\')"><strong>' + esc(l.title) + hecho + '</strong></div>';
  });
  var nNivel = preguntasExamenables((niv.lessons || []).map(function (l) { return { id: l.id, title: l.title, quiz: l.quiz || [] }; })).length;
  html += '<div class="tarjeta"><button type="button" onclick="iniciarExamenNivel(\'' + escAttr(niv.id) + '\')">📝 Examen de este nivel (' + Math.min(nNivel, 10) + ' preguntas)</button></div>';
  el.innerHTML = html;
}
function renderMedical() {
  var el = $('screen-medical');
  var html = botonVolver('english', 'Inglés') + '<h2>🏥 Inglés médico</h2>';
  if (!MEDICAL.length) { el.innerHTML = html + contenidoVacio('Inglés médico'); return; }
  MEDICAL.forEach(function (m, i) {
    var titulo = m.title || m.en || 'Tema médico';
    var subt = m.desc || m.es || m.def || '';
    var clave = m.id || ('idx' + i);
    html += '<div class="tarjeta" onclick="go(\'lesson\',\'medical:' + escAttr(clave) + '\')"><strong>' + esc(titulo) + '</strong><br><span class="pequeno">' + esc(subt) + '</span></div>';
  });
  el.innerHTML = html;
}

/* ---------- tarjetas ---------- */
var mazoActual = null;
function coleccionarTarjetas() {
  var mazos = [];
  NURSING.forEach(function (a) {
    (a.topics || []).forEach(function (t) {
      if (t && Array.isArray(t.cards) && t.cards.length) {
        mazos.push({ clave: 'nursing:' + t.id, titulo: a.title + ' · ' + t.title, cards: t.cards, origen: t.id });
      }
    });
  });
  LEVELS.forEach(function (v) {
    (v.lessons || []).forEach(function (l) {
      if (l && Array.isArray(l.cards) && l.cards.length) {
        mazos.push({ clave: 'english:' + l.id, titulo: v.title + ' · ' + l.title, cards: l.cards, origen: l.id });
      }
    });
  });
  MEDICAL.forEach(function (m, i) {
    if (m && Array.isArray(m.cards) && m.cards.length) {
      mazos.push({ clave: 'medical:' + (m.id || ('idx' + i)), titulo: 'Inglés médico · ' + (m.title || ''), cards: m.cards, origen: m.id || ('idx' + i) });
    }
  });
  return mazos;
}
function renderDecks() {
  var el = $('screen-decks');
  var mazos = coleccionarTarjetas();
  var html = '<h2>🃏 Tarjetas</h2><p>Toca una tarjeta para voltearla. Marca las que ya sabes.</p>';
  if (!mazos.length) { el.innerHTML = html + contenidoVacio('Las tarjetas'); return; }
  mazos.forEach(function (m) {
    var sabidas = 0;
    m.cards.forEach(function (c, i) { if (progreso.cards[m.clave + ':' + i]) { sabidas++; } });
    html += '<div class="tarjeta" onclick="abrirMazo(\'' + escAttr(m.clave) + '\')"><strong>' + esc(m.titulo) + '</strong><br>' +
      '<span class="etiqueta">' + m.cards.length + ' tarjetas</span><span class="etiqueta">' + sabidas + ' sabidas</span></div>';
  });
  el.innerHTML = html;
}
function abrirMazo(clave) {
  var mazos = coleccionarTarjetas();
  var m = null;
  mazos.forEach(function (x) { if (x.clave === clave) { m = x; } });
  if (!m) { return; }
  mazoActual = { clave: m.clave, titulo: m.titulo, cards: m.cards, indice: 0, volteada: false };
  go('cards', clave);
}
window.abrirMazo = abrirMazo;
function renderCardsPantalla() {
  var el = $('screen-cards');
  if (!mazoActual || !mazoActual.cards.length) {
    el.innerHTML = botonVolver('decks', 'Tarjetas') + contenidoVacio('Las tarjetas');
    return;
  }
  var c = mazoActual.cards[mazoActual.indice];
  var claveTarjeta = mazoActual.clave + ':' + mazoActual.indice;
  var sabida = !!progreso.cards[claveTarjeta];
  el.innerHTML = botonVolver('decks', 'Tarjetas') + '<h2>' + esc(mazoActual.titulo) + '</h2>' +
    '<p class="centro">Tarjeta ' + (mazoActual.indice + 1) + ' de ' + mazoActual.cards.length + (sabida ? ' · ✅ La sabes' : '') + '</p>' +
    '<div class="mazo-tarjeta' + (mazoActual.volteada ? ' volteada' : '') + '" onclick="voltearTarjeta()">' +
    '<div class="mazo-interior"><div class="cara">' + esc(c.front || '') + '</div>' +
    '<div class="cara atras">' + esc(c.back || '') + '</div></div></div>' +
    '<p class="centro pequeno">Toca la tarjeta para voltearla</p>' +
    '<button type="button" onclick="tarjetaAnterior()">← Anterior</button>' +
    '<button type="button" onclick="tarjetaSiguiente()">Siguiente →</button><br>' +
    '<button type="button" onclick="marcarTarjeta(true)">✅ La sé</button>' +
    '<button type="button" class="claro" onclick="marcarTarjeta(false)">🔁 Repasar</button>';
}
function voltearTarjeta() {
  if (!mazoActual) { return; }
  mazoActual.volteada = !mazoActual.volteada;
  renderCardsPantalla();
}
window.voltearTarjeta = voltearTarjeta;
function tarjetaAnterior() {
  if (!mazoActual) { return; }
  mazoActual.indice = (mazoActual.indice - 1 + mazoActual.cards.length) % mazoActual.cards.length;
  mazoActual.volteada = false;
  renderCardsPantalla();
}
window.tarjetaAnterior = tarjetaAnterior;
function tarjetaSiguiente() {
  if (!mazoActual) { return; }
  mazoActual.indice = (mazoActual.indice + 1) % mazoActual.cards.length;
  mazoActual.volteada = false;
  renderCardsPantalla();
}
window.tarjetaSiguiente = tarjetaSiguiente;
function marcarTarjeta(sabe) {
  if (!mazoActual) { return; }
  progreso.cards[mazoActual.clave + ':' + mazoActual.indice] = !!sabe;
  marcarDia();
  guardarProgreso();
  tarjetaSiguiente();
}
window.marcarTarjeta = marcarTarjeta;

/* ---------- motor de cuestionarios + Yoe ---------- */
var quizActual = null;

function registrarIntento(topicId, correcta, pregunta, correctaTexto) {
  if (!topicId) { return; }
  var q = progreso.quizzes[topicId];
  if (!q || typeof q !== 'object') { q = { attempts: 0, correct: 0, best: 0 }; }
  q.attempts = (q.attempts || 0) + 1;
  if (correcta) { q.correct = (q.correct || 0) + 1; }
  progreso.quizzes[topicId] = q;
  if (!correcta && pregunta) {
    var ya = progreso.wrong.some(function (w) { return w.topic === topicId && w.q === pregunta; });
    if (!ya) {
      progreso.wrong.push({ topic: topicId, q: pregunta, correct: correctaTexto || '' });
      if (progreso.wrong.length > 200) { progreso.wrong = progreso.wrong.slice(-200); }
    }
  }
  guardarProgreso();
}
function preguntaWriteEscritura(leccion) {
  var claves = [];
  (leccion.vocab || []).forEach(function (v) { if (v && v.en) { claves.push(v.en); } });
  return { type: 'write', q: 'Escritura: ' + (leccion.writing || ''), accepted: [], keywords: claves.slice(0, 6), correct: '', why: 'Yoe revisa con reglas locales: una redacción libre no tiene una única respuesta correcta, así que no puede corregirla como una pregunta cerrada.', ex: '', escrituraLibre: true };
}
function iniciarQuizTema(id) {
  var hallado = buscarTema(id);
  if (!hallado || !Array.isArray(hallado.tema.quiz) || !hallado.tema.quiz.length) { return; }
  quizActual = { titulo: hallado.tema.title, topicId: id, preguntas: mezclar(hallado.tema.quiz), indice: 0, correctas: 0, respondida: false, modo: 'quiz' };
  go('quiz');
}
window.iniciarQuizTema = iniciarQuizTema;
function iniciarQuizIngles(id) {
  var hallado = buscarLeccionIngles(id);
  if (!hallado) { return; }
  var preguntas = Array.isArray(hallado.leccion.quiz) ? hallado.leccion.quiz.slice() : [];
  if (hallado.leccion.writing) { preguntas.push(preguntaWriteEscritura(hallado.leccion)); }
  if (!preguntas.length) { return; }
  quizActual = { titulo: hallado.leccion.title, topicId: id, preguntas: mezclar(preguntas), indice: 0, correctas: 0, respondida: false, modo: 'quiz' };
  go('quiz');
}
window.iniciarQuizIngles = iniciarQuizIngles;
function iniciarPracticaDebil() {
  var debiles = temasDebiles();
  var preguntas = [];
  debiles.forEach(function (d) {
    var hallado = buscarTema(d.id);
    var quiz = hallado ? (hallado.tema.quiz || []) : [];
    var extra = buscarLeccionIngles(d.id);
    if (!quiz.length && extra) { quiz = extra.leccion.quiz || []; }
    var n = d.pctError >= 50 ? 3 : 2;
    mezclar(quiz).slice(0, n).forEach(function (p) {
      var copia = Object.assign({}, p);
      copia._topicId = d.id;
      preguntas.push(copia);
    });
  });
  if (!preguntas.length) {
    var todas = [];
    NURSING.forEach(function (a) {
      (a.topics || []).forEach(function (t) {
        (t.quiz || []).forEach(function (p) { var c = Object.assign({}, p); c._topicId = t.id; todas.push(c); });
      });
    });
    preguntas = mezclar(todas).slice(0, 10);
  }
  if (!preguntas.length) { return; }
  quizActual = { titulo: 'Practicar mis temas débiles', topicId: null, preguntas: mezclar(preguntas), indice: 0, correctas: 0, respondida: false, modo: 'quiz' };
  go('quiz');
}
window.iniciarPracticaDebil = iniciarPracticaDebil;

function temaDePregunta(p) {
  if (p && p._topicId) { return p._topicId; }
  return quizActual ? quizActual.topicId : null;
}
function textoPregunta(p) { return p.q || p.caso || p.pregunta || ''; }
function textoCorrecto(p) {
  if (p.type === 'mc' || p.type === 'case') { return (p.opts && p.opts[p.a] !== undefined) ? String(p.opts[p.a]) : ''; }
  if (p.type === 'tf') { return p.a ? 'Verdadero' : 'Falso'; }
  if (p.type === 'match') { return (p.pairs || []).map(function (x) { return x.l + ' → ' + x.r; }).join('; '); }
  if (p.type === 'write') { return p.correct || ((p.accepted && p.accepted[0]) || ''); }
  return '';
}
function renderQuizPantalla() {
  var el = $('screen-quiz');
  if (!quizActual || !quizActual.preguntas.length) {
    el.innerHTML = '<h2>Cuestionario</h2>' + contenidoVacio('Este cuestionario');
    return;
  }
  if (quizActual.indice >= quizActual.preguntas.length) {
    renderResultadoQuiz(el);
    return;
  }
  var p = quizActual.preguntas[quizActual.indice];
  var html = botonVolver('home', 'Inicio') + '<h2>' + esc(quizActual.titulo) + '</h2>' +
    '<p>Pregunta ' + (quizActual.indice + 1) + ' de ' + quizActual.preguntas.length +
    ' · Correctas: ' + quizActual.correctas + '</p>' +
    '<div id="zona-pregunta">' + renderQuestion(p) + '</div>' +
    '<div id="zona-yoe"></div>';
  el.innerHTML = html;
}
function renderResultadoQuiz(el) {
  var total = quizActual.preguntas.length;
  var pct = total ? Math.round((quizActual.correctas / total) * 100) : 0;
  if (quizActual.topicId) {
    var q = progreso.quizzes[quizActual.topicId] || {};
    var mejor = Math.max(q.best || 0, pct);
    progreso.quizzes[quizActual.topicId] = Object.assign({}, q, { best: mejor });
    guardarProgreso();
  }
  marcarDia();
  el.innerHTML = '<h2>Resultado</h2><div class="tarjeta rosa centro">' +
    '<div class="progreso-num">' + quizActual.correctas + ' / ' + total + '</div>' +
    '<p>' + pct + '% correctas</p>' +
    '<p>' + (pct >= 80 ? '¡Excelente trabajo, Pauli! 💗' : pct >= 60 ? 'Bien, sigue practicando 💪' : 'Tranquila, repasa y vuelve a intentarlo 🌸') + '</p></div>' +
    '<button type="button" class="grande" onclick="reintentarQuiz()">🔁 Repetir cuestionario</button>' +
    '<button type="button" class="grande secundario" onclick="go(\'home\')">Volver al inicio</button>';
}
function reintentarQuiz() {
  if (!quizActual) { return; }
  quizActual.preguntas = mezclar(quizActual.preguntas);
  quizActual.indice = 0;
  quizActual.correctas = 0;
  quizActual.respondida = false;
  go('quiz');
}
window.reintentarQuiz = reintentarQuiz;

function renderQuestion(p) {
  if (!p || !p.type) { return '<p>Esta pregunta no tiene formato válido.</p>'; }
  if (p.type === 'mc') {
    var html = '<div class="tarjeta"><h3>' + esc(p.q || '') + '</h3>';
    (p.opts || []).forEach(function (o, i) {
      html += '<button type="button" class="opcion" onclick="responderMC(' + i + ')">' + esc(o) + '</button>';
    });
    return html + '</div>';
  }
  if (p.type === 'tf') {
    return '<div class="tarjeta"><h3>' + esc(p.q || '') + '</h3>' +
      '<button type="button" class="opcion" onclick="responderTF(true)">Verdadero</button>' +
      '<button type="button" class="opcion" onclick="responderTF(false)">Falso</button></div>';
  }
  if (p.type === 'case') {
    var html2 = '<div class="tarjeta"><p><strong>Caso:</strong> ' + esc(p.caso || '') + '</p><h3>' + esc(p.q || '') + '</h3>';
    (p.opts || []).forEach(function (o, i) {
      html2 += '<button type="button" class="opcion" onclick="responderMC(' + i + ')">' + esc(o) + '</button>';
    });
    return html2 + '</div>';
  }
  if (p.type === 'match') {
    var derechos = (p.pairs || []).map(function (x) { return x.r; });
    var mezclados = mezclar(derechos);
    var html3 = '<div class="tarjeta"><h3>' + esc(p.q || 'Relaciona cada elemento con su pareja') + '</h3><p class="pequeno">Elige la pareja correcta para cada elemento.</p>';
    (p.pairs || []).forEach(function (x, i) {
      html3 += '<label><strong>' + esc(x.l) + '</strong></label><select id="match-' + i + '"><option value="">— Elige —</option>';
      mezclados.forEach(function (r) { html3 += '<option value="' + escAttr(r) + '">' + esc(r) + '</option>'; });
      html3 += '</select>';
    });
    html3 += '<button type="button" class="grande" onclick="responderMatch()">Revisar parejas</button></div>';
    return html3;
  }
  if (p.type === 'write') {
    return '<div class="tarjeta"><h3>' + esc(p.q || '') + '</h3>' +
      '<textarea id="respuesta-escrita" placeholder="Escribe tu respuesta aquí..."></textarea>' +
      '<button type="button" class="grande" onclick="revisarEscrita()">Revisar</button></div>';
  }
  return '<p>Tipo de pregunta no reconocido.</p>';
}
window.renderQuestion = renderQuestion;

function yoeCard(resultado, p, extra) {
  var clase = resultado === 'correcta' ? 'correcto' : (resultado === 'ambigua' ? 'ambiguo' : 'incorrecto');
  var titulo = resultado === 'correcta' ? '✅ Correcta' : (resultado === 'ambigua' ? '🤔 No puedo determinarlo con seguridad' : '❌ Incorrecta');
  var html = '<div class="yoe ' + clase + '"><h3>Yoe dice: ' + titulo + '</h3>';
  if (p.why) { html += '<p><strong>Por qué:</strong> ' + esc(p.why) + '</p>'; }
  if (resultado !== 'correcta') {
    var corr = textoCorrecto(p);
    if (corr) { html += '<p><strong>Respuesta correcta:</strong> ' + esc(corr) + '</p>'; }
  }
  if (p.ex) { html += '<p><strong>Ejemplo:</strong> ' + esc(p.ex) + '</p>'; }
  if (resultado === 'ambigua') {
    html += '<p class="pequeno">Yoe trabaja con reglas locales en tu teléfono y no es una inteligencia artificial conectada a internet. Si no puede determinar si una respuesta es correcta, te lo dirá.</p>';
  }
  if (p.extra) {
    html += '<button type="button" onclick="responderExtra()">📚 Practicar más</button>';
  }
  html += '<div id="zona-extra"></div>';
  html += '<button type="button" class="grande" onclick="siguientePregunta()">Siguiente pregunta →</button></div>';
  return html;
}
window.yoeCard = yoeCard;

function mostrarFeedback(resultado, p) {
  quizActual.respondida = true;
  var zona = $('zona-yoe');
  if (zona) { zona.innerHTML = yoeCard(resultado, p); }
  var botones = document.querySelectorAll('#zona-pregunta .opcion, #zona-pregunta button');
  botones.forEach(function (b) { b.disabled = true; });
}
function responderMC(indice) {
  if (!quizActual || quizActual.respondida) { return; }
  var p = quizActual.preguntas[quizActual.indice];
  var correcta = indice === p.a;
  if (correcta) { quizActual.correctas++; }
  registrarIntento(temaDePregunta(p), correcta, textoPregunta(p), textoCorrecto(p));
  if (quizActual.modo === 'exam' && examenActual) { registrarRespuestaExamen(p, correcta); }
  mostrarFeedback(correcta ? 'correcta' : 'incorrecta', p);
  var botones = document.querySelectorAll('#zona-pregunta .opcion');
  botones.forEach(function (b, i) {
    if (i === p.a) { b.classList.add('correcta'); }
    if (i === indice && !correcta) { b.classList.add('incorrecta'); }
  });
}
window.responderMC = responderMC;
function responderTF(valor) {
  if (!quizActual || quizActual.respondida) { return; }
  var p = quizActual.preguntas[quizActual.indice];
  var correcta = valor === !!p.a;
  if (correcta) { quizActual.correctas++; }
  registrarIntento(temaDePregunta(p), correcta, textoPregunta(p), textoCorrecto(p));
  if (quizActual.modo === 'exam' && examenActual) { registrarRespuestaExamen(p, correcta); }
  mostrarFeedback(correcta ? 'correcta' : 'incorrecta', p);
  var botones = document.querySelectorAll('#zona-pregunta .opcion');
  botones.forEach(function (b, i) {
    var esVerdadero = i === 0;
    if (esVerdadero === !!p.a) { b.classList.add('correcta'); }
    if (esVerdadero === valor && !correcta) { b.classList.add('incorrecta'); }
  });
}
window.responderTF = responderTF;
function responderMatch() {
  if (!quizActual || quizActual.respondida) { return; }
  var p = quizActual.preguntas[quizActual.indice];
  var pares = p.pairs || [];
  var todos = true;
  var algunoVacio = false;
  pares.forEach(function (x, i) {
    var sel = $('match-' + i);
    var val = sel ? sel.value : '';
    if (!val) { algunoVacio = true; }
    if (val !== x.r) { todos = false; }
  });
  if (algunoVacio) { alert('Elige una pareja para cada elemento antes de revisar.'); return; }
  if (todos) { quizActual.correctas++; }
  registrarIntento(temaDePregunta(p), todos, textoPregunta(p), textoCorrecto(p));
  mostrarFeedback(todos ? 'correcta' : 'incorrecta', p);
}
window.responderMatch = responderMatch;
function revisarEscrita() {
  if (!quizActual || quizActual.respondida) { return; }
  var p = quizActual.preguntas[quizActual.indice];
  var campo = $('respuesta-escrita');
  var respuesta = campo ? campo.value : '';
  if (!respuesta.trim()) { alert('Escribe tu respuesta antes de revisar.'); return; }
  var norm = normalizarTexto(respuesta);
  var aceptadas = (p.accepted || []).map(normalizarTexto);
  if (aceptadas.indexOf(norm) >= 0) {
    quizActual.correctas++;
    registrarIntento(temaDePregunta(p), true, textoPregunta(p), textoCorrecto(p));
    mostrarFeedback('correcta', p);
    return;
  }
  if (p.escrituraLibre || !aceptadas.length && !(p.keywords || []).length) {
    registrarIntento(temaDePregunta(p), false, textoPregunta(p), textoCorrecto(p));
    mostrarFeedback('ambigua', p);
    return;
  }
  var claves = (p.keywords || []).map(normalizarTexto);
  var encontradas = 0;
  claves.forEach(function (k) { if (k && norm.indexOf(k) >= 0) { encontradas++; } });
  if (claves.length && encontradas >= Math.ceil(claves.length / 2)) {
    registrarIntento(temaDePregunta(p), false, textoPregunta(p), textoCorrecto(p));
    mostrarFeedback('ambigua', p);
    return;
  }
  registrarIntento(temaDePregunta(p), false, textoPregunta(p), textoCorrecto(p));
  mostrarFeedback('incorrecta', p);
}
window.revisarEscrita = revisarEscrita;
function responderExtra() {
  if (!quizActual) { return; }
  var p = quizActual.preguntas[quizActual.indice];
  if (!p || !p.extra) { return; }
  var zona = $('zona-extra');
  if (!zona) { return; }
  var e = p.extra;
  var html = '<div class="tarjeta"><h3>Práctica extra</h3><p>' + esc(e.q || '') + '</p>';
  if (e.type === 'tf' || (e.opts === undefined && typeof e.a === 'boolean')) {
    html += '<p><strong>Respuesta:</strong> ' + (e.a ? 'Verdadero' : 'Falso') + '</p>';
  } else if (e.opts) {
    e.opts.forEach(function (o, i) {
      html += '<p>' + (i === e.a ? '✅ ' : '') + esc(o) + '</p>';
    });
  }
  if (e.correct) { html += '<p><strong>Respuesta modelo:</strong> ' + esc(e.correct) + '</p>'; }
  if (e.why) { html += '<p><strong>Por qué:</strong> ' + esc(e.why) + '</p>'; }
  html += '</div>';
  zona.innerHTML = html;
}
window.responderExtra = responderExtra;
function siguientePregunta() {
  if (!quizActual) { return; }
  quizActual.indice++;
  quizActual.respondida = false;
  if (quizActual.modo === 'exam') { renderExamPantalla(); }
  else { renderQuizPantalla(); }
}
window.siguientePregunta = siguientePregunta;

/* ---------- exámenes ---------- */
var examenActual = null;
function preguntasExamenables(temas) {
  var lista = [];
  temas.forEach(function (t) {
    (t.quiz || []).forEach(function (p) {
      if (p && (p.type === 'mc' || p.type === 'tf' || p.type === 'case')) {
        var c = Object.assign({}, p);
        c._topicId = t.id;
        c._topicLabel = t.title;
        lista.push(c);
      }
    });
  });
  return lista;
}
function crearExamen(tipo, tema, titulo) {
  var preguntas = [];
  if (tipo === 'asignatura') {
    var asig = null;
    NURSING.forEach(function (a) { if (a.id === tema) { asig = a; } });
    if (asig) { preguntas = preguntasExamenables(asig.topics || []); }
  } else if (tipo === 'general') {
    var todosTemas = [];
    NURSING.forEach(function (a) { todosTemas = todosTemas.concat(a.topics || []); });
    preguntas = preguntasExamenables(todosTemas);
  } else if (tipo === 'aleatorio') {
    var temasN = [];
    NURSING.forEach(function (a) { temasN = temasN.concat(a.topics || []); });
    preguntas = preguntasExamenables(temasN);
    LEVELS.forEach(function (v) {
      (v.lessons || []).forEach(function (l) {
        (l.quiz || []).forEach(function (p) {
          if (p && (p.type === 'mc' || p.type === 'tf' || p.type === 'case')) {
            var c = Object.assign({}, p);
            c._topicId = l.id; c._topicLabel = l.title;
            preguntas.push(c);
          }
        });
      });
    });
  } else if (tipo === 'nivel') {
    var niv = null;
    LEVELS.forEach(function (v) { if (v.id === tema) { niv = v; } });
    if (niv) {
      var temasNivel = (niv.lessons || []).map(function (l) { return { id: l.id, title: l.title, quiz: l.quiz || [] }; });
      preguntas = preguntasExamenables(temasNivel);
    }
  }
  preguntas = mezclar(preguntas).slice(0, 10);
  if (!preguntas.length) { return null; }
  examenActual = { tipo: tipo, tema: tema || '', titulo: titulo, preguntas: preguntas, indice: 0, correctas: 0, respondida: false, modo: 'exam', resultados: [] };
  quizActual = examenActual;
  go('exam');
}
function iniciarExamenAsignatura(id) {
  var asig = null;
  NURSING.forEach(function (a) { if (a.id === id) { asig = a; } });
  crearExamen('asignatura', id, 'Examen: ' + (asig ? asig.title : 'Enfermería'));
}
window.iniciarExamenAsignatura = iniciarExamenAsignatura;
function iniciarSimulacro() { crearExamen('general', '', 'Simulacro general de Enfermería'); }
window.iniciarSimulacro = iniciarSimulacro;
function iniciarAleatorias() { crearExamen('aleatorio', '', 'Preguntas aleatorias: Enfermería + Inglés'); }
window.iniciarAleatorias = iniciarAleatorias;
function iniciarExamenNivel(id) {
  var niv = null;
  LEVELS.forEach(function (v) { if (v.id === id) { niv = v; } });
  crearExamen('nivel', id, 'Examen: ' + (niv ? niv.title : 'Inglés'));
}
window.iniciarExamenNivel = iniciarExamenNivel;

function renderExams() {
  var el = $('screen-exams');
  var html = '<h2>📝 Exámenes</h2><p>Cada examen te dice cuántas preguntas tiene antes de empezar. Las preguntas son de opción múltiple, verdadero/falso y casos clínicos, una por una, con resultado al final.</p>';
  html += '<div class="tarjeta"><h3>Examen por asignatura</h3>';
  if (!NURSING.length) { html += contenidoVacio('Las asignaturas'); }
  NURSING.forEach(function (a) {
    var nAsig = preguntasExamenables(a.topics || []).length;
    html += '<button type="button" onclick="iniciarExamenAsignatura(\'' + escAttr(a.id) + '\')">' + esc(a.title) + ' (' + Math.min(nAsig, 10) + ' preguntas)</button>';
  });
  html += '</div>';
  html += '<div class="tarjeta"><h3>Simulacro general</h3><p>10 preguntas aleatorias de toda Enfermería.</p>' +
    '<button type="button" onclick="iniciarSimulacro()">Empezar simulacro</button></div>';
  html += '<div class="tarjeta"><h3>Preguntas aleatorias</h3><p>10 preguntas de Enfermería + Inglés.</p>' +
    '<button type="button" onclick="iniciarAleatorias()">Empezar</button></div>';
  html += '<div class="tarjeta"><h3>Examen por nivel de inglés</h3>';
  if (!LEVELS.length) { html += '<p class="pequeno">Contenido en preparación.</p>'; }
  LEVELS.forEach(function (v) {
    var nNiv = preguntasExamenables((v.lessons || []).map(function (l) { return { id: l.id, title: l.title, quiz: l.quiz || [] }; })).length;
    html += '<button type="button" class="secundario" onclick="iniciarExamenNivel(\'' + escAttr(v.id) + '\')">' + esc(v.title) + ' (' + Math.min(nNiv, 10) + ' preguntas)</button>';
  });
  html += '</div>';
  if (progreso.exams.length) {
    html += '<div class="tarjeta"><h3>Exámenes anteriores</h3>';
    progreso.exams.slice(-5).reverse().forEach(function (e) {
      html += '<div class="lista-item"><span>' + esc(e.tipo) + (e.tema ? ' · ' + esc(e.tema) : '') + '<br><span class="pequeno">' + esc(e.fecha || '') + '</span></span><strong>' + e.puntaje + '/' + e.total + '</strong></div>';
    });
    html += '</div>';
  }
  el.innerHTML = html;
}
function renderExamPantalla() {
  var el = $('screen-exam');
  if (!examenActual || !examenActual.preguntas.length) {
    el.innerHTML = botonVolver('exams', 'Exámenes') + contenidoVacio('Este examen');
    return;
  }
  quizActual = examenActual;
  if (examenActual.indice >= examenActual.preguntas.length) {
    renderResultadoExamen(el);
    return;
  }
  var p = examenActual.preguntas[examenActual.indice];
  el.innerHTML = botonVolver('exams', 'Exámenes') + '<h2>' + esc(examenActual.titulo) + '</h2>' +
    '<p>Pregunta ' + (examenActual.indice + 1) + ' de ' + examenActual.preguntas.length +
    ' · Correctas: ' + examenActual.correctas + '</p>' +
    '<div id="zona-pregunta">' + renderQuestion(p) + '</div><div id="zona-yoe"></div>';
}
function registrarRespuestaExamen(p, correcta) {
  examenActual.resultados.push({ pregunta: textoPregunta(p), correcta: !!correcta, correctaTexto: textoCorrecto(p), why: p.why || '', topic: p._topicLabel || etiquetaTema(p._topicId || ''), topicId: p._topicId || null });
}
function terminarQuiz() {
  if (!quizActual) { return; }
  quizActual.indice = quizActual.preguntas.length;
  if (quizActual.modo === 'exam') { renderExamPantalla(); } else { renderQuizPantalla(); }
}
window.terminarQuiz = terminarQuiz;

function renderResultadoExamen(el) {
  var total = examenActual.preguntas.length;
  var pct = total ? Math.round((examenActual.correctas / total) * 100) : 0;
  var registro = { fecha: hoyISO(), tipo: examenActual.titulo, tema: examenActual.tema || '', puntaje: examenActual.correctas, total: total };
  if (!examenActual.guardado) {
    examenActual.guardado = true;
    progreso.exams.push(registro);
    marcarDia();
    guardarProgreso();
  }
  var incorrectas = examenActual.resultados.filter(function (r) { return !r.correcta; });
  var temasRepaso = {};
  incorrectas.forEach(function (r) { if (r.topic) { temasRepaso[r.topic] = true; } });
  var listaTemas = Object.keys(temasRepaso);
  var html = '<h2>Resultado del examen</h2><div class="tarjeta rosa centro">' +
    '<div class="progreso-num">' + examenActual.correctas + ' / ' + total + '</div><p>' + pct + '% correctas</p>' +
    '<p>' + (pct >= 80 ? '¡Excelente, Pauli! 💗' : pct >= 60 ? 'Bien, repasa los temas marcados 💪' : 'No te rindas: repasa y vuelve a intentarlo 🌸') + '</p></div>';
  html += '<div class="tarjeta"><h3>Revisión pregunta por pregunta</h3>';
  examenActual.resultados.forEach(function (r, i) {
    html += '<p><strong>' + (i + 1) + '. ' + (r.correcta ? '✅' : '❌') + '</strong> ' + esc(r.pregunta) + '<br>' +
      '<span class="pequeno">Tema: ' + esc(r.topic || '') + '</span>';
    if (!r.correcta && r.correctaTexto) { html += '<br><strong>Correcta:</strong> ' + esc(r.correctaTexto); }
    if (r.why) { html += '<br><span class="pequeno">' + esc(r.why) + '</span>'; }
    html += '</p>';
  });
  html += '</div>';
  html += '<div class="tarjeta"><h3>Temas a repasar</h3>';
  if (listaTemas.length) {
    listaTemas.forEach(function (t) { html += '<span class="etiqueta">' + esc(t) + '</span>'; });
  } else { html += '<p>¡Ninguno! No fallaste ninguna pregunta. 🎉</p>'; }
  html += '<h3>Recomendaciones de estudio</h3><ul>';
  if (pct < 60) { html += '<li>Repasa primero los temas marcados arriba, con sus cuidados y su justificación.</li><li>Haz las tarjetas de esos temas antes de repetir el examen.</li>'; }
  else if (pct < 80) { html += '<li>Repasa solo las preguntas que fallaste y sus explicaciones.</li><li>Vuelve a hacer el cuestionario de esos temas.</li>'; }
  else { html += '<li>Sigue con el siguiente tema o sube la dificultad con preguntas aleatorias.</li>'; }
  html += '<li>Practica tus temas débiles desde la pantalla de Yoe.</li></ul></div>';
  html += '<button type="button" class="grande" onclick="go(\'exams\')">Volver a Exámenes</button>';
  el.innerHTML = html;
}

/* ---------- Yoe, temas débiles ---------- */
function temasDebiles() {
  var lista = [];
  Object.keys(progreso.quizzes).forEach(function (id) {
    var q = progreso.quizzes[id];
    if (!q || !(q.attempts > 0)) { return; }
    var errores = (q.attempts || 0) - (q.correct || 0);
    var pctError = Math.round((errores / q.attempts) * 100);
    lista.push({ id: id, titulo: etiquetaTema(id), attempts: q.attempts, correct: q.correct || 0, pctError: pctError });
  });
  lista.sort(function (a, b) { return b.pctError - a.pctError; });
  return lista;
}
function renderYoe() {
  var el = $('screen-yoe');
  var debiles = temasDebiles();
  var html = '<h2>🤖 Yoe</h2>' +
    '<div class="tarjeta lila"><p><strong>Yoe trabaja con reglas locales en tu teléfono y no es una inteligencia artificial conectada a internet. Si no puede determinar si una respuesta es correcta, te lo dirá.</strong></p>' +
    '<p class="pequeno">Yoe corrige con las respuestas y palabras clave guardadas en cada lección. En preguntas abiertas o redacciones libres, si no hay una respuesta única guardada, te dirá que no puede determinarlo con seguridad en lugar de inventar una corrección.</p></div>';
  html += '<h3>Tus temas débiles</h3>';
  if (!debiles.length) {
    html += '<div class="tarjeta"><p>Aún no hay suficientes intentos para detectar temas débiles. Haz un cuestionario y vuelve aquí.</p></div>';
  } else {
    debiles.forEach(function (d) {
      html += '<div class="tarjeta"><strong>' + esc(d.titulo) + '</strong>' +
        '<div class="barra barra-mini"><div style="width:' + d.pctError + '%"></div></div>' +
        '<p class="pequeno">' + d.pctError + '% de error · ' + d.correct + ' correctas de ' + d.attempts + ' intentos</p></div>';
    });
    html += '<button type="button" class="grande" onclick="iniciarPracticaDebil()">📚 Practicar mis temas débiles</button>' +
      '<p class="pequeno">La práctica mixta repite más preguntas de los temas con más errores: si tu puntaje en un tema es bajo, sus preguntas aparecen más veces.</p>';
  }
  if (progreso.wrong.length) {
    html += '<h3>Para repasar</h3><div class="tarjeta">';
    progreso.wrong.slice(-8).reverse().forEach(function (w) {
      html += '<p><strong>' + esc(etiquetaTema(w.topic)) + '</strong><br>' + esc(w.q) +
        (w.correct ? '<br><span class="pequeno">Correcta: ' + esc(w.correct) + '</span>' : '') + '</p>';
    });
    html += '</div>';
  }
  el.innerHTML = html;
}

/* ---------- calendario ---------- */
function renderCalendar() {
  var el = $('screen-calendar');
  var ahora = new Date();
  var anio = ahora.getFullYear();
  var mes = ahora.getMonth();
  var nombresMes = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var primerDia = new Date(anio, mes, 1).getDay();
  var diasMes = new Date(anio, mes + 1, 0).getDate();
  var racha = contarRacha();
  var hoyEstudio = !!progreso.days[hoyISO()];
  var metaTexto = progreso.goal.type === 'minutes'
    ? progreso.goal.value + ' minutos por día'
    : progreso.goal.value + (progreso.goal.value === 1 ? ' lección por día' : ' lecciones por día');
  var html = '<h2>📅 Calendario de estudio</h2>' +
    '<p><strong>' + nombresMes[mes] + ' ' + anio + '</strong></p>' +
    '<div class="calendario">' +
    '<div class="dia-nombre">D</div><div class="dia-nombre">L</div><div class="dia-nombre">M</div><div class="dia-nombre">X</div><div class="dia-nombre">J</div><div class="dia-nombre">V</div><div class="dia-nombre">S</div>';
  for (var i = 0; i < primerDia; i++) { html += '<div class="dia vacio"></div>'; }
  for (var d = 1; d <= diasMes; d++) {
    var f = new Date(anio, mes, d);
    var iso = hoyISO(f);
    var clases = 'dia' + (progreso.days[iso] ? ' activo' : '') + (d === ahora.getDate() ? ' hoy' : '');
    html += '<div class="' + clases + '">' + d + '</div>';
  }
  html += '</div>';
  html += '<div class="tarjeta rosa"><p><strong>Racha actual: ' + racha + (racha === 1 ? ' día' : ' días') + ' 🔥</strong></p>' +
    '<p>' + (hoyEstudio ? '✅ Hoy ya estudiaste. ¡Muy bien, Pauli!' : '⏰ Hoy aún no estudiaste.') + '</p>' +
    '<p>Meta del día: ' + esc(metaTexto) + '</p></div>';
  html += '<div class="aviso">Esta app no tiene notificaciones push porque no hay servidor: funciona solo en tu teléfono, sin internet. Tu calendario se marca cuando estudias dentro de la app.</div>';
  el.innerHTML = html;
}

/* ---------- estadísticas ---------- */
function barraEstadistica(titulo, hechas, total, extra) {
  var pct = total ? Math.round((hechas / total) * 100) : 0;
  return '<p><strong>' + esc(titulo) + '</strong> ' + hechas + ' / ' + total + (extra ? ' · ' + esc(extra) : '') + '</p>' +
    '<div class="barra barra-mini"><div style="width:' + pct + '%"></div></div>';
}
function renderStats() {
  var el = $('screen-stats');
  var html = '<h2>📊 Estadísticas</h2>';
  html += '<div class="tarjeta rosa"><p><strong>Racha:</strong> ' + contarRacha() + ' días 🔥</p>' +
    '<p><strong>Tiempo total de estudio:</strong> ' + Math.round(progreso.timeMin) + ' minutos</p>' +
    '<p><strong>Exámenes realizados:</strong> ' + progreso.exams.length + '</p>' +
    '<p><strong>Lecciones estudiadas:</strong> ' + leccionesCompletadas() + ' de ' + totalLecciones() + '</p></div>';
  html += '<h3>Por asignatura</h3><div class="tarjeta">';
  if (!NURSING.length) { html += '<p class="pequeno">Contenido en preparación.</p>'; }
  NURSING.forEach(function (a) {
    var temas = a.topics || [];
    var hechas = temas.filter(function (t) { return t && progreso.lessons[t.id]; }).length;
    var intentos = 0, correctas = 0;
    temas.forEach(function (t) {
      var q = progreso.quizzes[t.id];
      if (q) { intentos += q.attempts || 0; correctas += q.correct || 0; }
    });
    var extra = intentos ? Math.round((correctas / intentos) * 100) + '% correctas en cuestionarios' : 'sin intentos aún';
    html += barraEstadistica(a.title, hechas, temas.length, extra);
  });
  html += '</div><h3>Por nivel de inglés</h3><div class="tarjeta">';
  if (!LEVELS.length) { html += '<p class="pequeno">Contenido en preparación.</p>'; }
  LEVELS.forEach(function (v) {
    var ls = v.lessons || [];
    var hechas2 = ls.filter(function (l) { return l && progreso.lessons[l.id]; }).length;
    var intentos2 = 0, correctas2 = 0;
    ls.forEach(function (l) {
      var q2 = progreso.quizzes[l.id];
      if (q2) { intentos2 += q2.attempts || 0; correctas2 += q2.correct || 0; }
    });
    var extra2 = intentos2 ? Math.round((correctas2 / intentos2) * 100) + '% correctas' : 'sin intentos aún';
    html += barraEstadistica(v.title, hechas2, ls.length, extra2);
  });
  html += '</div><h3>Mejores puntajes por cuestionario</h3><div class="tarjeta">';
  var conPuntaje = Object.keys(progreso.quizzes).filter(function (id) { return progreso.quizzes[id] && progreso.quizzes[id].best; });
  if (!conPuntaje.length) { html += '<p class="pequeno">Aún no hay puntajes guardados.</p>'; }
  conPuntaje.forEach(function (id) {
    html += '<div class="lista-item"><span>' + esc(etiquetaTema(id)) + '</span><strong>' + progreso.quizzes[id].best + '%</strong></div>';
  });
  html += '</div>';
  el.innerHTML = html;
}

/* ---------- progreso: meta, exportar, importar, borrar ---------- */
function renderProgress() {
  var el = $('screen-progress');
  var total = totalLecciones();
  var hechas = Math.min(leccionesCompletadas(), total);
  var pct = total ? Math.round((hechas / total) * 100) : 0;
  var metaEsMin = progreso.goal.type === 'minutes';
  var html = '<h2>📈 Progreso</h2>' +
    '<div class="tarjeta rosa centro"><div class="progreso-num">' + hechas + ' / ' + total + '</div>' +
    '<div class="barra"><div style="width:' + pct + '%"></div></div><p>' + pct + '% de lecciones completadas</p>' +
    '<p>Racha: ' + contarRacha() + ' días 🔥 · Tiempo total: ' + Math.round(progreso.timeMin) + ' min · Exámenes: ' + progreso.exams.length + '</p></div>';
  html += '<div class="tarjeta"><h3>Meta personal</h3>' +
    '<label>Tipo de meta</label><select id="meta-tipo">' +
    '<option value="lessons"' + (metaEsMin ? '' : ' selected') + '>Lecciones por día</option>' +
    '<option value="minutes"' + (metaEsMin ? ' selected' : '') + '>Minutos por día</option></select>' +
    '<label>Cantidad por día</label><input type="number" id="meta-valor" min="1" max="600" value="' + (progreso.goal.value || 2) + '">' +
    '<button type="button" onclick="guardarMeta()">Guardar meta</button></div>';
  html += '<div class="tarjeta"><h3>Tu progreso</h3>' +
    '<button type="button" onclick="exportarProgreso()">⬇️ Exportar progreso (JSON)</button>' +
    '<label class="pequeno">Importar progreso (se valida y se fusiona con el actual; tu progreso nunca se empeora):</label>' +
    '<input type="file" id="importar-archivo" accept=".json,application/json" onchange="importarProgreso(event)">' +
    '<button type="button" class="peligro" onclick="borrarProgreso()">🗑️ Borrar mi progreso</button>' +
    '<p class="pequeno">Al borrar verás exactamente qué se elimina y qué no. Tu progreso de la versión 1 no se toca, y tus archivos exportados y respaldos tampoco.</p></div>';
  if (progreso.migracion) {
    var mg = progreso.migracion;
    html += '<div class="tarjeta"><h3>📥 Migración desde la versión 1</h3>' +
      '<p>Última migración: ' + esc(mg.fecha || '') + '</p>' +
      '<p>✅ Lecciones recuperadas: ' + (mg.lecciones || 0) + '<br>✅ Puntajes recuperados: ' + (mg.puntajes || 0) + '<br>✅ Tarjetas recuperadas: ' + (mg.tarjetas || 0) + '</p>';
    if (mg.noMigrados && mg.noMigrados.length) {
      html += '<p><strong>Lo que no se pudo migrar:</strong></p><ul>';
      mg.noMigrados.forEach(function (t) { html += '<li>' + esc(t) + '</li>'; });
      html += '</ul>';
    } else {
      html += '<p>Todo lo que se podía migrar, se migró. 💗</p>';
    }
    html += '<p class="pequeno">Las tarjetas de enfermería se migraron por posición: la versión 1 no guardaba cuáles sabías y cuáles no. Si todas las tarjetas vistas de un mazo se sabían, quedaron marcadas como sabidas; si no, quedaron como “por repasar” para que las revises una vez.</p></div>';
  }
  var hayV1 = false;
  try { hayV1 = !!localStorage.getItem(KEY_V1); } catch (e) { hayV1 = false; }
  if (hayV1) {
    html += '<div class="tarjeta"><h3>Progreso de la versión 1</h3><p>Tu progreso de la versión 1 sigue guardado en este teléfono.</p>' +
      '<button type="button" class="claro" onclick="reimportarV1()">Volver a importar mi progreso de la versión 1</button></div>';
  }
  html += '<div class="tarjeta"><h3>Ver también</h3>' +
    '<button type="button" class="claro" onclick="go(\'calendar\')">📅 Calendario</button>' +
    '<button type="button" class="claro" onclick="go(\'stats\')">📊 Estadísticas</button>' +
    '<button type="button" class="claro" onclick="go(\'yoe\')">🤖 Yoe</button></div>';
  el.innerHTML = html;
}
function guardarMeta() {
  var tipo = $('meta-tipo') ? $('meta-tipo').value : 'lessons';
  var valor = $('meta-valor') ? parseInt($('meta-valor').value, 10) : 2;
  if (!valor || valor < 1) { valor = 2; }
  if (valor > 600) { valor = 600; }
  progreso.goal = { type: tipo === 'minutes' ? 'minutes' : 'lessons', value: valor };
  guardarProgreso();
  alert('Meta guardada: ' + valor + (progreso.goal.type === 'minutes' ? ' minutos por día.' : ' lecciones por día.'));
  renderProgress();
}
window.guardarMeta = guardarMeta;
function exportarProgreso() {
  try {
    progreso.schema = ESQUEMA;
    var paquete = { app: 'enfermeria-english', schema: ESQUEMA, exportado: new Date().toISOString(), progreso: progreso };
    var texto = JSON.stringify(paquete, null, 2);
    var blob = new Blob([texto], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'progreso-enfermeria-english-v4.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  } catch (e) {
    alert('No se pudo exportar el progreso en este teléfono.');
  }
}
window.exportarProgreso = exportarProgreso;
/* ---------- importación validada (Fase 1) ----------
   Formatos aceptados: v4 { app, schema: 4, progreso: {...} } y v3 (el objeto
   de progreso directo, con o sin campo schema). La fusión NUNCA empeora el
   progreso actual: lo completado se conserva, los puntajes solo mejoran,
   las tarjetas sabidas se conservan y los exámenes no se duplican. */
function esObjeto(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
function detectarFormatoImportado(datos) {
  if (esObjeto(datos) && esObjeto(datos.progreso)) {
    return { datos: datos.progreso, esquema: (typeof datos.schema === 'number' ? datos.schema : null), formato: 'v4' };
  }
  if (esObjeto(datos)) {
    return { datos: datos, esquema: (typeof datos.schema === 'number' ? datos.schema : 3), formato: 'v3' };
  }
  return null;
}
function validarProgresoImportado(datos) {
  var limpio = {};
  var ignorado = [];
  if (esObjeto(datos.lessons)) {
    limpio.lessons = {};
    Object.keys(datos.lessons).forEach(function (k) {
      if (datos.lessons[k] === true || datos.lessons[k] === false) { limpio.lessons[k] = datos.lessons[k]; }
      else { ignorado.push('lección "' + k + '" (valor no válido)'); }
    });
  } else if (datos.lessons !== undefined) { ignorado.push('lecciones (no es un objeto)'); }
  if (esObjeto(datos.quizzes)) {
    limpio.quizzes = {};
    Object.keys(datos.quizzes).forEach(function (k) {
      var q = datos.quizzes[k];
      if (typeof q === 'number') {
        var n = Math.max(0, Math.min(5, q));
        limpio.quizzes[k] = { attempts: 1, correct: n, best: Math.round((n / 5) * 100) };
      } else if (esObjeto(q) && typeof q.best === 'number') {
        limpio.quizzes[k] = { attempts: Math.max(0, q.attempts || 0), correct: Math.max(0, q.correct || 0), best: Math.max(0, Math.min(100, q.best)) };
      } else { ignorado.push('puntaje "' + k + '" (formato no válido)'); }
    });
  } else if (datos.quizzes !== undefined) { ignorado.push('puntajes (no es un objeto)'); }
  if (esObjeto(datos.cards)) {
    limpio.cards = {};
    Object.keys(datos.cards).forEach(function (k) {
      if (datos.cards[k] === true || datos.cards[k] === false) { limpio.cards[k] = datos.cards[k]; }
      else if (esObjeto(datos.cards[k])) { ignorado.push('tarjetas "' + k + '" (formato de la v1: impórtalas desde la versión 1, no desde un JSON)'); }
      else { ignorado.push('tarjeta "' + k + '" (valor no válido)'); }
    });
  } else if (datos.cards !== undefined) { ignorado.push('tarjetas (no es un objeto)'); }
  if (Array.isArray(datos.exams)) {
    limpio.exams = datos.exams.filter(function (e) {
      return esObjeto(e) && typeof e.puntaje === 'number' && typeof e.total === 'number' && typeof e.fecha === 'string';
    });
    if (limpio.exams.length !== datos.exams.length) { ignorado.push((datos.exams.length - limpio.exams.length) + ' examen(es) sin fecha o puntaje'); }
  } else if (datos.exams !== undefined) { ignorado.push('exámenes (no es una lista)'); }
  if (esObjeto(datos.days)) {
    limpio.days = {};
    Object.keys(datos.days).forEach(function (k) { if (datos.days[k] === true) { limpio.days[k] = true; } });
  } else if (datos.days !== undefined) { ignorado.push('días (no es un objeto)'); }
  if (typeof datos.timeMin === 'number' && datos.timeMin >= 0) { limpio.timeMin = datos.timeMin; }
  else if (datos.timeMin !== undefined) { ignorado.push('tiempo de estudio (no es un número)'); }
  if (esObjeto(datos.goal) && (datos.goal.type === 'lessons' || datos.goal.type === 'minutes') && typeof datos.goal.value === 'number') {
    limpio.goal = { type: datos.goal.type, value: Math.max(1, Math.min(600, datos.goal.value)) };
  } else if (datos.goal !== undefined) { ignorado.push('meta (formato no válido)'); }
  if (Array.isArray(datos.wrong)) {
    limpio.wrong = datos.wrong.filter(function (w) { return esObjeto(w) && typeof w.q === 'string' && typeof w.topic === 'string'; });
    if (limpio.wrong.length !== datos.wrong.length) { ignorado.push((datos.wrong.length - limpio.wrong.length) + ' error(es) sin tema o pregunta'); }
  } else if (datos.wrong !== undefined) { ignorado.push('errores para repasar (no es una lista)'); }
  return { limpio: limpio, ignorado: ignorado };
}
function fusionarProgreso(limpio) {
  var reporte = { lecciones: 0, puntajes: 0, tarjetas: 0, examenes: 0, duplicados: 0, dias: 0 };
  Object.keys(limpio.lessons || {}).forEach(function (k) {
    if (limpio.lessons[k] === true && !progreso.lessons[k]) { progreso.lessons[k] = true; reporte.lecciones++; }
  });
  Object.keys(limpio.quizzes || {}).forEach(function (k) {
    var nuevo = limpio.quizzes[k];
    var actual = progreso.quizzes[k];
    if (!actual || typeof actual !== 'object') { progreso.quizzes[k] = nuevo; reporte.puntajes++; }
    else if ((nuevo.best || 0) > (actual.best || 0)) {
      progreso.quizzes[k] = { attempts: Math.max(actual.attempts || 0, nuevo.attempts || 0), correct: Math.max(actual.correct || 0, nuevo.correct || 0), best: nuevo.best };
      reporte.puntajes++;
    }
  });
  Object.keys(limpio.cards || {}).forEach(function (k) {
    if (limpio.cards[k] === true && progreso.cards[k] !== true) { progreso.cards[k] = true; reporte.tarjetas++; }
    else if (!(k in progreso.cards)) { progreso.cards[k] = false; }
  });
  (limpio.exams || []).forEach(function (e) {
    var clave = (e.fecha || '') + '|' + (e.tipo || '') + '|' + (e.tema || '') + '|' + e.puntaje + '/' + e.total;
    var ya = progreso.exams.some(function (x) { return ((x.fecha || '') + '|' + (x.tipo || '') + '|' + (x.tema || '') + '|' + x.puntaje + '/' + x.total) === clave; });
    if (!ya) { progreso.exams.push({ fecha: e.fecha, tipo: e.tipo || '', tema: e.tema || '', puntaje: e.puntaje, total: e.total }); reporte.examenes++; }
    else { reporte.duplicados++; }
  });
  Object.keys(limpio.days || {}).forEach(function (k) {
    if (!progreso.days[k]) { progreso.days[k] = true; reporte.dias++; }
  });
  if (typeof limpio.timeMin === 'number' && limpio.timeMin > progreso.timeMin) { progreso.timeMin = limpio.timeMin; }
  if (limpio.goal && progreso.goal.type === 'lessons' && progreso.goal.value === 2 &&
      !(limpio.goal.type === 'lessons' && limpio.goal.value === 2)) {
    progreso.goal = limpio.goal;
  }
  (limpio.wrong || []).forEach(function (w) {
    var ya = progreso.wrong.some(function (x) { return x.topic === w.topic && x.q === w.q; });
    if (!ya) { progreso.wrong.push({ topic: w.topic, q: w.q, correct: w.correct || '' }); }
  });
  return reporte;
}
function importarProgreso(evento) {
  var archivo = evento && evento.target && evento.target.files ? evento.target.files[0] : null;
  if (!archivo) { return; }
  var lector = new FileReader();
  lector.onload = function () {
    try {
      var crudo = JSON.parse(lector.result);
      var det = detectarFormatoImportado(crudo);
      if (!det) { throw new Error('formato'); }
      var val = validarProgresoImportado(det.datos);
      var rep = fusionarProgreso(val.limpio);
      guardarProgreso();
      var mensaje = 'Progreso importado (formato ' + det.formato + ', esquema ' + (det.esquema === null ? 'sin indicar' : det.esquema) + ').\n' +
        'Lecciones nuevas: ' + rep.lecciones + ' · Puntajes mejorados o nuevos: ' + rep.puntajes +
        ' · Tarjetas marcadas como sabidas: ' + rep.tarjetas + ' · Exámenes nuevos: ' + rep.examenes +
        ' · Exámenes duplicados ignorados: ' + rep.duplicados + ' · Días nuevos: ' + rep.dias +
        '.\nTu progreso actual nunca se empeora: lo que ya tenías mejor, se conserva.';
      if (val.ignorado.length) {
        mensaje += '\nSe ignoró lo siguiente por no tener un formato válido:\n- ' + val.ignorado.join('\n- ');
      }
      alert(mensaje);
      renderProgress();
    } catch (e) {
      alert('Ese archivo no es un progreso válido de la app. No se cambió nada.');
    }
    if (evento.target) { evento.target.value = ''; }
  };
  lector.onerror = function () { alert('No se pudo leer ese archivo.'); };
  lector.readAsText(archivo);
}
window.importarProgreso = importarProgreso;
function borrarProgreso() {
  var textoBorrado = 'Vas a borrar de este teléfono:\n' +
    '• ' + leccionesCompletadas() + ' lecciones marcadas como estudiadas\n' +
    '• ' + Object.keys(progreso.quizzes).length + ' puntajes de cuestionarios\n' +
    '• ' + Object.keys(progreso.cards).length + ' tarjetas marcadas\n' +
    '• ' + progreso.exams.length + ' exámenes guardados\n' +
    '• Días de estudio, racha y tiempo total (' + Math.round(progreso.timeMin) + ' min)\n' +
    '• Tu meta personal\n\n' +
    'NO se borra:\n' +
    '• Tu progreso de la versión 1 (queda guardado aparte)\n' +
    '• Los archivos JSON que exportaste\n' +
    '• Los respaldos de la aplicación\n\n' +
    'Después de borrar, la versión 1 NO se volverá a importar sola. Si cambias de opinión, usa el botón "Volver a importar mi progreso de la versión 1".\n\n' +
    '¿Seguro que quieres borrar tu progreso? Esta acción no se puede deshacer.';
  if (!window.confirm(textoBorrado)) { return; }
  try { localStorage.removeItem(KEY_V3); } catch (e) {}
  try { localStorage.setItem(KEY_BORRADO, new Date().toISOString()); } catch (e) {}
  progreso = progresoVacio();
  guardarProgreso();
  renderProgress();
}
window.borrarProgreso = borrarProgreso;

/* ---------- arranque ---------- */
migrarV1();
renderHome();
mostrarPantalla('home');
/* La primera entrada del historial es la pantalla inicial, para que el
   botón "atrás" de Android vuelva a ella antes de salir (M7). */
try {
  if (window.history && window.history.replaceState) {
    window.history.replaceState({ pantalla: 'inicio' }, '');
  }
} catch (e) {}
})();
