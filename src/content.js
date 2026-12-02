// Builds an index over the content bundle: lessons with titles, notes and questions.
(function (g) {
  'use strict';

  const ASM_TITLE = 'Assembly ↔ C og timere fra kode';

  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  function buildIndex(data) {
    const byId = {};
    const lessons = data.manifest.map((entry) => {
      const questions = data.questions[entry.questions] || [];
      for (const q of questions) byId[q.id] = q;
      const notes = entry.notes.map((path) => ({ path, md: data.notes[path] || '' }));
      const heading = (notes[0] && (notes[0].md.match(/^#\s+(.+)$/m) || [])[1]) || entry.lesson;
      const isAsm = entry.lesson === 'ASM';
      const manifestTitle = entry.title || null;
      // "Lektion 13 – Timere i Normal Mode (ATmega2560)" → "Timere i Normal Mode (ATmega2560)"
      const shortTitle = isAsm ? ASM_TITLE : heading.replace(/^Lektion\s+[\d–-]+\s*[–-]\s*/, '');
      return {
        id: entry.lesson,
        title: isAsm ? ASM_TITLE : manifestTitle || heading,
        shortTitle: manifestTitle ? cap(manifestTitle.replace(/^Reference:\s*/, '')) : shortTitle,
        isAsm,
        notes,
        questions,
        count: entry.count,
      };
    });
    const lessonById = {};
    for (const l of lessons) lessonById[l.id] = l;
    return { lessons, lessonById, questionById: byId, ASM_TITLE };
  }

  const api = { buildIndex, ASM_TITLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.APP = g.APP || {}).content = buildIndex(g.MSYS_CONTENT);
})(this);
