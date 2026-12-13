// Progress storage in localStorage, with JSON export/import.
(function (g) {
  'use strict';

  const KEY = 'msys-trainer-v1';

  function fresh() {
    return { version: 1, theme: null, fillMode: 'type', answers: {}, mistakes: {}, lessonLast: {}, training: {}, trainingMistakes: {}, examResults: [], examPrefs: null };
  }

  function createStore(storage) {
    let state = load();

    function load() {
      try {
        const raw = storage && storage.getItem(KEY);
        if (!raw) return fresh();
        return Object.assign(fresh(), JSON.parse(raw));
      } catch (e) {
        return fresh();
      }
    }
    function save() {
      try {
        if (storage) storage.setItem(KEY, JSON.stringify(state));
      } catch (e) {
        // storage full or blocked: progress just isn't persisted
      }
    }

    // Record one answer. A wrong answer puts the question on the mistakes list;
    // a later correct answer takes it off again.
    function recordAnswer(q, correct, now) {
      now = now || Date.now();
      const a = state.answers[q.id] || { attempts: 0, correct: 0, wrong: 0 };
      a.attempts++;
      if (correct) a.correct++;
      else a.wrong++;
      a.last = !!correct;
      a.at = now;
      state.answers[q.id] = a;
      state.lessonLast[q.lesson] = now;
      if (correct) delete state.mistakes[q.id];
      else state.mistakes[q.id] = now;
      save();
    }

    // Per lesson: how many questions are answered, how many were right the last time, last practice time.
    function lessonProgress(lessonId, questions) {
      let answered = 0;
      let right = 0;
      for (const q of questions) {
        const a = state.answers[q.id];
        if (!a) continue;
        answered++;
        if (a.last) right++;
      }
      return {
        answered,
        right,
        total: questions.length,
        pct: questions.length ? Math.round((right / questions.length) * 100) : 0,
        last: state.lessonLast[lessonId] || null,
      };
    }

    // Generated training exercises: stats per kind; a wrong answer stores kind + seed so the
    // exact exercise can be replayed. A correct answer to that same exercise removes it.
    function recordTraining(kind, seed, correct, now) {
      now = now || Date.now();
      const t = state.training[kind] || { attempts: 0, correct: 0 };
      t.attempts++;
      if (correct) t.correct++;
      t.at = now;
      state.training[kind] = t;
      const key = kind + '|' + seed;
      if (correct) delete state.trainingMistakes[key];
      else state.trainingMistakes[key] = now;
      save();
    }

    function trainingMistakes() {
      return Object.keys(state.trainingMistakes)
        .map((key) => {
          const [kind, seed] = key.split('|');
          return { kind, seed: Number(seed), at: state.trainingMistakes[key] };
        })
        .sort((a, b) => b.at - a.at);
    }

    function mistakeIds() {
      return Object.keys(state.mistakes).sort((x, y) => state.mistakes[y] - state.mistakes[x]);
    }

    function exportJson() {
      return JSON.stringify({ app: 'msys-trainer', exported: new Date().toISOString(), ...state }, null, 2);
    }

    function importJson(text) {
      let data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        throw new Error('Filen er ikke gyldig JSON.');
      }
      if (!data || typeof data !== 'object' || data.version !== 1 || typeof data.answers !== 'object' || typeof data.mistakes !== 'object') {
        throw new Error('Filen ligner ikke en eksport fra MSYS Trainer.');
      }
      const next = fresh();
      for (const k of Object.keys(next)) if (k in data) next[k] = data[k];
      state = next;
      save();
    }

    return {
      get state() {
        return state;
      },
      get(key) {
        return state[key];
      },
      set(key, value) {
        state[key] = value;
        save();
      },
      recordAnswer,
      recordTraining,
      trainingMistakes,
      lessonProgress,
      mistakeIds,
      exportJson,
      importJson,
    };
  }

  const api = { createStore, KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    let storage = null;
    try {
      storage = g.localStorage;
    } catch (e) {
      storage = null;
    }
    (g.APP = g.APP || {}).store = createStore(storage);
  }
})(this);
