#!/usr/bin/env node
// End-to-end smoke test: drives the real app in headless Microsoft Edge through the
// DevTools protocol (no dependencies; needs Node 22+ for the global WebSocket).
//   npm run test:e2e
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const EDGE =
  process.env.EDGE_PATH ||
  ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const URL_INDEX = 'file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/').replace(/ /g, '%20');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
let passes = 0;
function check(cond, label, detail) {
  if (cond) {
    passes++;
    console.log(`  ✔ ${label}`);
  } else {
    failures++;
    console.log(`  ✖ ${label}${detail !== undefined ? '  → ' + JSON.stringify(detail) : ''}`);
  }
}

async function main() {
  if (!EDGE) {
    console.log('Microsoft Edge blev ikke fundet; sæt EDGE_PATH. Springer over.');
    return;
  }
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'msys-e2e-'));
  const port = 9400 + Math.floor(Math.random() * 400);
  const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1280,900', 'about:blank'], { stdio: 'ignore' });

  let wsUrl;
  for (let i = 0; i < 100 && !wsUrl; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((p) => p.type === 'page');
      if (page) wsUrl = page.webSocketDebuggerUrl;
    } catch (e) {
      /* not up yet */
    }
    if (!wsUrl) await sleep(100);
  }
  if (!wsUrl) throw new Error('Kunne ikke forbinde til Edge');

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails.exception ? msg.params.exceptionDetails.exception.description : msg.params.exceptionDetails.text);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(msg.params.args.map((a) => a.value || a.description).join(' '));
    }
  };
  const send = (method, params) =>
    new Promise((res) => {
      const mid = ++id;
      pending.set(mid, res);
      ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
    });
  const evaluate = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception ? r.result.exceptionDetails.exception.description : r.result.exceptionDetails.text);
    return r.result.result.value;
  };
  // Optional screenshots: set E2E_SHOTS=<folder>
  const shot = async (name) => {
    if (!process.env.E2E_SHOTS) return;
    fs.mkdirSync(process.env.E2E_SHOTS, { recursive: true });
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    fs.writeFileSync(path.join(process.env.E2E_SHOTS, name + '.png'), Buffer.from(r.result.data, 'base64'));
  };
  // Screenshot of what is on screen right now (fixed pop-ups show where the user sees them)
  const shotView = async (name) => {
    if (!process.env.E2E_SHOTS) return;
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(process.env.E2E_SHOTS, name + '.png'), Buffer.from(r.result.data, 'base64'));
  };
  // Screenshot of every element matching a selector (only with E2E_SHOTS)
  const shotEach = async (name, selector) => {
    if (!process.env.E2E_SHOTS) return;
    const boxes = await evaluate('return [...document.querySelectorAll(' + JSON.stringify(selector) + ')].map(e => { const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; })');
    for (let i = 0; i < boxes.length; i++) {
      const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: Object.assign({ scale: 1 }, boxes[i]) });
      fs.writeFileSync(path.join(process.env.E2E_SHOTS, name + '-' + i + '.png'), Buffer.from(r.result.data, 'base64'));
    }
  };
  const go = async (hash) => {
    await evaluate(`location.hash = ${JSON.stringify(hash)};`);
    await sleep(80);
  };

  try {
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Page.navigate', { url: URL_INDEX });
    await sleep(1200);
    await evaluate('localStorage.clear(); location.reload();');
    await sleep(1200);

    console.log('Forside');
    check((await evaluate("return document.querySelectorAll('.card').length")) === 16, '16 lektionskort (inkl. REF)');
    check(await evaluate("return document.body.innerText.includes('Assembly ↔ C og timere fra kode')"), 'ASM er egen kategori');

    console.log('MCQ: forkert svar');
    await go('#/lektion/L13/ovelser');
    const q1 = await evaluate("return document.querySelector('[data-qid]').dataset.qid");
    const wrongClicked = await evaluate(`
      const q = APP.content.questionById[${JSON.stringify(q1)}];
      const btn = [...document.querySelectorAll('[data-opt]')].find(b => b.dataset.opt !== q.answer);
      btn.click(); return { n: q.options.length, chosen: btn.dataset.opt, answer: q.answer };`);
    await sleep(50);
    await shot('mcq-answered-wrong');
    check((await evaluate("return document.querySelectorAll('.why').length")) === wrongClicked.n, 'why vises for ALLE options');
    check(await evaluate("return document.querySelector('.result-banner.bad') !== null"), 'rød "Forkert"-markering');
    check(await evaluate("return document.querySelector('.opt.correct') !== null && document.querySelector('.opt.wrong') !== null"), 'rigtigt svar grønt, valgt svar rødt');
    check(await evaluate("return document.querySelector('.callout.info').textContent.includes('Forklaring')"), 'forklaring vises');
    check(await evaluate("return document.querySelector('[data-act=notes]') !== null"), '"Åbn noter til dette emne" vises ved forkert svar');
    check((await evaluate("return document.getElementById('mistake-count').textContent")) === '1', 'fejltæller i topmenu = 1');
    check(await evaluate(`return JSON.parse(localStorage.getItem('msys-trainer-v1')).mistakes[${JSON.stringify(q1)}] > 0`), 'fejl gemt i localStorage');

    console.log('Noter og tilbage til øvelsen');
    await evaluate("document.querySelector('[data-act=notes]').click();");
    await sleep(100);
    check((await evaluate('return location.hash')) === '#/lektion/L13/noter', 'åbner noterne til lektionen');
    check(await evaluate("return document.querySelector('[data-act=back]') !== null"), '"Tilbage til øvelsen" vises');
    await evaluate("document.querySelector('[data-act=back]').click();");
    await sleep(100);
    check((await evaluate("return document.querySelector('[data-qid]').dataset.qid")) === q1, 'samme spørgsmål efter tilbage');
    check(await evaluate("return document.querySelector('.result-banner.bad') !== null"), 'svaret er bevaret');

    console.log('MCQ: rigtigt svar');
    await evaluate("document.querySelector('[data-act=next]').click();");
    await sleep(50);
    const q2 = await evaluate("return document.querySelector('[data-qid]').dataset.qid");
    await evaluate(`const q = APP.content.questionById[${JSON.stringify(q2)}]; document.querySelector('[data-opt=' + JSON.stringify(q.answer) + ']').click();`);
    await sleep(50);
    check(await evaluate("return document.querySelector('.result-banner.ok') !== null"), 'grøn "Rigtigt"-markering');
    check(await evaluate("return document.querySelector('[data-act=notes]') === null"), 'ingen note-knap ved rigtigt svar');

    console.log('Fill: skriv svar');
    await evaluate("APP.store.set('fillMode','type'); APP.practice.createSession('t1', { title: 'Test', ids: ['L13-F1'], href: '#/ov/t1' });");
    await go('#/ov/t1');
    check((await evaluate("return document.querySelectorAll('.gap-input').length")) === 4, '4 inputfelter');
    await evaluate(`
      const vals = ['3036', '0X04', ' 0 ', '1 << 0'];
      document.querySelectorAll('.gap-input').forEach((inp, i) => { inp.value = vals[i]; inp.dispatchEvent(new Event('input', { bubbles: true })); });
      document.querySelector('[data-act=check]').click();`);
    await sleep(50);
    check(await evaluate("return document.querySelector('.result-banner.ok') !== null"), 'godkender store/små bogstaver og mellemrum');
    await evaluate("APP.practice.createSession('t2', { title: 'Test', ids: ['L13-F2'], href: '#/ov/t2' });");
    await go('#/ov/t2');
    await evaluate(`
      document.querySelectorAll('.gap-input')[0].value = '250'; document.querySelectorAll('.gap-input')[0].dispatchEvent(new Event('input'));
      document.querySelector('[data-act=check]').click();`);
    await sleep(50);
    check(await evaluate("return document.querySelector('[data-msg]').textContent.includes('Udfyld')"), 'beder om at udfylde alle huller');
    await evaluate(`
      document.querySelectorAll('.gap-input')[1].value = '3'; document.querySelectorAll('.gap-input')[1].dispatchEvent(new Event('input'));
      document.querySelector('[data-act=check]').click();`);
    await sleep(50);
    check(await evaluate("return document.querySelector('.result-banner.bad') !== null && document.querySelector('.gap-input.wrong') && document.querySelector('.gap-input.correct')"), 'forkert hul rødt, rigtigt hul grønt');
    await shot('fill-type-checked');
    check(await evaluate("return document.body.innerText.includes('rigtigt er 6')"), 'viser det rigtige svar for forkert hul');

    console.log('Fill: træk og slip');
    await evaluate("APP.practice.createSession('t3', { title: 'Test', ids: ['L14-F1'], href: '#/ov/t3' });");
    await go('#/ov/t3');
    await evaluate("document.querySelector('[data-mode=drag]').click();");
    await sleep(50);
    check((await evaluate("return document.querySelectorAll('.gap-drop').length")) === 4, '4 drop-felter');
    check((await evaluate("return document.querySelectorAll('.tray').length")) === 4, 'brikker pr. hul (4 bakker)');
    check((await evaluate("return document.querySelectorAll('.chip').length")) === 16, 'brikkerne kommer fra options (4 × 4)');
    await evaluate(`
      const dt = new DataTransfer(); dt.setData('text/plain', JSON.stringify({ gap: '1', value: '7' }));
      document.querySelector('[data-drop="2"]').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));`);
    await sleep(30);
    check(await evaluate("return document.querySelector('[data-msg]').textContent.includes('hul 1')"), 'brik til forkert hul afvises');
    await evaluate(`
      const dt = new DataTransfer(); dt.setData('text/plain', JSON.stringify({ gap: '1', value: '7' }));
      document.querySelector('[data-drop="1"]').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));`);
    await sleep(30);
    await shot('fill-drag-partial');
    check((await evaluate("return document.querySelector('[data-drop=\"1\"]').textContent")) === '7', 'drop placerer brikken');
    await evaluate(`
      for (const [gap, val] of [['2','0b01000010'],['3','0b00000011'],['4','124']])
        document.querySelector('.chip[data-chip-gap="' + gap + '"][data-value="' + val + '"]').click();
      document.querySelector('[data-act=check]').click();`);
    await sleep(50);
    check(await evaluate("return document.querySelector('.result-banner.ok') !== null"), 'alle huller rigtige via træk/klik');
    check((await evaluate("return APP.store.get('fillMode')")) === 'drag', 'valgt tilstand huskes');

    console.log('Fejlliste');
    await go('#/fejl');
    check(await evaluate(`return document.body.innerText.includes(${JSON.stringify(q1)})`), 'fejl vises i listen');
    await evaluate("document.querySelector('[data-act=all]').click();");
    await sleep(100);
    check((await evaluate('return location.hash')).startsWith('#/ov/mistakes-'), '"Øv alle fejl" starter en runde');
    // answer every question in the round correctly
    await evaluate(`
      const s = Object.values(APP.practice.sessions).find(x => x.key.startsWith('mistakes-'));
      const box = document.querySelector('[data-practice]');
      for (let i = 0; i < s.ids.length; i++) {
        const q = APP.content.questionById[s.ids[i]];
        if (q.type === 'mcq') document.querySelector('[data-opt=' + JSON.stringify(q.answer) + ']').click();
        else {
          if (!document.querySelector('.gap-input')) document.querySelector('[data-mode=type]').click();
          document.querySelectorAll('.gap-input').forEach(inp => { const g = q.gaps.find(x => String(x.id) === inp.dataset.gap); inp.value = g.accept[0]; inp.dispatchEvent(new Event('input')); });
          document.querySelector('[data-act=check]').click();
        }
        document.querySelector('[data-act=next]').click();
      }`);
    await sleep(50);
    check(await evaluate("return document.body.innerText.includes('Resultat')"), 'resultatside efter runden');
    const remaining = await evaluate("return APP.store.mistakeIds()");
    check(remaining.length === 0, 'rigtige svar fjerner spørgsmålene fra fejllisten', remaining);

    console.log('Alle 249 spørgsmål renderes');
    const all = await evaluate(`
      const ids = Object.keys(APP.content.questionById);
      APP.practice.createSession('all', { title: 'Alle', ids, href: '#/ov/all' });
      location.hash = '#/ov/all';
      await new Promise(r => setTimeout(r, 100));
      const s = APP.practice.sessions.all;
      const problems = [];
      for (let i = 0; i < ids.length; i++) {
        s.index = i; APP.practice.render(document.querySelector('[data-practice]'), s);
        const q = APP.content.questionById[ids[i]];
        const pre = document.querySelector('pre.code');
        if (q.type === 'mcq') {
          if (document.querySelectorAll('[data-opt]').length !== q.options.length) problems.push(q.id + ': antal options');
          if (q.code && (!pre || pre.textContent !== q.code)) problems.push(q.id + ': kode ikke 1:1');
          if (!q.code && pre) problems.push(q.id + ': uventet kodeblok');
          document.querySelector('[data-opt]').click();
          if (document.querySelectorAll('.why').length !== q.options.length) problems.push(q.id + ': why mangler');
        } else {
          const n = document.querySelectorAll('.gap-input, .gap-drop').length;
          if (n !== q.gaps.length) problems.push(q.id + ': antal huller');
          const stripped = pre.textContent;
          if (!stripped || stripped.includes('{{')) problems.push(q.id + ': pladsholder ikke erstattet');
        }
      }
      return { n: ids.length, problems };`);
    check(all.n === 249 && all.problems.length === 0, `249 spørgsmål OK (kode 1:1, why for alle options)`, all.problems.slice(0, 10));

    console.log('Lommeregnere');
    const setField = (name, value) => `{ const e = document.querySelector('form').elements[${JSON.stringify(name)}]; e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('change', { bubbles: true })); }`;
    const resultText = "return document.querySelector('.results').innerText.replace(/\u00a0/g, ' ')";
    const flat = (x) => x.replace(/[\s\u00a0\u2009]/g, '');
    // Formler: values typed straight into the formula cards
    const fxRes = (id) => `return document.querySelector('[data-card=${id}] [data-res]').textContent.replace(/\\u00a0/g, ' ')`;
    const fxSet = (id, k, v) => `{ const e = document.querySelector('[data-card=${id}] [data-in=${k}]'); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }`;
    await go('#/lommeregner/normal');
    await sleep(150);
    check((await evaluate('return location.hash')) === '#/formler/normal', 'gammelt link #/lommeregner/normal åbner formlen');
    check((await evaluate("return document.querySelectorAll('.fx-card').length")) >= 15 && (await evaluate("return document.querySelectorAll('.fx-card input[data-in]').length")) > 20, 'Formler: kort med inputfelter i formlerne');
    check((await evaluate(fxRes('normal'))) === '6' && (await evaluate("return document.querySelector('[data-card=normal] [data-in=N] option[value=auto]').textContent")) === 'auto → 64', 'Normal: 1 ms, auto prescaler → N = 64, x = 6');
    await shotEach('fx-normal', '[data-card=normal]');
    await evaluate("{ const s = document.querySelector('[data-card=normal] [data-timer]'); s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); }");
    await evaluate(fxSet('normal', 'N', '256') + fxSet('normal', 'T', '0,5 s'));
    check((await evaluate(fxRes('normal'))) === '34286' && (await evaluate("return document.querySelector('[data-card=normal] [data-max]').textContent")) === '65535', 'Normal: 0,5 s, Timer 1, N=256 → 34286 (MAX følger timeren)');
    check((await evaluate("return document.querySelector('[data-card=normal] .fx-out').textContent.replace(/[\\s\\u00a0\\u2009]/g, '')")).includes(flat('65535 + 1 − 500 ms · 16 000 000 Hz')) && (await evaluate("return document.querySelector('[data-card=normal] .fx-out').textContent")).includes('34286'), 'Normal: mellemregning med tallene sat ind');
    check((await evaluate(fxRes('ctc-pin'))) === '124', 'CTC: 1 kHz på ben → 124');
    await evaluate("document.querySelector('[data-card=ctc-pin] [data-pick=f]').click();");
    check((await evaluate("return document.querySelector('[data-card=ctc-pin] [data-in=ocr]').value")) === '124' && (await evaluate(fxRes('ctc-pin'))) === '1 kHz', 'CTC: klik på f_OC finder frekvensen, OCR = 124 bliver input');
    await evaluate("document.querySelector('[data-card=ctc-pin] input[type=radio][value=ocr]').click();");
    check((await evaluate(fxRes('ctc-pin'))) === '124', 'CTC: Find-kolonnen skifter tilbage');
    check(await evaluate("return document.querySelector('[data-card=ctc-pin] details svg') !== null && document.querySelector('[data-card=ctc-pin]').textContent.includes('OCR0A')"), 'CTC: graf og C-kode');
    check((await evaluate(fxRes('pwm-fast'))).includes('976,56'), 'PWM: 976,56 Hz');
    check((await evaluate(fxRes('ubrr'))) === '103', 'UART: 9600 @ 16 MHz → 103');
    check((await evaluate(fxRes('adc-clock'))) === '125 kHz' && (await evaluate(fxRes('adc-conv'))) === '104 µs', 'ADC: 125 kHz og 104 µs');
    await evaluate("{ const e = document.getElementById('fx-search'); e.value = 'baud'; e.dispatchEvent(new Event('input')); }");
    check(await evaluate("const v = [...document.querySelectorAll('[data-card]')].filter(e => !e.hidden).map(e => e.dataset.card); return v.includes('ubrr') && !v.includes('normal')"), 'Formler: søgning "baud" viser kun UART');
    await shot('formler-search');
    await evaluate("{ const e = document.getElementById('fx-search'); e.value = ''; e.dispatchEvent(new Event('input')); } document.querySelector('.fx-chips [data-topic=adc]').click();");
    check(await evaluate("return [...document.querySelectorAll('[data-card]')].filter(e => !e.hidden).every(e => APP.formulaView && MSYS.formulas.BY_ID[e.dataset.card].topic === 'adc')"), 'Formler: emne-knap ADC');
    await evaluate("document.querySelector('.fx-chips [data-topic=\"\"]').click();");
    await go('#/formler/ctc-pin');
    await shotEach('formula', '[data-card=ctc-pin]');
    await go('#/lommeregner/cykler');
    await evaluate("document.querySelector('[data-preset=s105]').click();");
    await sleep(50);
    check((await evaluate(resultText)).replace(/\s/g, '').includes('154005'), 'Cyklustæller: preset s. 105 → 154005');
    await go('#/lommeregner/tal');
    await sleep(150);
    check((await evaluate('return location.hash')) === '#/lommeregner/programmer' && !(await evaluate("return document.getElementById('sidebar').innerText.includes('Talsystemer (bin')")), 'Talsystemer er fjernet; gammelt link åbner programmør-lommeregneren');
    await go('#/lommeregner/registre');
    check((await evaluate(resultText)).includes('TCCR1B = (1<<WGM12)|(1<<CS11)|(1<<CS10);'), 'Register-hjælper: SPEC-eksemplet');
    await evaluate("document.querySelector('.calc-switch a[href=\"#/lommeregner/aflaes\"]').click();");
    await sleep(150);
    const rrRow = (k) => "[...document.querySelectorAll('.rr-sum tr')].find(r => r.firstChild.textContent === '" + k + "').lastChild.textContent";
    await evaluate("const i = document.getElementById('rr-TCCR1B'); i.value = 'TCCR1B = 0b00001011;'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-reg=TCCR1A][data-bit=\"6\"]').click();");
    check(await evaluate("return " + rrRow('Mode') + ".startsWith('4: CTC') && " + rrRow('Prescaler') + " === '64' && " + rrRow('Benet OC1A') + ".startsWith('01') && document.getElementById('rr-TCCR1A').value === '0b01000000'"), 'Aflæs register: timer 1, bits klikket og kodelinje sat ind');
    await shotView('aflaes-timer');
    await evaluate("const s = document.getElementById('rr-group'); s.value = 'adc'; s.dispatchEvent(new Event('change', { bubbles: true })); const i = document.getElementById('rr-ADMUX'); i.value = '0b01100101'; i.dispatchEvent(new Event('input', { bubbles: true }));");
    check(await evaluate("return " + rrRow('Kanal') + ".startsWith('ADC5') && " + rrRow('Justering') + ".startsWith('venstre') && !/undefined/.test(document.querySelector('.custom-calc').textContent)"), 'Aflæs register: ADMUX');
    await evaluate("const i = document.getElementById('rr-ADMUX'); i.value = '0b01'; i.value = 'xyz'; i.dispatchEvent(new Event('input', { bubbles: true }));");
    check(await evaluate("return document.querySelector('[data-regbox=ADMUX] [data-err]').textContent.includes('8 bit')"), 'Aflæs register: forkert indtastning giver en besked');
    await shotEach('aflaes-adc', '.custom-calc');
    await go('#/lommeregner/timerkode');
    const dec = await evaluate(resultText);
    check(dec.includes('CTC') && dec.includes('2 kHz') && dec.includes('1 kHz'), 'Læs timerkode: L14-eksemplet');
    await evaluate("document.querySelector('[data-preset=s391]').click();");
    await sleep(50);
    const s391 = await evaluate(resultText);
    await shot('decode-s391');
    check(s391.includes('Phase Correct') && s391.includes('1023') && s391.includes('N·2·TOP'), 'Læs timerkode: slide 391 + databog-note');
    await evaluate(setField('tccrA', 'hej'));
    check((await evaluate(resultText)).includes('Ugyldig'), 'ugyldig input giver dansk fejlbesked');

    console.log('Programmør-lommeregner');
    await go('#/lommeregner/programmer');
    const pcKey = (lab) => `[...document.querySelectorAll('.pc-key')].find(b => b.textContent === ${JSON.stringify(lab)}).click();`;
    await evaluate(pcKey('Ryd') + "document.querySelector('[data-bits=\"8\"]').click(); document.querySelector('[data-base=hex]').click();");
    await evaluate(['F', '0', '+', '2', '0', '='].map(pcKey).join(''));
    check((await evaluate("return document.querySelector('.pc-entry').textContent")) === '10', 'F0 + 20 = 10 i 8 bit');
    check(await evaluate("return document.querySelector('.pc-hist').innerText.includes('C = 1')"), 'mente vises som C = 1 i udregningen');
    check(await evaluate("return document.querySelector('[data-base=bin] .pc-val').textContent === '0001 0000' && document.querySelector('.pc-bit.on[data-bit=\"4\"]') !== null"), 'binær række og bit-række følger med');
    check(await evaluate("return [...document.querySelectorAll('.pc-key')].find(b => b.textContent === 'A').disabled === false"), 'A er aktiv i hex');
    await evaluate("document.querySelector('[data-base=dec]').click();");
    check(await evaluate("return [...document.querySelectorAll('.pc-key')].find(b => b.textContent === 'A').disabled === true"), 'A er slået fra i decimal');
    await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: '7', bubbles: true })); document.dispatchEvent(new KeyboardEvent('keydown', { key: '*', bubbles: true })); document.dispatchEvent(new KeyboardEvent('keydown', { key: '3', bubbles: true })); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));");
    check((await evaluate("return document.querySelector('.pc-entry').textContent")) === '21', 'tastatur: 7 * 3 Enter = 21');
    await evaluate("document.querySelector('.pc-bit[data-bit=\"7\"]').click();");
    check(await evaluate("return document.querySelector('[data-base=dec]').innerText.includes('149') && document.querySelector('[data-base=dec]').innerText.includes('−107')"), 'bit 7 til: 149 unsigned / −107 signed');
    check(await evaluate("return document.querySelector('.pc-rows').innerText.includes('BCD') && document.querySelector('[data-base=gray]') !== null && document.querySelector('[data-base=oct]') !== null"), 'BCD, Gray og oktal vises');
    await evaluate("document.querySelector('[data-bits=\"32\"]').click();");
    check((await evaluate("return document.querySelectorAll('main .pc-bit').length")) === 32, '32 bit: 32 bit-knapper');
    await shot('programmer');
    await evaluate("document.querySelector('[data-bits=\"8\"]').click();");

    console.log('Træning');
    const typeAnswer = `
      const toInput = (f) => {
        const v = f.expected;
        if (f.type === 'bin') return '0b' + v.toString(2);
        if (f.type === 'hex') return '0x' + v.toString(16);
        if (f.type === 'count') return v === Infinity ? 'uendelig' : String(v);
        if (f.type === 'quantity') return String(v / ({ ns: 1e-9, 'µs': 1e-6, ms: 1e-3, s: 1, Hz: 1, kHz: 1e3, MHz: 1e6 }[f.unit] || 1)).replace('.', ',');
        return String(v);
      };`;
    await go('#/traening');
    check((await evaluate("return document.querySelectorAll('.card').length")) >= 5, 'træningsoversigt viser opgavetyper');
    await go('#/traening/asm2');
    const ex = await evaluate("return { code: APP.training.current.asm2.ex.code, seed: APP.training.current.asm2.ex.seed }");
    await evaluate("const i = document.querySelector('[data-field]'); i.value = '1'; i.dispatchEvent(new Event('input')); document.querySelector('[data-act=check]').click();");
    await sleep(50);
    await shot('training-wrong');
    check(await evaluate("return document.querySelector('.result-banner.bad') !== null"), 'forkert svar markeres');
    check(await evaluate("return document.body.innerText.includes('Koden med cyklusser') && document.querySelectorAll('.steps li').length > 2"), 'cyklusser pr. linje og løsning trin for trin vises');
    check(await evaluate("return APP.store.trainingMistakes().length === 1"), 'forkert træningsopgave gemmes');
    await go('#/fejl');
    check(await evaluate("return document.body.innerText.includes('Træningsopgaver')"), 'fejllisten viser træningsopgaver');
    await evaluate("document.querySelector('a[href^=\"#/traening/asm2/\"]').click();");
    await sleep(100);
    check((await evaluate("return APP.training.current.asm2.ex.code")) === ex.code, 'genspil viser præcis samme opgave');
    await evaluate(typeAnswer + " const f = APP.training.current.asm2.ex.fields[0]; const i = document.querySelector('[data-field]'); i.value = toInput(f); i.dispatchEvent(new Event('input')); document.querySelector('[data-act=check]').click();");
    await sleep(50);
    check(await evaluate("return document.querySelector('.result-banner.ok') !== null && APP.store.trainingMistakes().length === 0"), 'rigtigt svar fjerner den fra fejllisten');
    const allKinds = await evaluate(typeAnswer + `
      const problems = [];
      const kinds = APP.training.groups().flatMap(g => g.kinds.map(k => k.kind));
      for (const kind of kinds) {
        for (let seed = 1; seed <= 15; seed++) {
          // render directly: 200+ hash changes in a burst trip Chromium's navigation flood protection
          APP.training.drill(document.getElementById('main'), { kind, seed: String(seed) });
          for (let w = 0; w < 50 && !(APP.training.current[kind] && APP.training.current[kind].ex.seed === seed && document.querySelector('[data-act=check]')); w++) await new Promise(r => setTimeout(r, 10));
          if (!APP.training.current[kind]) { problems.push(kind + ' seed ' + seed + ': ikke vist: ' + document.getElementById('main').innerText.slice(0, 120)); continue; }
          const ex = APP.training.current[kind].ex;
          document.querySelectorAll('[data-field]').forEach(inp => {
            const f = ex.fields.find(x => x.id === inp.dataset.field);
            inp.value = toInput(f); inp.dispatchEvent(new Event('input'));
          });
          const btn = document.querySelector('[data-act=check]');
          if (!btn) { problems.push(kind + ' seed ' + seed + ': ' + document.getElementById('main').innerText.slice(0, 160)); continue; }
          btn.click();
          if (!document.querySelector('.result-banner.ok')) problems.push(kind + ' seed ' + seed + ': ' + (document.querySelector('[data-msg]') || {}).textContent);
        }
      }
      return { kinds: kinds.length, problems };`);
    check(allKinds.problems.length === 0, `alle ${allKinds.kinds} opgavetyper: det rigtige svar godkendes (15 opgaver hver)`, allKinds.problems.slice(0, 5));
    check(allKinds.kinds >= 7 && (await evaluate("return APP.training.groups().some(g => g.title.startsWith('Timere') && g.kinds.length === 7)")), 'træning: gruppen "Timere: antal trin først" med 7 opgavetyper');
    for (const [kind, seed] of [['tnorm', '5'], ['tctcback', '3']]) {
      await evaluate(`APP.training.drill(document.getElementById('main'), { kind: '${kind}', seed: '${seed}' }); const i = document.querySelector('[data-field]'); i.value = '1'; i.dispatchEvent(new Event('input')); document.querySelector('[data-act=check]').click();`);
      await sleep(50);
      await shot('timer-drill-' + kind);
    }
    check(await evaluate("return document.querySelector('.result-banner.bad') !== null && [...document.querySelectorAll('.steps li')].some(li => li.textContent.includes('antal trin'))"), 'timer-opgave: løsningen viser "antal trin"-metoden');
    await evaluate("APP.store.trainingMistakes().forEach(m => APP.store.recordTraining(m.kind, m.seed, true)); APP.refreshChrome();");
    await evaluate(typeAnswer + " APP.training.drill(document.getElementById('main'), { kind: 'stack3', seed: '7' }); const ex = APP.training.current.stack3.ex; document.querySelectorAll('[data-field]').forEach(inp => { inp.value = toInput(ex.fields.find(x => x.id === inp.dataset.field)); inp.dispatchEvent(new Event('input')); }); document.querySelector('[data-act=check]').click();");
    await sleep(50);
    await shot('stack-drill');
    check(await evaluate("return document.querySelector('.stack-fig .is-sp') !== null"), 'stack-opgave: løsningen viser billede af stacken med SP');
    await evaluate("document.querySelector('[data-act=visualise]').click();");
    await sleep(150);
    check(await evaluate("return location.hash === '#/simulering/stak' && document.getElementById('sv-intro').textContent.includes('træningsopgave')"), 'stack-opgave: koden kan åbnes i visualiseren');

    console.log('Reference (REF)');
    await go('#/');
    check((await evaluate("return document.querySelectorAll('.card').length")) === 16, '16 lektionskort (inkl. REF)');
    await go('#/lektion/REF/noter');
    check(await evaluate("return document.querySelector('h1').textContent.includes('Reference: timere og ekstra noter')"), 'REF-lektion med titel fra manifest');
    check(await evaluate("const b = document.querySelector('.callout.warn.error-list'); return !!b && b.innerText.includes('Kendte fejl') && b.innerText.includes('PE3, PE4, PE5')"), 'fejllisten vises som advarselsboks');
    check(await evaluate("return document.querySelectorAll('article.md').length === 2"), 'begge REF-noter vises');
    await evaluate("APP.practice.createSession('ref6', { title: 'T', ids: ['REF-06'], href: '#/ov/ref6' });");
    await go('#/ov/ref6');
    check(await evaluate("return document.querySelector('.button-help') === null"), 'knap-hjælpetekst skjult før svar');
    await evaluate("document.querySelector('[data-opt=A]').click();");
    await sleep(30);
    check(await evaluate("return !!document.querySelector('.button-help') && document.querySelector('.button-help').innerText.includes('SW0–SW7 (PORTA)')"), 'knap-hjælpetekst vises efter svar');
    await go('#/lektion/REF/ovelser');
    check(await evaluate("return document.body.innerText.includes('Spørgsmål 1 af 24')"), 'REF har 24 øvelser');
    await go('#/formler');
    check(await evaluate("return document.querySelector('[data-card=duty-inv] .fx-head').textContent.includes('inverterende (COM = 11)') && document.querySelector('[data-card=duty-non] .fx-head').textContent.includes('ikke-inverterende (COM = 10)')"), 'PWM: formler for ikke-inverterende og inverterende');
    await evaluate("document.querySelector('[data-card=duty-inv] [data-pick=D]').click();");
    await evaluate("{ const e = document.querySelector('[data-card=duty-inv] [data-in=ocr]'); e.value = '64'; e.dispatchEvent(new Event('input', { bubbles: true })); }");
    check((await evaluate("return document.querySelector('[data-card=duty-inv] [data-res]').textContent")).includes('74,9'), 'PWM: inverterende giver 1 − 64/255 = 74,9 %');
    const pc = await evaluate("return document.querySelector('[data-card=pwm-phase]').textContent.replace(/\u00a0/g, ' ')");
    check(pc.includes('488,28') && pc.includes('490,2') && pc.includes('timer-note'), 'Phase Correct: begge formler vises (488,28 og 490,2 Hz)');

    console.log('Lommeregner-popup');
    await go('#/opslag');
    check(await evaluate("return document.getElementById('calc-fab').classList.contains('hidden')"), 'ingen lommeregner-knap uden for opgaver');
    await go('#/traening/ctimer');
    check(await evaluate("return !document.getElementById('calc-fab').classList.contains('hidden')"), 'lommeregner-knap på træningsopgave');
    await evaluate("document.getElementById('calc-fab').click();");
    check(await evaluate("return !document.getElementById('calc-panel').classList.contains('hidden') && document.querySelector('#calc-panel .pc-keys') !== null && document.querySelector('main .q-text') !== null"), 'knappen åbner panelet med programmør-lommeregneren; opgaven er stadig der');
    await evaluate("const k = (l) => [...document.querySelectorAll('#calc-panel .pc-key')].find(b => b.textContent === l).click(); k('Ryd'); document.querySelector('#calc-panel [data-base=dec]').click(); k('1'); k('2'); k('×'); k('3'); k('=');");
    check((await evaluate("return document.querySelector('#calc-panel .pc-entry').textContent")) === '36', 'popup: 12 × 3 = 36');
    await evaluate("document.querySelector('#calc-panel [data-tab=fx]').click(); const s = document.querySelector('#calc-panel .cp-search'); s.value = 'baud'; s.dispatchEvent(new Event('input')); document.querySelector('#calc-panel [data-f=ubrr]').click();");
    check((await evaluate("return document.querySelector('#calc-panel [data-card=ubrr] [data-res]').textContent")) === '103', 'popup: Formler-fanen, søg "baud" → UBRR = 103');
    await shot('popup');
    await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));");
    check(await evaluate("return document.getElementById('calc-panel').classList.contains('hidden') && !document.getElementById('calc-fab').classList.contains('hidden')"), 'Esc lukker panelet');
    await go('#/opslag');

    console.log('Opslag');
    await go('#/opslag');
    check((await evaluate("return document.querySelectorAll('.ref-section').length")) === 20, 'opslag har 20 sektioner (9 fra reference-tabellen, + registre, bitnavne og forkortelser)');
    await evaluate("const s = document.getElementById('ref-search'); s.value = 'brne'; s.dispatchEvent(new Event('input'));");
    const visible = await evaluate("return [...document.querySelectorAll('tr[data-search]')].filter(tr => !tr.classList.contains('hidden')).map(tr => tr.textContent)");
    check(visible.length >= 1 && visible.every((t) => /BRNE/i.test(t)), 'søgning filtrerer rækker', visible);
    const shownHeads = await evaluate("return [...document.querySelectorAll('.ref-section h2, .ref-group h3')].filter(h => h.offsetParent !== null).map(h => h.textContent)");
    check(shownHeads.includes('Hop, kald og løkker') && !shownHeads.includes('Dataflytning') && !shownHeads.some((h) => /C-typer|SREG/.test(h)),'søgning skjuler sektioner og grupper uden match', shownHeads);
    check(/matcher/.test(await evaluate("return document.getElementById('ref-count').textContent")), 'søgning viser antal træffere');
    await evaluate("const s = document.getElementById('ref-search'); s.value = ''; s.dispatchEvent(new Event('input'));");
    check((await evaluate("return [...document.querySelectorAll('.ref-section')].filter(s => s.offsetParent !== null).length")) === 20, 'tom søgning viser alle sektioner igen');

    console.log('Figurer i noterne');
    const FIG_EXPECT = { 'L03-04': 1, 'L05-06': 2, ASM: 2, L07: 2, L08: 1, L13: 1, L14: 1, L15: 1, L16: 1, 'L17-18': 1, L19: 2 };
    const figProblems = [];
    for (const [id, n] of Object.entries(FIG_EXPECT)) {
      await go(`#/lektion/${id}/noter`);
      const got = await evaluate("return [...document.querySelectorAll('.note-fig')].map(f => ({ svg: !!f.querySelector('svg, .stack-fig'), w: f.getBoundingClientRect().width, nan: /NaN|undefined/.test(f.innerHTML) }))");
      if (got.length !== n || got.some((f) => !f.svg || f.w < 200 || f.nan)) figProblems.push(`${id}: ${JSON.stringify(got)}`);
      await shotEach(`fig-${id}`, '.note-fig');
    }
    check(figProblems.length === 0, 'figurer vises i noterne (11 lektioner, 15 figurer)', figProblems);
    await go('#/lektion/L08/noter');
    check(await evaluate("const t = document.getElementById('main').innerText; return t.includes('To adresser til samme register') && t.includes('0x10B') && t.includes('register R5') && t.includes('PORTB+0x20')"), 'L08: forklaring af IN/OUT vs LDS/STS (data space, +0x20-fælden)');
    await evaluate("const h = [...document.querySelectorAll('#main h2')].find(x => x.textContent.includes('IN/OUT vs LDS/STS')); h.id = 'e2e-l08-3'; h.scrollIntoView();");
    await shot('l08-section3');
    await go('#/lektion/L09/noter');
    check(await evaluate("const t = document.getElementById('main').innerText; return t.includes('Kig på én bit ad gangen') && t.includes('1011 1001') && t.includes('maske 1 -> vendt')"), 'L09: AND/OR/EOR forklaret bit for bit med eksempler');
    await evaluate("const h = [...document.querySelectorAll('#main h2')].find(x => x.textContent.includes('Logik og bit')); h.scrollIntoView();");
    await shot('l09-logic');
    await go('#/lektion/L10/noter');
    check(await evaluate("const row = [...document.querySelectorAll('#main td')].find(td => td.textContent === 'OR').parentElement; const c = [...row.cells].map(td => td.textContent); return c.length === 3 && c[0] === '|' && c[2] === '0b11101111 | 0b00000001 = 0b11101111' && !document.getElementById('main').textContent.includes('\\\\|')"), 'L10 §6: OR-rækken viser | (ikke \\|) i tre kolonner');
    await evaluate("const td = [...document.querySelectorAll('#main td')].find(td => td.textContent === 'OR'); td.closest('table').scrollIntoView();");
    await shot('l10-operators');
    // Book/Quizlet review additions (mazidi-gennemgang.md items 2–7)
    for (const [l, needles, label] of [
      ['L07', ['returadresse **0x0102**'.replace(/\*/g, ''), '−2048…+2047'], 'L07: returadresse CALL +2 / RCALL +1'],
      ['L08', ['SBRC/SBRS', 'SBRS R17,5'], 'L08: SBRC/SBRS med LDS UCSR0A'],
      ['L09', ['Signed eller unsigned branch', 'BRGE', 'S = N ⊕ V = 1'], 'L09 §7: signed/unsigned branches'],
      ['L14', ['Vent på match uden interrupt', 'TIFR0  = 1<<OCF0A'], 'L14: OCF0A-polling'],
      ['L14', ['regn antal trin først', 'Toggle eller ej?', '30,5 Hz'], 'L14: quiz-metode (antal trin først)'],
      ['L15', ['regn antal trin først', '976,6 Hz', '1953 Hz'], 'L15: quiz-metode (antal trin først)'],
      ['L16', ['ISR i assembly', 'OVF0addr', 'RETI                ; IKKE RET'], 'L16: ISR i assembly med vektortabel'],
      ['L17-18', ['U2X: dobbelt hastighed', '117 647', 'Samme venten i assembly'], 'L17-18: U2X og SBRS-venten'],
    ]) {
      await go(`#/lektion/${l}/noter`);
      check(await evaluate(`const t = document.getElementById('main').textContent; return ${JSON.stringify(needles)}.every(n => t.includes(n))`), label);
    }
    await evaluate("const h = [...document.querySelectorAll('#main h2')].find(x => x.textContent.includes('U2X')) || [...document.querySelectorAll('#main strong')].find(x => x.textContent.includes('U2X')); h.scrollIntoView();");
    await shot('l17-u2x');
    check(await evaluate("const i = document.querySelector('.brand img.brand-logo'); const f = document.querySelector('link[rel=icon]'); return !!i && i.complete && i.naturalWidth === 64 && !!f && f.getAttribute('href') === 'img/favicon-32.png'"), 'Logo i topbaren og favicon');
    await evaluate("window.scrollTo(0, 0)");
    await shot('logo-topbar');
    // narrow window (or zoomed in): the menu wraps instead of getting a scrollbar
    await send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 700, deviceScaleFactor: 1, mobile: false });
    await go('#/opslag');
    await sleep(150);
    check(await evaluate("const nav = document.querySelector('.topnav'); const bar = document.querySelector('.topbar'); const links = [...document.querySelectorAll('.topnav a, .topbar .tbtn')]; const sb = document.querySelector('.sidebar'); return nav.scrollWidth <= nav.clientWidth + 1 && links.every(l => { const r = l.getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= bar.getBoundingClientRect().bottom + 1; }) && bar.offsetHeight > 52 && getComputedStyle(sb).top === bar.offsetHeight + 'px' && document.documentElement.scrollWidth <= document.documentElement.clientWidth && new Set([...document.querySelectorAll('.topbar-tools .tbtn')].map(b => Math.round(b.getBoundingClientRect().top))).size === 1"), 'Smal skærm: topmenuen bryder over på to linjer, ingen scrollbar (heller ikke på siden), sidemenuen under den');
    await shotView('topbar-narrow');
    // about 1280 px (a laptop at 150 % Windows scaling, 100 % zoom): icons only, the menu stays on one line
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 700, deviceScaleFactor: 1, mobile: false });
    await sleep(200);
    check(await evaluate("const bar = document.querySelector('.topbar'); const tops = [...document.querySelectorAll('.topnav a, .topbar-tools .tbtn')].map(b => Math.round(b.getBoundingClientRect().top)); return bar.classList.contains('compact') && new Set(tops).size === 1 && bar.offsetHeight <= 54"), '1280 px: menuen på én linje, knapperne kun som ikoner');
    await shotView('topbar-1280');
    await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 700, deviceScaleFactor: 1, mobile: false });
    await sleep(150);
    check(await evaluate("const bar = document.querySelector('.topbar'); const tops = [...document.querySelectorAll('.topnav a, .topbar-tools .tbtn')].map(b => Math.round(b.getBoundingClientRect().top)); return bar.offsetHeight <= 54 && new Set(tops).size === 1 && !bar.classList.contains('compact') && document.getElementById('theme-btn').innerText.includes('tema')"), 'Bred skærm: hele topbjælken på én linje med tekst på knapperne');
    await shotView('topbar-wide');
    await send('Emulation.clearDeviceMetricsOverride', {});
    await sleep(150);
    await go('#/formler/duty-non');
    check(await evaluate("const c = document.querySelector('[data-card=duty-non]'); const before = c.textContent.includes('1023'); const s = c.querySelector('[data-timer]'); s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); return !before && document.querySelector('[data-card=duty-non]').textContent.includes('10 bit = 1023')"), 'Formler: TOP-teksten viser 255, 511 og 1023, når en 16-bit timer vælges');
    await shotEach('duty-top', '[data-card=duty-non]');
    console.log('Prøveeksamen');
    await go('#/eksamen');
    check(await evaluate("return document.querySelector('#exam-start') !== null && document.querySelector('[data-nav=exam]') !== null"), 'Prøveeksamen: oversigt med startknap og punkt i topmenuen');
    await go('#/eksamen/4242');
    check(await evaluate("return document.querySelectorAll('.exam-q').length === 22 && document.querySelectorAll('.exam-q button.opt').length === 88"), 'Prøveeksamen: 22 spørgsmål med 4 svarmuligheder');
    await evaluate("const st = APP.examView.runs['f23/4242/slut']; st.exam.questions.forEach((q, i) => { const k = i === 0 ? q.options.findIndex(o => !o.ok) : q.options.findIndex(o => o.ok); document.querySelector('#q-' + q.n + ' button.opt[data-i=\"' + k + '\"]').click(); });");
    check(await evaluate("return document.getElementById('exam-count').textContent === '22' && document.querySelectorAll('.exam-nav a.done').length === 22"), 'Prøveeksamen: valg registreres (22 af 22 besvaret)');
    await shot('exam-answering');
    await evaluate("document.getElementById('exam-submit').click();");
    await sleep(100);
    check(await evaluate("return document.querySelector('.exam-score').textContent.includes('204 / 214') && document.querySelectorAll('.exam-q.is-bad').length === 1 && document.querySelector('#q-1 .why.wrong') !== null"), 'Prøveeksamen: aflevering giver 204/214 (ét forkert svar med forklaring)');
    check(await evaluate("return (APP.store.get('examResults') || [])[0].score === 204"), 'Prøveeksamen: resultatet gemmes');
    await shot('exam-result');
    await shotEach('exam-q', '#q-1, #q-6, #q-16');
    await go('#/eksamen');
    check(await evaluate("return document.querySelectorAll('input[name=set]').length === 7 + Object.values(TRAIN.exam.SETS).filter(s => s.local).length && document.querySelectorAll('input[name=mode]').length === 2 && document.body.innerText.includes('216 point')"), 'Prøveeksamen: valg af sæt (F23, 2026, tre genererede, to blandede) og svar (efter aflevering / med det samme)');
    // old exams in lokal/ (only on some computers)
    const localIds = await evaluate("return Object.values(TRAIN.exam.SETS).filter(s => s.local).map(s => s.id)");
    if (localIds.length) {
      await shotEach('lokal-valg', '#exam-local');
      for (const id of localIds) {
        await go('#/eksamen/' + id + '/77/slut');
        await evaluate("const st = APP.examView.runs['" + id + "/77/slut']; st.exam.questions.forEach((q, i) => { const k = q.options.findIndex(o => i === 0 ? !o.ok : o.ok); document.querySelector('#q-' + q.n + ' button.opt[data-i=\"' + k + '\"]').click(); }); document.getElementById('exam-submit').click();");
        await sleep(100);
        check(await evaluate("const ex = APP.examView.runs['" + id + "/77/slut'].exam; return document.querySelector('.exam-score').textContent.includes((ex.maxPoints - ex.questions[0].points) + ' / ' + ex.maxPoints) && document.querySelector('#q-1 .why.wrong') !== null && !/undefined/.test(document.getElementById('exam-qs').textContent)"), 'Lokalt sæt ' + id + ': ét forkert svar får forklaring, resten giver point');
        await shotEach('lokal-' + id, '#q-1, #q-5, #q-7, #q-13, #q-17');
      }
    } else check(await evaluate("return document.getElementById('exam-local') === null"), 'Uden mappen lokal/: ingen gruppe med tidligere opgaver');
    await go('#/eksamen/gen/3131/slut');
    check(await evaluate("return document.querySelectorAll('.exam-q').length === 22 && document.querySelector('h1').textContent.includes('Genererede')"), 'Prøveeksamen: sættet Genererede spørgsmål vises');
    await evaluate("const st = APP.examView.runs['gen/3131/slut']; st.exam.questions.forEach(q => { const k = q.options.findIndex(o => o.ok); document.querySelector('#q-' + q.n + ' button.opt[data-i=\"' + k + '\"]').click(); }); document.getElementById('exam-submit').click();");
    await sleep(100);
    check(await evaluate("const st = APP.examView.runs['gen/3131/slut']; return document.querySelector('.exam-score').textContent.includes(st.exam.maxPoints + ' / ' + st.exam.maxPoints)"), 'Genererede spørgsmål: alle rigtige giver fuldt point');
    await shotEach('gen-q', '#q-5, #q-14, #q-16, #q-17');
    console.log('Klikbare registernavne');
    check(await evaluate("const l = document.querySelector('#q-1 .reglink[data-reg=\"WGM02:00\"]'); if (!l) return false; l.scrollIntoView({ block: 'center' }); l.click(); const p = document.querySelector('.reg-pop'); return !!p && p.innerText.includes('TCCR0B') && p.querySelectorAll('table.bittable td.hl').length === 3 && p.innerText.includes('Fast PWM')"), 'Registernavn: WGM02:00 i løsningen åbner bittabel med WGM-bittene fremhævet');
    await shotView('reg-pop-wgm');
    check(await evaluate("return document.querySelectorAll('.exam-q button.opt .reglink').length === 0"), 'Registernavn: ikke klikbare inde i svarknapperne');
    await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));");
    check(await evaluate("return document.querySelector('.reg-pop') === null"), 'Registernavn: Esc lukker vinduet');
    await evaluate("const l = document.querySelector('#q-1 .reglink[data-reg=\"WGM02:00\"]'); l.scrollIntoView({ block: 'center' }); l.click(); [...document.querySelectorAll('.reg-pop-links a')].find(a => a.getAttribute('href') === '#/lektion/L15/noter/3').click();");
    await sleep(250);
    check(await evaluate("const h = [...document.querySelectorAll('#main h2')].find(x => x.textContent.startsWith('3.')); const r = h.getBoundingClientRect(); return location.hash === '#/lektion/L15/noter/3' && r.top >= 0 && r.top < 200 && document.querySelector('.reg-pop') === null"), 'Registernavn: link fra vinduet åbner L15 ved §3');
    await shot('reg-l15-sec3');
    await go('#/lektion/L13/noter');
    check(await evaluate("return document.querySelectorAll('#main .reglink').length > 20 && document.querySelectorAll('#main table.bittable .reglink').length === 0 && !!document.querySelector('#main .reglink[data-reg=TCCR0B]')"), 'Registernavn: noterne har klikbare navne (ikke inde i bittabellerne)');
    await go('#/opslag');
    check(await evaluate("return !!document.querySelector('#ref-timerbits a[href=\"#/opslag/timer-bits\"]')"), 'Opslag: link til Timer-bits');
    await go('#/opslag/timer-bits');
    check(await evaluate("return document.querySelector('h1').textContent.includes('Timer-bits') && document.querySelectorAll('#main table.bittable').length >= 8 && document.body.innerText.includes('Fast PWM') && document.body.innerText.includes('/1024')"), 'Opslag → Timer-bits: alle timer-tabeller på én side');
    await shot('timer-bits');
    await go('#/simulering/ctc');
    await evaluate("const l = document.querySelector('#sim-code .reglink[data-reg=TCCR0B]') || document.querySelector('#sim-regs .reglink'); l.scrollIntoView({ block: 'center' }); l.click();");
    check(await evaluate("const p = document.querySelector('.reg-pop'); return !!p && p.querySelectorAll('table.bittable').length >= 1"), 'Registernavn: virker også i simulatoren');
    await evaluate("document.body.click();");
    await go('#/eksamen/gen2/5151/slut');
    check(await evaluate("return document.querySelectorAll('.exam-q').length === 22 && document.querySelector('h1').textContent.includes('Genererede spørgsmål 2')"), 'Prøveeksamen: sættet Genererede spørgsmål 2 vises');
    await evaluate("const st = APP.examView.runs['gen2/5151/slut']; st.exam.questions.forEach(q => { const k = q.options.findIndex(o => o.ok); document.querySelector('#q-' + q.n + ' button.opt[data-i=\"' + k + '\"]').click(); }); document.getElementById('exam-submit').click();");
    await sleep(100);
    check(await evaluate("const st = APP.examView.runs['gen2/5151/slut']; return document.querySelector('.exam-score').textContent.includes(st.exam.maxPoints + ' / ' + st.exam.maxPoints)"), 'Genererede spørgsmål 2: alle rigtige giver fuldt point');
    await shotEach('gen2-q', '#q-3, #q-12, #q-16, #q-20');
    await go('#/eksamen/t26/6161/slut');
    await evaluate("document.getElementById('exam-pause').click();");
    const tPause = await evaluate("return document.getElementById('exam-time').textContent");
    await sleep(2200);
    check(await evaluate("return document.getElementById('exam-time').textContent === '" + tPause + "' && document.getElementById('exam-qs').offsetParent === null && !!document.querySelector('.exam-paused') && document.getElementById('exam-pause').textContent.includes('Fortsæt')"), 'Prøveeksamen: Pause stopper tiden og skjuler spørgsmålene');
    await shotView('exam-paused');
    await evaluate("document.getElementById('exam-pause').click();");
    await sleep(1300);
    check(await evaluate("const st = APP.examView.runs['t26/6161/slut']; return st.pausedAt === null && st.pausedMs >= 2000 && document.getElementById('exam-qs').offsetParent !== null && document.getElementById('exam-time').textContent !== '" + tPause + "' && document.getElementById('exam-pause').textContent.includes('Pause')"), 'Prøveeksamen: Fortsæt starter tiden igen uden pausetiden');
    await go('#/eksamen/gen3/6262/slut');
    check(await evaluate("return document.querySelectorAll('.exam-q').length === 22 && document.querySelector('h1').textContent.includes('Genererede spørgsmål 3')"), 'Prøveeksamen: sættet Genererede spørgsmål 3 vises');
    // question 1 wrong, question 2 unanswered, the rest right
    await evaluate("const st = APP.examView.runs['gen3/6262/slut']; st.exam.questions.forEach((q, i) => { if (i === 1) return; const k = q.options.findIndex(o => i === 0 ? !o.ok : o.ok); document.querySelector('#q-' + q.n + ' button.opt[data-i=\"' + k + '\"]').click(); }); window.__c = window.confirm; window.confirm = () => true; document.getElementById('exam-submit').click(); window.confirm = window.__c;");
    await sleep(100);
    await shotEach('gen3-q', '#q-1, #q-4, #q-6, #q-16');
    await go('#/eksamen');
    check(await evaluate("const a = document.getElementById('exam-history'); return !!a && /tidligere forsøg \\(\\d+\\)/.test(a.textContent)"), 'Prøveeksamen: knap til svar på tidligere forsøg');
    await shot('exam-menu');
    await evaluate("document.getElementById('exam-history').click();");
    await sleep(200);
    check(await evaluate("return document.querySelectorAll('[data-review]').length === APP.store.get('examResults').length && document.querySelectorAll('[data-retake]').length > 0"), 'Tidligere forsøg: liste med \"Se svar\" og \"Tag samme sæt igen\"');
    await shot('exam-history');
    // forget the running sets, so the answers must come from the saved attempt
    await evaluate("Object.keys(APP.examView.runs).forEach(k => delete APP.examView.runs[k]); document.querySelector('[data-review]').click();");
    await sleep(200);
    check(await evaluate("const r = APP.store.get('examResults')[0]; const q = document.querySelector('#q-1'); return document.querySelector('.exam-score').textContent.includes(r.score + ' / ' + r.max) && document.querySelectorAll('.exam-q.is-ok').length === 20 && !!q.querySelector('.exam-answers .mine') && !!q.querySelector('.exam-answers .right') && !!q.querySelector('.why.wrong') && q.querySelector('button.opt.wrong').dataset.i === String(r.answers[q.querySelector('button.opt').dataset.q]) && document.querySelector('#q-2 .result-banner').textContent.includes('Ikke besvaret') && !document.querySelector('.exam-note')"), 'Se svar: dit svar, det rigtige svar og begrundelsen hentes fra det gemte forsøg');
    await shot('exam-review');
    await evaluate("document.querySelector('[data-show=forkerte]').click();");
    check(await evaluate("return [...document.querySelectorAll('.exam-q')].filter(x => x.offsetParent).length === 2"), 'Se svar: \"Vis kun forkerte\" viser de 2 forkerte');
    await shotView('exam-review-wrong');
    await evaluate("const r = APP.store.get('examResults'); APP.store.set('examResults', r.concat([{ seed: 11, at: 5, score: 100, max: 214, seconds: 600 }]));");
    await go('#/eksamen/svar/5');
    check(await evaluate("return document.querySelectorAll('.exam-q .exam-answers .right').length === 22 && document.querySelector('.exam-note').textContent.includes('før appen gemte') && document.querySelector('.exam-q .result-banner') === null && document.querySelector('.exam-score').textContent.includes('100 / 214')"), 'Se svar: gamle forsøg uden gemte svar viser de rigtige svar og siger det');
    await shotView('exam-review-old');
    await go('#/eksamen/alle/4040/straks');
    check(await evaluate("const st = APP.examView.runs['alle/4040/straks']; return document.querySelectorAll('.exam-q').length === 22 && st.exam.questions.some(q => /^g[23]?-/.test(q.id)) && document.querySelector('h1').textContent.includes('alle sæt')"), 'Prøveeksamen: Blandet (alle sæt) har genererede spørgsmål med');
    await go('#/eksamen');
    await evaluate("document.querySelector('input[name=set][value=f23]').click();");
    await shot('exam-index-sets');
    await shot('exam-index');
    await evaluate("document.querySelector('input[name=set][value=mix]').click(); document.querySelector('input[name=mode][value=straks]').click();");
    check(await evaluate("const h = document.getElementById('exam-start').getAttribute('href'); return /^#\\/eksamen\\/mix\\/\\d+\\/straks$/.test(h) && APP.store.get('examPrefs').set === 'mix'"), 'Prøveeksamen: valgene bestemmer linket og huskes');
    await go('#/eksamen/svar');
    check(await evaluate("const a = document.querySelector('[data-retake]'); return !!a && a.getAttribute('href').endsWith('/straks')"), 'Prøveeksamen: \"Tag samme sæt igen\" følger den valgte svartype');
    await go('#/eksamen');
    await evaluate("document.querySelector('input[name=mode][value=slut]').click();");
    await go('#/eksamen/svar');
    check(await evaluate("return document.querySelector('[data-retake]').getAttribute('href').endsWith('/slut')"), 'Prøveeksamen: skift af svartype opdaterer \"Tag samme sæt igen\"');
    await go('#/eksamen/mix/909/straks');
    await evaluate("const st = APP.examView.runs['mix/909/straks']; const q = st.exam.questions[0]; document.querySelector('#q-1 button.opt[data-i=\"' + q.options.findIndex(o => !o.ok) + '\"]').click();");
    check(await evaluate("return document.querySelector('#q-1 .result-banner.bad') !== null && document.querySelector('#q-1 .why.wrong') !== null && document.querySelectorAll('#q-1 button.opt:disabled').length === 4 && document.querySelector('[data-jump=\"1\"]').classList.contains('bad')"), 'Prøveeksamen med det samme: forkert svar vises straks med forklaring og låses');
    await evaluate("const st = APP.examView.runs['mix/909/straks']; const q = st.exam.questions[1]; document.querySelector('#q-2 button.opt[data-i=\"' + q.options.findIndex(o => o.ok) + '\"]').click();");
    check(await evaluate("const st = APP.examView.runs['mix/909/straks']; return document.querySelector('#q-2 .result-banner.ok') !== null && document.querySelector('#exam-running strong').textContent === String(st.exam.questions[1].points) && document.querySelector('#q-3 .result-banner') === null"), 'Prøveeksamen med det samme: point tælles op, ubesvarede spørgsmål viser intet');
    await shot('exam-instant');
    await go('#/eksamen');
    await go('#/eksamen/t26/777/slut');
    check(await evaluate("return document.querySelectorAll('.exam-q').length === 22 && document.querySelector('h1').textContent.includes('testeksamen 2026')"), 'Prøveeksamen: sæt som testeksamen 2026 vises');
    await evaluate("const st = APP.examView.runs['t26/777/slut']; st.exam.questions.forEach(q => { const k = q.options.findIndex(o => o.ok); document.querySelector('#q-' + q.n + ' button.opt[data-i=\"' + k + '\"]').click(); }); document.getElementById('exam-submit').click();");
    await sleep(100);
    check(await evaluate("return document.querySelector('.exam-score').textContent.includes('216 / 216')"), 'Prøveeksamen 2026: alle rigtige giver 216/216');
    await shotEach('t26-q', '#q-1, #q-10, #q-17, #q-22');
    await go('#/eksamen/svar');
    await evaluate("window.__c = window.confirm; window.confirm = () => false; document.getElementById('exam-clear').click();");
    check(await evaluate("return document.querySelectorAll('[data-retake]').length > 0 && (APP.store.get('examResults') || []).length > 0"), 'Prøveeksamen: "Ryd tidligere forsøg" sletter intet, hvis man fortryder');
    await shot('exam-clear-button');
    await evaluate("window.confirm = () => true; document.getElementById('exam-clear').click(); window.confirm = window.__c;");
    check(await evaluate("return document.querySelector('[data-retake]') === null && document.getElementById('exam-clear') === null && (APP.store.get('examResults') || []).length === 0 && document.querySelector('h1').textContent === 'Tidligere forsøg'"), 'Prøveeksamen: "Ryd tidligere forsøg" sletter listen efter bekræftelse');
    await go('#/opslag');
    check(await evaluate("const r = [...document.querySelectorAll('#registre tbody tr')].find(tr => tr.cells[0].textContent === 'ADMUX'); return !!r && r.cells[1].textContent === 'ADC Multiplexer Selection Register' && document.querySelectorAll('#bitnavne tbody tr').length >= 25"), 'Opslag: registernavne (ADMUX = ADC Multiplexer Selection Register) og bitnavne');
    await evaluate("const i = document.getElementById('ref-search'); i.value = 'ucsz'; i.dispatchEvent(new Event('input'));");
    check(await evaluate("return [...document.querySelectorAll('#bitnavne tbody tr')].some(tr => tr.offsetParent && tr.textContent.includes('Character Size'))"), 'Opslag: søgning "ucsz" finder Character Size');
    await evaluate("const i = document.getElementById('ref-search'); i.value = ''; i.dispatchEvent(new Event('input')); document.getElementById('registre').scrollIntoView();");
    await shot('opslag-registre');
    await go('#/lektion/L19/noter');
    check(await evaluate("const t = document.getElementById('main').textContent; return t.includes('ADC Multiplexer Selection Register') && t.includes('ADC Start Conversion')"), 'L19: registernavne forklaret');
    for (const l of ["L13", "L14", "L15", "L16"]) {
      await go("#/lektion/" + l + "/noter");
      check(await evaluate("return [...document.querySelectorAll('#main table')].some(t => t.rows[0] && t.rows[0].textContent.includes('Timer 2') && t.textContent.includes('/1024') && t.textContent.includes('/128'))"), l + ": prescaler-tabel (CS) med Timer 2-kolonne");
    }
    await evaluate("[...document.querySelectorAll('#main table')].find(t => t.rows[0].textContent.includes('Timer 2')).scrollIntoView();");
    await shot("l16-cs-table");
    await go("#/lektion/L19/noter");
    check(await evaluate("return [...document.querySelectorAll('#main table')].some(t => t.rows[0].textContent.includes('f_ADC ved 16 MHz'))"), "L19: ADPS-tabel med f_ADC");
    await go('#/lektion/L17-18/noter');
    check(await evaluate("const ts = [...document.querySelectorAll('#main table.bittable')]; const c = ts.find(t => t.textContent.includes('UCSRnC')); return ts.length === 3 && !!c && [...c.rows[1].cells].map(x => x.textContent).join(' ') === 'UCSRnC UMSELn1 UMSELn0 UPMn1 UPMn0 USBSn UCSZn1 UCSZn0 UCPOLn' && [...c.rows[2].cells].slice(1).map(x => x.textContent).join('') === '00000110'"), 'L17-18: bittabeller for UCSRnA/B/C (UCSZn1:0 i bit 2:1, reset 0b00000110)');
    await evaluate("document.querySelector('#main table.bittable').scrollIntoView();");
    await shot('l17-bittables');
    await shotEach('bittable', '#main table.bittable');
    for (const [l, n] of [['L05-06', 1], ['L13', 6], ['L16', 6], ['L19', 4]]) {
      await go('#/lektion/' + l + '/noter');
      check((await evaluate("return document.querySelectorAll('#main table.bittable').length")) === n, l + ': ' + n + ' bittabeller');
      await evaluate("document.querySelector('#main table.bittable').scrollIntoView();");
      await shot('bits-' + l);
    }
    await go('#/lektion/L13/noter');
    check(await evaluate("const t = document.getElementById('main').textContent; return ['Billedet: et ur, der tikker', 'Formlen bygget op trin for trin', 'Sådan vælger du prescaler', '61 overflows pr. sekund', 'regn antal trin først', '34 286'].every(n => t.includes(n))"), 'L13: timer-forklaring fra bunden (ur, trin, prescaler, huskeliste)');
    await evaluate("[...document.querySelectorAll('#main h2')].find(x => x.textContent.includes('regn antal trin')).scrollIntoView();");
    await shot('l13-formula');
    await go('#/lektion/L16/noter');
    await evaluate("const h = [...document.querySelectorAll('#main h2')].find(x => x.textContent.includes('ISR i assembly')); h.scrollIntoView();");
    await shot('l16-asm-isr');
    check(await evaluate("const t = [...document.querySelectorAll('#main table')].find(x => x.rows[0].cells[0].textContent === 'Interrupt'); if (!t) return false; t.scrollIntoView(); const r = [...t.rows].find(tr => tr.cells[0].textContent === 'INT5'); return t.rows.length === 9 && r.cells[1].textContent === 'EICRB' && r.cells[2].textContent === '3:2'"), 'L16: tabel over ISC-bit pr. interrupt (INT5 = EICRB bit 3:2)');
    await shot('l16-isc-table');
    check(await evaluate("const t = [...document.querySelectorAll('#main table')].find(x => x.rows[0].cells[1] && x.rows[0].cells[1].textContent === 'Enable-bit (TIMSKn)'); if (!t) return false; t.scrollIntoView(); const r = t.rows[2]; return t.rows.length === 6 && r.cells[1].textContent === 'OCIEnA' && r.cells[2].textContent === 'OCFnA' && r.cells[4].textContent === 'TIMERn_COMPA_vect'"), 'L16: tabel TIMSKn-bit ↔ TIFRn-flag ↔ ISR-navn');
    await shot('l16-timsk-table');

    await go('#/formler');
    for (const id of ['ctc-pin', 'ctc-match', 'pwm-fast', 'pwm-phase', 'duty-non', 'duty-inv']) {
      await evaluate(`document.querySelectorAll('[data-card=${id}] details').forEach(d => d.open = true);`);
      check(await evaluate(`const f = document.querySelector('[data-card=${id}] .note-fig'); return !!f && !!f.querySelector('svg') && !/NaN|undefined/.test(f.innerHTML)`), `formel ${id}: graf vises`);
      await shotEach(`graph-${id}`, `[data-card=${id}] .note-fig`);
    }

    console.log('Stack-visualiser');
    await go('#/stak');
    await sleep(150);
    check(await evaluate("return location.hash === '#/simulering/stak'"), 'gammel adresse #/stak sender videre til Simulering → Stack');
    check(await evaluate("return !!document.querySelector('.stack-fig') && document.querySelectorAll('[data-ex]').length >= 8"), 'stack-visualiser vises med eksempler');
    await evaluate("document.querySelector('[data-ex=\"pushpop\"]').click();");
    await evaluate("document.querySelector('[data-go=\"last\"]').click();");
    check(await evaluate("return document.getElementById('sv-regs').innerText.includes('0x21FF') && /R21\\s*0x30/.test(document.getElementById('sv-regs').innerText)"), 'PUSH/POP-eksemplet ender med SP = 0x21FF og R21 = 0x30');
    await evaluate("document.querySelector('[data-ex=\"call\"]').click();");
    for (let i = 0; i < 5; i++) await evaluate("document.querySelector('[data-go=\"next\"]').click();");
    check(await evaluate("return document.querySelector('.stack-fig .is-sp').innerText.includes('0x21FD') && document.querySelectorAll('.stack-fig .sf-row.used').length === 2"), 'efter CALL: SP = 0x21FD og 2 bytes returadresse');
    await shot('stack-call');
    await evaluate("document.querySelector('input[name=\"sv-ret\"][value=\"3\"]').click();");
    check(await evaluate("return document.querySelectorAll('.stack-fig .sf-row.used').length === 3"), '3-byte-tilstand: 3 bytes returadresse');
    await evaluate("document.querySelector('input[name=\"sv-ret\"][value=\"2\"]').click(); document.querySelector('[data-ex=\"bug-push\"]').click(); document.querySelector('[data-go=\"last\"]').click();");
    check(await evaluate("return document.querySelector('.sv-step.bad') !== null"), 'fejl-eksemplet (PUSH uden POP) ender med en fejl');

    console.log('Simulering: timer og ADC');
    await go('#/simulering');
    check(await evaluate("return document.querySelectorAll('main .card').length === 7 && [...document.querySelectorAll('[data-group=sim] .side-links a')].length === 7"), 'Simulering: oversigt med 7 simulatorer, og egen gruppe i sidemenuen');
    await go('#/simulering/normal');
    const clickN = (sel, k) => evaluate(`for (let i = 0; i < ${k}; i++) document.querySelector('${sel}').click();`);
    await clickN('[data-go=next]', 4);
    await clickN('[data-tick="10"]', 3);
    check(await evaluate("return APP.simView.state.normal.sim.snap().regs.tcnt === 36 &&document.getElementById('sim-calc').innerText.includes('30 af 250')"), 'Normal: +10 trin tre gange → TCNT0 = 36, 30 af 250 trin');
    await shot('sim-normal-counting');
    await clickN('[data-go=next]', 1);
    check(await evaluate("return document.getElementById('sim-desc').innerText.includes('Overflow') && document.querySelector('#sim-regs .sim-flag.on') !== null"), 'Normal: Næste hopper til overflow, TOV0 lyser');
    await evaluate("document.querySelector('[data-ex=nbug]').click();");
    await clickN('[data-go=next]', 12);
    check(await evaluate("return document.getElementById('sim-calc').innerText.includes('Delay 2: 0 trin')"), 'Normal: glemt flag giver delay 2 = 0 trin');
    await shot('sim-normal-bug');
    await go('#/simulering/ctc');
    await clickN('[data-go=next]', 11);
    check(await evaluate("const t = document.getElementById('sim-calc').innerText; return t.includes('Matches: 4') && t.includes('ISR kaldt: 4') && document.querySelector('#sim-graph .sim-pin') !== null"), 'CTC: 4 matches, ISR 4 gange og firkantsignal på benet');
    await shot('sim-ctc');
    await go('#/simulering/adc');
    await clickN('[data-go=next]', 6);
    check(await evaluate("return document.querySelectorAll('.sim-sarbit.set').length === 1 && document.querySelector('.sim-sarbit.now.drop') !== null"), 'ADC: successiv approksimation viser bit for bit');
    await shot('sim-adc-sar');
    await evaluate("document.querySelector('[data-go=last]').click();");
    check(await evaluate("const t = document.getElementById('sim-regs').innerText; return t.includes('x = 512') && document.getElementById('sim-calc').innerText.includes('Konvertering 2: 13 clocks')"), 'ADC: 2,5 V → 512, anden konvertering 13 clocks');
    await evaluate("document.querySelector('[data-ex=abug]').click();");
    check(await evaluate("return document.querySelector('#sim-calc .callout.warn') !== null"), 'ADC: advarsel ved ADC-clock over 200 kHz');
    await go('#/simulering/pwm');
    await clickN('[data-go=next]', 4);
    check(await evaluate("const s = APP.simView.state.pwm.sim.snap(); return s.running && s.pin === 1 && document.getElementById('sim-calc').innerText.includes('976')"), 'PWM: opsætning kørt, benet høj fra BOTTOM, 976,6 Hz');
    await clickN('[data-go=next]', 1);
    check(await evaluate("const s = APP.simView.state.pwm.sim.snap(); return s.event === 'match-up' && s.tcnt === 64 && s.pin === 0"), 'PWM: Næste hopper til compare match (TCNT0 = 64), benet går lav');
    await evaluate("const r = document.getElementById('pwm-ocr'); r.value = '191'; r.dispatchEvent(new Event('input'));");
    check(await evaluate("return document.getElementById('sim-calc').innerText.includes('74,9') && document.getElementById('sim-calc').innerText.includes('976')"), 'PWM: skyderen ændrer duty (191/255 ≈ 74,9 %), frekvensen er den samme');
    await shot('sim-pwm');
    await evaluate("document.querySelector('[data-ex=pph]').click();");
    await clickN('[data-go=next]', 7);
    await shot('sim-pwm-phase');
    await go('#/simulering/uart');
    await evaluate("document.querySelector('[data-ex=uHi]').click();");
    await clickN('[data-go=next]', 7);
    check(await evaluate("const s = APP.simView.state.uart.sim.snap(); return s.udre === 0 && s.buffer === 105 && s.shift === 72"), 'UART: "Hi": H i skifteregistret, i venter i UDR0, UDRE0 = 0');
    await clickN('[data-go=next]', 6);
    await shot('sim-uart');
    await evaluate("document.querySelector('[data-go=last]').click();");
    check(await evaluate("const s = APP.simView.state.uart.sim.snap(); return s.done && s.txc === 1 && s.received.map(r => r.char).join('') === 'Hi'"), 'UART: alt sendt, TXC0 = 1, modtageren fik "Hi"');
    await evaluate("document.querySelector('[data-ex=ubug]').click(); document.querySelector('[data-go=last]').click();");
    check(await evaluate("return APP.simView.state.uart.sim.snap().received.some(r => r.fe || r.char !== 'H') && document.querySelectorAll('#sim-graph .sim-sample').length > 5"), 'UART: modtager på 4800 baud læser forkert, sample-punkter vises');
    await shot('sim-uart-bug');
    await go('#/simulering/interrupt');
    await clickN('[data-go=next]', 4);
    await evaluate("document.getElementById('irq-btn').click();");
    await clickN('[data-go=next]', 1);
    check(await evaluate("const s = APP.simView.state.interrupt.sim.snap(); return s.ctx === 'entry' && s.stack.length === 2 && document.querySelector('#sim-seq li.on') !== null"), 'Interrupt (C): tryk → PC på stacken, sekvensen fremhæves');
    await shot('sim-int-c');
    await clickN('[data-go=next]', 3);
    check(await evaluate("const s = APP.simView.state.interrupt.sim.snap(); return s.tryk === 1 && s.I === 1 && s.stack.length === 0"), 'Interrupt (C): ISR kørt, RETI satte I = 1');
    await evaluate("document.querySelector('[data-lang=asm]').click(); document.querySelector('[data-ex=iprio]').click();");
    await clickN('[data-go=next]', 14);
    await evaluate("document.querySelector('[data-ev=both]').click();");
    await clickN('[data-go=next]', 25);
    check(await evaluate("const s = APP.simView.state.interrupt.sim.snap(); return JSON.stringify(s.served) === JSON.stringify(['INT0','TIMER1_OVF']) && document.getElementById('sim-code').innerText.includes('.ORG INT0addr')"), 'Interrupt (assembly): prioritet INT0 før TIMER1_OVF');
    await evaluate("document.querySelector('[data-ex=iret]').click();");
    await clickN('[data-go=next]', 11);
    await evaluate("document.getElementById('irq-btn').click();");
    await clickN('[data-go=next]', 9);
    await shot('sim-int-asm');
    check(await evaluate("const s = APP.simView.state.interrupt.sim.snap(); return s.I === 0 && s.tryk === 1"), 'Interrupt (assembly): RET i stedet for RETI efterlader I = 0');

    console.log('Simulering: Afspil');
    const fast = "const sp = document.querySelector('[data-autospeed]'); sp.value = '350'; sp.dispatchEvent(new Event('change', { bubbles: true }));";
    await go('#/simulering/stak');
    await evaluate("document.querySelector('[data-ex=\"call\"]').click();");
    await evaluate(fast + " document.querySelector('[data-autoplay]').click();");
    check(await evaluate("return document.querySelector('[data-autoplay]').textContent.includes('Pause') && APP.store.get('simSpeed') === 350"), 'Afspil (Stack): knappen skifter til Pause, hastigheden huskes');
    await sleep(1300);
    check(await evaluate("return !document.querySelector('[data-go=\"first\"]').disabled && document.querySelectorAll('#sv-code .done-now, .sv-table .done-now').length === 1"), 'Afspil (Stack): programmet går frem af sig selv');
    await shot('sim-autoplay-stack');
    await evaluate("document.querySelector('[data-autoplay]').click(); window.__d = document.getElementById('sv-desc').innerHTML;");
    await sleep(800);
    check(await evaluate("return document.getElementById('sv-desc').innerHTML === window.__d && document.querySelector('[data-autoplay]').textContent.includes('Afspil')"), 'Afspil (Stack): Pause stopper programmet');
    await go('#/simulering/adc');
    await evaluate("document.querySelector('[data-go=last]').click(); document.querySelector('[data-autoplay]').click();");
    check(await evaluate("return document.querySelector('[data-go=prev]').disabled && document.querySelector('[data-autoplay]').textContent.includes('Pause')"), 'Afspil (ADC): ved slut starter den forfra');
    await sleep(1000);
    check(await evaluate("return !document.querySelector('[data-go=prev]').disabled"), 'Afspil (ADC): går frem af sig selv');
    await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));");
    check(await evaluate("return document.querySelector('[data-autoplay]').textContent.includes('Afspil')"), 'Afspil: piletast stopper afspilningen');
    await go('#/simulering/interrupt');
    await evaluate("document.querySelector('[data-lang=c]').click(); document.querySelector('[data-autoplay]').click();");
    await sleep(1600);
    await evaluate("document.getElementById('irq-btn').click();");
    await sleep(2200);
    check(await evaluate("const s = APP.simView.state.interrupt.sim.snap(); return s.served.includes('INT0') && document.querySelector('[data-autoplay]').textContent.includes('Pause')"), "Afspil (Interrupt): tryk på knappen under afspilning, ISR'en kører af sig selv");
    await evaluate("document.querySelector('[data-autoplay]').click();");
    await go('#/simulering/uart');
    check(await evaluate("return document.querySelectorAll('[data-autoplay]').length === 1"), 'Afspil findes også i UART');
    await go('#/simulering/pwm');
    check(await evaluate("return document.querySelectorAll('[data-autoplay]').length === 0 && document.querySelectorAll('[data-play]').length === 1"), 'PWM beholder sin egen Afspil-knap (kun én)');
    await go('#/traening/tnorm/5');
    await evaluate("document.querySelector('[data-field]').value = '0'; document.querySelector('[data-field]').dispatchEvent(new Event('input')); document.querySelector('[data-act=check]').click();");
    await sleep(50);
    const want = await evaluate("return APP.training.current.tnorm.ex.sim.tcnt");
    await evaluate("document.querySelector('[data-act=simulate]').click();");
    await sleep(150);
    check(await evaluate(`return location.hash === '#/simulering/normal' && document.getElementById('sim-code').innerText.includes('= ${want};')`), 'træningsopgave → "Se det i simulatoren" åbner opgavens tal');
    await evaluate("APP.store.trainingMistakes().forEach(m => APP.store.recordTraining(m.kind, m.seed, true)); APP.refreshChrome();");
    await go('#/opslag');

    console.log('Formler og prescaler-tabel');
    check(await evaluate("return document.querySelectorAll('#formler math.fm mfrac').length >= 10"), 'Opslag: formler vises som brøker (MathML)');
    check(await evaluate(String.raw`const t = document.querySelector('#cs tbody'); const x = t.textContent.replace(/\u00a0/g, ' '); return t.rows.length === 8 && x.includes('N = 128') && /4\s?µs/.test(x)`), 'Opslag: CS-tabel med én række pr. kode');
    check(await evaluate("return !document.querySelector('#timer-oversigt').innerText.includes('·')"), 'Opslag: ingen lange CS-strenge i oversigten');
    await go('#/lommeregner/normal');
    check(await evaluate("return document.querySelectorAll('.steps math.fm mfrac').length >= 3 && document.querySelector('.steps msub') !== null"), 'Mellemregning: brøker og f_cpu som subscript');
    await go('#/lektion/L13/noter');
    check(await evaluate("return document.querySelectorAll('.formula-block').length >= 2 && document.body.innerText.includes('void T1Delay')"), 'Noter: formelblokke som matematik, C-kode uændret');

    console.log('Sidemenu');
    check(await evaluate("const h = document.querySelector('.side-head'); return h && getComputedStyle(h).fontWeight >= 700"), 'gruppeoverskrifter er fede');
    await go('#/lommeregnere');
    await evaluate("[...document.querySelectorAll('.side-head')].find(h => h.textContent.includes('Lektioner')).click();");
    check(await evaluate("const g = document.querySelector('[data-group=lessons]'); return g.classList.contains('collapsed') && g.querySelector('.side-links').offsetHeight === 0"), 'klik på "Lektioner" folder gruppen sammen');
    check((await evaluate("return APP.store.get('sideCollapsed').lessons")) === true, 'sammenfoldning huskes');
    await go('#/lektion/L13/noter');
    check(await evaluate("return document.querySelector('[data-group=lessons] .side-links').offsetHeight > 0"), 'gruppen med den aktive side vises alligevel');
    await shot('sidebar');
    await evaluate("[...document.querySelectorAll('.side-head')].find(h => h.textContent.includes('Lektioner')).click();");
    check(await evaluate("return !document.querySelector('[data-group=lessons]').classList.contains('collapsed')"), 'klik igen folder ud');

    console.log('Manual');
    check((await evaluate("return [...document.querySelectorAll('[data-group=manual] .side-links a')].length")) === 6 && (await evaluate("return document.querySelector('.side-group').dataset.group")) === 'manual', 'Manual står øverst i sidemenuen med 6 sider');
    const manualProblems = [];
    for (const slug of await evaluate('return APP.manual.PAGES.map(p => p.slug)')) {
      await go('#/manual/' + slug);
      const info = await evaluate("return { h1: document.querySelector('main h1').textContent, figs: document.querySelectorAll('.mn-fig').length, badges: document.querySelectorAll('main .mn-b').length, bad: /NaN|undefined|\\[object/.test(document.querySelector('main').innerHTML), active: !!document.querySelector('[data-manual].active') }");
      if (!info.h1 || info.bad || !info.active || (slug !== 'opslag' && (info.figs < 1 || info.badges < 6))) manualProblems.push(slug + ': ' + JSON.stringify(info));
      await shot('manual-' + slug);
    }
    check(manualProblems.length === 0, 'alle manualsider vises med figurer og markører', manualProblems);
    await go('#/manual/stak');
    check(await evaluate("return document.querySelectorAll('.mn-fig .stack-fig').length >= 4 && document.querySelector('.mn-fig .sv-table .done-now') !== null"), 'Manual: stack-figurer kommer fra den rigtige simulator');
    check(await evaluate("const t = document.querySelector('.mn-row3').innerText; return t.includes('PUSH') && t.includes('POP')"), 'Manual: PUSH/POP før og efter');
    await go('#/manual/lommeregnere');
    check(await evaluate("return document.querySelector('.mn-fig [data-card=ctc-pin] [data-res]').textContent === '124' && document.querySelector('.mn-fig .pc-entry').textContent === '10'"), 'Manual: formel- og programmør-figur med demo-tal');

    console.log('Tema og eksport/import');
    const before = await evaluate('return document.documentElement.dataset.theme');
    await evaluate("document.getElementById('theme-btn').click();");
    const after = await evaluate('return document.documentElement.dataset.theme');
    check(before !== after && (await evaluate("return APP.store.get('theme')")) === after, 'tema skifter og huskes');
    await go('#/lektion/L13/noter');
    await shot('notes-other-theme');
    const exported = await evaluate('return APP.store.exportJson()');
    check(JSON.parse(exported).answers && Object.keys(JSON.parse(exported).answers).length > 0, 'eksport indeholder svar');

    check(errors.length === 0, 'ingen JavaScript-fejl i konsollen', errors);
  } finally {
    ws.close();
    proc.kill();
    await sleep(300);
    try {
      fs.rmSync(profile, { recursive: true, force: true });
    } catch (e) {
      /* Edge may still hold files */
    }
  }
  console.log(`\n${passes} bestået, ${failures} fejlet`);
  if (failures) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
