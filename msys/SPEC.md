# MSYS Trainer – byggespecifikation til Claude Code

Mål: et offline desktop-/browserprogram à la W3Schools, der træner AVR C (ATmega2560) til MSYS-eksamen (multiple choice med delay-/timerberegninger). Indhold er på **dansk**, UI på dansk. Første version skal være brugbar på 2 dage; prioritér som nedenfor.

## 1. Teknik
- Ren statisk web-app (HTML + vanilla JS eller Preact, ingen backend), kørt lokalt. Pak evt. som `.exe` med Tauri/Electron **til sidst**; første mål er `index.html` der virker ved dobbeltklik / `npx serve`.
- Alt indhold ligger som data i `content/` (kopiér `notes/`, `questions/`, `manifest.json`). Kode og indhold er adskilt.
- Fremskridt gemmes i `localStorage` (+ knap "eksportér/importér JSON").
- Ingen netværkskald. Mørk/lys tema.

## 2. Indhold (leveres færdigt)
- `manifest.json`: liste af lektioner `{lesson, questions, notes, count}`.
- `notes/*.md`: Markdown, dansk. Vis med en lille Markdown-renderer (overskrifter, tabeller, kodeblokke, fed). `[ny]` = egen tilføjelse, vis som lille badge.
- `questions/*.json`: 249 spørgsmål. Schema:
  - `mcq`: `{id, lesson, type:"mcq", source:"slide"|"new", slide:int|null, topic, difficulty:1-3, question, code:string|null, options:[{id,text,why}], answer, explanation}`
  - `fill`: `{id, lesson, type:"fill", ..., code med {{1}}-pladser, gaps:[{id, accept:[...], options:[...]}], explanation}`
- Hver option har `why` – vis det for ALLE valg efter svar (også forkerte), ikke kun forklaringen.

## 3. Funktioner (prioriteret)
**P1 (dag 1)**
1. Lektionsliste med fremskridt (% rigtige, sidst øvet).
2. Notevisning pr. lektion.
3. MCQ-træning: ét spørgsmål ad gangen, kodeblok med monospace, svar → vis rigtig/forkert, `why` pr. option og `explanation`. Bland rækkefølge af options.
4. Fill-øvelse i to tilstande: (a) skriv svaret (sammenlign case-insensitivt/whitespace-normaliseret mod `accept`), (b) træk-og-slip: `options` som chips der trækkes ind i hullerne.
5. **Timer-lommeregnere** (vigtigst, se §4).
6. Fejlliste: spørgsmål besvaret forkert gemmes og kan genspilles ("Øv dine fejl").

**P2 (dag 2)**
7. Eksamenstilstand: N tilfældige MCQ (default 20) på tid, ingen hints, resultat til sidst med fordeling pr. emne.
8. Spaced repetition let: spørgsmål vægtes efter fejl og alder.
9. Bit/register-visualisering: klik på bits i en 8-bit værdi, vis bin/hex/dec og signed; præsets for TCCRnA/B, EICRA/B, UCSRnB/C, ADCSRA/ADMUX med bitnavne.

**P3 (kun hvis tid)** søg, tastaturgenveje, .exe-pakning.

## 4. Timer-lommeregnere (kernen)
Alle tal i SI-enheder internt; vis resultat med enhed (ns/µs/ms/s/Hz/kHz). Vis **altid mellemregningen trin for trin** (som i noterne), og advar hvis resultatet er uden for registerets område (fx x > MAX).
1. **Normal mode:** input f_cpu, prescaler N ∈ {1,8,64,256,1024} (Timer2 også 32,128), bits (8/16), enten ønsket tid T → startværdi `x = (MAX+1) − T·f_cpu/N` (afrund, vis faktisk tid og fejl) eller x → T = `(MAX+1 − x)·N/f_cpu`. Vis også max mulig tid.
2. **CTC:** `f_match = f_cpu/(N(1+OCR))`; toggle-pin `f = f_cpu/(2N(1+OCR))`; `OCR = f_cpu/(2N f) − 1` (og `f_cpu/(N f) − 1` for match-frekvens). Foreslå mindste N så OCR passer i 8/16 bit.
3. **PWM:** Fast `f = f_cpu/(N(TOP+1))`; Phase Correct `f = f_cpu/(N·2·(TOP+1))` (slidenes formel; vis note: databogen skriver N·2·TOP); duty = OCR/TOP, inverteret 1−OCR/TOP.
4. **UART:** `UBRR = f_cpu/(16·baud) − 1`, baud-fejl i %, tegn-tid = bits/baud.
5. **ADC:** opløsning V_ref/2^n, N ↔ V_in, ADC-clock = f_cpu/prescaler (grøn hvis 50–200 kHz), konverteringstid 13/f_ADC.
6. **Cyklustæller (assembly):** indtast løkkeparametre (LDI-værdier, instruktionscyklusser, branch 2/1) → total cyklusser og tid.
7. **Register-hjælper:** vælg timer + mode + prescaler + COM → generér TCCRnA/B-bits og C-kode (`TCCR1B = (1<<WGM12)|(1<<CS11)|(1<<CS10);`).
Formlerne og eksempler står i `notes/L13–L15`. Skriv enhedstest for hver formel mod eksemplerne i noterne (fx 16 MHz, N=64, 1 ms → OCR=249; 1 MHz/256 = 3,906 kHz; UBRR 9600@16 MHz = 103).

## 5. UX-krav
- Efter hvert svar: grøn/rød, derefter `why` for alle options. Intet "gæt og gå videre".
- Kodeblokke aldrig i proportionalfont. Binære tal grupperes i nibbles.
- Hver lektion: "Noter → Øvelser → Fejl". Knap "Åbn noter til dette emne" fra forkert besvaret spørgsmål (via `lesson`).
- Vis `source`-badge ("slide"/"ny"). `slide:null` = intet sidetal.

## 6. Kendte forbehold (skal fremgå som noter i appen)
- Slidequiz s. 105: facit 154005 forudsætter RET = 4 cyklusser; en rigtig Mega2560 bruger 5 (→ 154006). Tag slidens facit til eksamen.
- Slide 504 mangler parentes: `(UCSR0A & 0b10000000) == 0`.
- PWM Phase Correct: slidenes `N·2·(TOP+1)` vs. databogens `N·2·TOP`. Brug lærerens formel til eksamen.
- Slide 25 vs. 422 er uenige om hvilke shield-knapper der er INT2/3/4.

## 7. Leverance / acceptkriterier
- `npm start` eller dobbeltklik `index.html` åbner appen offline.
- Alle 249 spørgsmål indlæses uden fejl; automatiseret test validerer schema (unikke id'er, `answer` findes i options, alle `fill`-pladser har mindst ét `accept`-svar, der også står i `options` (accept må indeholde ekstra skrivemåder)).
- Timer-lommeregnerne består enhedstesterne.
- Dag-4-regel: virker appen ikke, studér direkte fra `notes/` og spørgsmålsfilerne.

## 8. Tillæg: assembly-spørgsmål (lektion "ASM")
`questions/ASM.json` (42 spørgsmål) dækker: assembly ↔ C-oversættelse, timerberegning ud fra assemblykode (TCCRnA/B, OCRn, TCNTn), delay-løkker i tid, samt UART/ADC/interrupt i assembly.
- Vis `lesson: "ASM"` som en egen kategori ("Assembly ↔ C og timere fra kode"), også i eksamenstilstand (mindst 15 % af spørgsmålene).
- Kodeblokke i `code` skal vises i monospace med bevaret indrykning og labels.
- Tilføj en lommeregner: **"Læs timerkode"**: brugeren indtaster TCCRnA/B-værdier (bin/hex), OCRn/TCNTn og f_cpu → appen afkoder mode (WGM), prescaler (CS), COM og udregner tid/frekvens/duty med mellemregning.

## 9. Tillæg: reference-materiale (lektion "REF")
- `reference/timer-register-tables.json` er **kilde til sandhed for kalkulatorerne og register-hjælperen**: CS-/prescaler-koder pr. timer (Timer 2 afviger: 32 og 128), WGM-modes og TOP for 8-bit og 16-bit timere, COM-tabeller (non-PWM, Fast, Phase Correct), OC-pins, T-pins, flag-registre, ISR-vektornavne, ISC-koder og formler. Brug den i stedet for at hårdkode tabeller. Skriv enhedstest, der tjekker mod den.
- `notes/REF-timere-hargaard.md` og `notes/REF-ekstra-noter-og-fejl.md` vises under lektionen "Reference". Den sidste indeholder en **fejlliste** over uofficielle studienoter (fx forkerte OC-pins og prescalere); vis den som advarselsboks.
- `questions/REF.json` (24 spørgsmål) dækker Hargaards timer-note, ASCII-tricks, hex-filer, ADC-successiv approximation m.m.
- Kalkulatoren for PWM skal have en vælger: **ikke-inverterende (COM = 10): duty = OCR/TOP** og **inverterende (COM = 11): duty = 1 − OCR/TOP**. Phase Correct-frekvens: vis begge formler (slides: N·2·(TOP+1); Hargaard/databog: N·2·TOP) med en tydelig note.
- Vis ved spørgsmål om knapper en hjælpetekst: "SW0–SW7 (PORTA)" er ikke det samme som tælleknappen T0 = PD7 (også kaldt SW0) eller INT2/INT3-knapperne på PD2/PD3.
