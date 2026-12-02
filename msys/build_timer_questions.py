"""Builds questions/L13.json, L14.json, L15.json and asserts every numeric answer by computing it."""
import json, math, os

OUT = os.path.join(os.path.dirname(__file__), "questions")
os.makedirs(OUT, exist_ok=True)
LET = "ABCDEFG"


def mcq(id, lesson, source, slide, topic, diff, q, options, ans, expl, code=None):
    return {
        "id": id, "lesson": (lesson if isinstance(lesson, str) else "L%02d" % lesson), "type": "mcq", "source": source, "slide": slide,
        "topic": topic, "difficulty": diff, "question": q, "code": code,
        "options": [{"id": LET[i], "text": t, "why": w} for i, (t, w) in enumerate(options)],
        "answer": LET[ans], "explanation": expl,
    }


def fill(id, lesson, topic, diff, q, code, gaps, expl):
    return {"id": id, "lesson": (lesson if isinstance(lesson, str) else "L%02d" % lesson), "type": "fill", "source": "new", "slide": None,
            "topic": topic, "difficulty": diff, "question": q, "code": code,
            "gaps": gaps, "explanation": expl}


F = 16_000_000

# ---------------------------------------------------------------- L13
assert round(3_686_400 / 64 / 256) == 225
assert round(65536 * 1024 / F, 2) == 4.19
assert round((256 - 117) * 64 / F * 1e6) == 556
assert 1e-3 * F / 64 == 250 and 256 - 250 == 6
assert 65536 - int(0.5 * F / 256) == 34286
assert round(256 * 1024 / F * 1e3, 3) == 16.384
assert 65536 * 256 / F < 2 < 65536 * 1024 / F
assert 65536 - 1 * F // 256 == 3036
assert 16_000_000 / 8 / 200 == 10_000 and 256 - 200 == 56

L13 = [
    mcq("L13-01", 13, "slide", 313, "overflow-frekvens", 1,
        "Antag CPU clock = 3,6864 MHz og Timer 0 er i Normal Mode med prescaler 64. Hvor ofte laver Timer 0 overflow?",
        [("225 gange per sekund", "Rigtigt: 3 686 400 / 64 = 57 600 Hz timer-clock, og 57 600 / 256 = 225."),
         ("256 gange per sekund", "256 er antal trin pr. overflow, ikke antal overflows pr. sekund."),
         ("57600 gange per sekund", "Det er timerens clock-frekvens. Du mangler at dividere med 256 trin pr. overflow."),
         ("64 gange per sekund", "64 er prescaleren. Den indgår i regningen, men er ikke resultatet.")],
        0, "f_overflow = f_cpu / (N · 256) = 3 686 400 / (64 · 256) = 225 Hz."),
    mcq("L13-02", 13, "slide", 314, "maksimal delay", 1,
        "Timer 1 er i Normal Mode, CPU clock = 16 MHz. Hvad er den længste tid mellem to overflows?",
        [("Ca. 244 sekunder", "Forkert størrelsesorden. 16 bit giver 65536 trin, ikke millioner."),
         ("15625 sekunder", "15625 er trin pr. *sekund* ved prescaler 1024, ikke en tid i sekunder."),
         ("Ca. 240 ms", "Det ville være 16 bit ved prescaler 64 (65536·64/16 MHz = 262 ms), ikke den største prescaler."),
         ("Ca. 4,2 sekunder", "Rigtigt: største prescaler 1024 og start ved 0: 65536 · 1024 / 16 MHz = 4,19 s.")],
        3, "Længst tid = størst prescaler og x = 0: 65536 · 1024 / 16 000 000 = 4,194 s."),
    mcq("L13-03", 13, "slide", 326, "delay-beregning", 2,
        "Mega2560, CPU = 16 MHz. Hvad er forsinkelsen i T0Delay()?",
        [("46,8 µs", "Forkert. Du har sandsynligvis ikke fundet prescaleren ud fra TCCR0B."),
         ("8,7 µs", "Forkert. Det svarer til ca. 139 trin ved prescaler 1, men prescaleren er 64."),
         ("7,48 ms", "For stor. Det ville kræve flere end 256 trin."),
         ("556 µs", "Rigtigt: TCCR0B = 0b011 → /64. Trin = 256 − 117 = 139. 139 · 64 / 16 MHz = 556 µs."),
         ("7,31 µs", "Forkert. Husk at gange med prescaleren.")],
        3, "T = (256 − 117) · 64 / 16 000 000 = 556 µs.",
        code="void T0Delay()\n{\n    TCNT0  = 117;\n    TCCR0A = 0b00000000;\n    TCCR0B = 0b00000011;\n    while ((TIFR0 & (1<<0)) == 0) {}\n    TCCR0B = 0b00000000;\n    TIFR0  = 0b00000001;\n}"),
    mcq("L13-04", 13, "new", None, "prescaler-liste", 1,
        "Hvilken af disse prescaler-værdier findes på Timer 2, men IKKE på Timer 0?",
        [("8", "Findes på begge."), ("32", "Rigtigt: Timer 2 har 1, 8, 32, 64, 128, 256, 1024. Timer 0 har 1, 8, 64, 256, 1024."),
         ("256", "Findes på begge."), ("1024", "Findes på begge.")],
        1, "Timer 2 har ekstra prescalere 32 og 128. Det er en klassisk eksamensfælde."),
    mcq("L13-05", 13, "new", None, "forindlæsning", 2,
        "Du vil have en 1 ms delay med Timer 0 i Normal Mode, f_cpu = 16 MHz, prescaler 64. Hvilken startværdi skal TCNT0 have?",
        [("250", "250 er antal *trin*, ikke startværdien. Startværdi = 256 − 250."),
         ("6", "Rigtigt: 1 ms · 16 MHz / 64 = 250 trin. x = 256 − 250 = 6."),
         ("5", "Der er ingen −1 i Normal Mode. Overflow-overgangen 255→0 tæller allerede med i de 256 − x trin."),
         ("255", "Så ville der kun være 1 trin til overflow (4 µs).")],
        1, "x = 256 − (T · f_cpu / N) = 256 − 250 = 6. Tjek: (256 − 6) · 64 / 16 MHz = 1,000 ms."),
    mcq("L13-06", 13, "new", None, "forindlæsning 16 bit", 2,
        "Timer 1, Normal Mode, f_cpu = 16 MHz, prescaler 256. Hvilken værdi skal TCNT1 forindlæses med for 0,5 s delay?",
        [("34286", "Rigtigt: 256-prescaler → 62 500 trin/s; 0,5 s = 31 250 trin; 65536 − 31250 = 34 286."),
         ("31250", "Det er antal trin, ikke startværdien."),
         ("34285", "Der er ingen −1 i Normal Mode."),
         ("3036", "Det er startværdien for 1 sekund (65536 − 62500), ikke 0,5 s.")],
        0, "x = 65536 − 0,5 · 16 000 000 / 256 = 65536 − 31250 = 34286."),
    mcq("L13-07", 13, "new", None, "registerværdier", 2,
        "Hvilken værdi af TCCR0B giver Normal Mode (WGM02 = 0) og prescaler 1024?",
        [("0b00000100", "CS = 100 er prescaler 256."),
         ("0b00000101", "Rigtigt: CS02:00 = 101 = /1024, WGM02 = 0."),
         ("0b00001101", "WGM02 = 1 ændrer modet (sammen med WGM01:00 = 00 er det en reserveret mode)."),
         ("0b00000011", "CS = 011 er prescaler 64.")],
        1, "CS02:00 = 101 → /1024. Bit 3 (WGM02) skal være 0 i Normal Mode."),
    mcq("L13-08", 13, "new", None, "overflow-flag", 2,
        "Hvilken linje nulstiller overflow-flaget TOV0 korrekt?",
        [("TIFR0 = 0;", "At skrive 0 gør ingenting: flaget nulstilles ved at skrive 1."),
         ("TIFR0 &= ~(1<<0);", "Samme problem: du skriver 0 til bit 0, og flaget bliver stående."),
         ("TIFR0 = 0b00000001;", "Rigtigt: 1 til TOV0 nulstiller det. De øvrige bits skrives som 0 og påvirkes ikke."),
         ("TIFR0 = 0xFE;", "Det skriver 1 til alle *andre* flag (bit 7..1) og 0 til TOV0. Forkert bit.")],
        2, "AVR-flag nulstilles ved at skrive et 1-tal. Pas på `|=`: den læser hele registeret og nulstiller utilsigtet også andre flag, der er sat."),
    mcq("L13-09", 13, "new", None, "delay-metode", 2,
        "Hvad sker der, hvis du glemmer at nulstille overflow-flaget efter første delay, og kalder delay-funktionen igen?",
        [("Næste delay bliver dobbelt så langt", "Nej, flaget er allerede 1, så while-løkken afsluttes straks."),
         ("Næste delay slutter med det samme", "Rigtigt: `while ((TIFR & 1) == 0)` ser flaget = 1 og springer straks videre."),
         ("Timeren går i stå", "Flaget påvirker ikke selve tællingen."),
         ("Der kommer en compile-fejl", "Det er en logisk fejl, ikke en syntaksfejl.")],
        1, "Flaget sættes af hardware og nulstilles kun af dig. Derfor er trin 5 (skriv 1 til flaget) obligatorisk."),
    mcq("L13-10", 13, "new", None, "valg af prescaler", 3,
        "Du skal lave en delay på 2 sekunder med Timer 1 i Normal Mode, f_cpu = 16 MHz. Hvilken er den mindste prescaler, der kan klare det?",
        [("64", "Max delay = 65536 · 64 / 16 MHz = 0,262 s."),
         ("256", "Max delay = 65536 · 256 / 16 MHz = 1,05 s, stadig under 2 s."),
         ("1024", "Rigtigt: max delay = 4,19 s ≥ 2 s."),
         ("8", "Max delay = 33 ms.")],
        2, "Tjek hver prescaler: max_delay = 65536 · N / f_cpu. Første der er ≥ 2 s: N = 1024. Så: x = 65536 − 2 · 15625 = 34286."),
    mcq("L13-11", 13, "new", None, "maksimal delay", 1,
        "Hvad er den længste delay, Timer 0 kan lave i Normal Mode ved 16 MHz?",
        [("16,4 ms", "Rigtigt: 256 · 1024 / 16 MHz = 16,384 ms."),
         ("4,19 s", "Det er Timer 1 (16 bit)."),
         ("256 µs", "Det er 4096 trin ved prescaler 1, ikke 256 trin ved største prescaler. Forkert."),
         ("1,02 ms", "Det er 256 · 64 / 16 MHz, altså prescaler 64, ikke den største.")],
        0, "Timer 0 er 8 bit: 256 trin. Størst prescaler 1024: 256 · 1024 / 16 000 000 = 16,384 ms."),
    mcq("L13-12", 13, "new", None, "efter reset", 1,
        "Efter RESET skriver du ikke noget til TCCR0B. Hvad gør Timer 0?",
        [("Tæller i Normal Mode med prescaler 1", "Nej: default er 'No clock'."),
         ("Tæller ikke, den har ingen clock", "Rigtigt: CS02:00 = 000 efter reset, timeren er stoppet. Normal Mode er dog default."),
         ("Står i CTC mode", "Nej: default er Normal Mode."),
         ("Laver overflow hver 16 ms", "Kræver at den får en clock.")],
        1, "Reset: Normal Mode + No clock. Du skal selv give den clock (trin 2 i delay-metoden)."),
    mcq("L13-13", 13, "new", None, "kode-forståelse", 1,
        "Hvad gør denne linje? `while ((TIFR1 & (1<<0)) == 0) {}`",
        [("Venter til Timer 1 har lavet overflow", "Rigtigt: løkken kører så længe TOV1 = 0."),
         ("Venter til Timer 1 er nul", "Den tester overflow-flaget, ikke tælleregisteret."),
         ("Nulstiller Timer 1's flag", "Den *læser* flaget, nulstiller ikke."),
         ("Starter Timer 1", "Clock startes via TCCR1B.")],
        0, "`TIFR1 & (1<<0)` isolerer bit 0 (TOV1). `== 0` betyder 'flaget er ikke sat endnu', så vi venter."),
    mcq("L13-14", 13, "new", None, "10 kHz overflow", 2,
        "CPU = 16 MHz, Timer 0 Normal Mode, prescaler 8. Hvilken forindlæsning giver overflow 10 000 gange i sekundet?",
        [("TCNT0 = 200", "Det er antal trin, ikke startværdien."),
         ("TCNT0 = 56", "Rigtigt: 16 MHz / 8 = 2 MHz; 2 MHz / 10 kHz = 200 trin; 256 − 200 = 56."),
         ("TCNT0 = 255", "Giver overflow efter 1 trin = 500 kHz."),
         ("TCNT0 = 0", "Giver 2 MHz / 256 = 7812 Hz, ikke 10 kHz.")],
        1, "Samme eksempel som slide 33: `TCNT0 = 256 - 200;`"),
    fill("L13-F1", 13, "delay-kode", 2,
         "Udfyld hullerne: 1 sekund delay med Timer 1, Normal Mode, f_cpu = 16 MHz, prescaler 256.",
         "TCNT1  = {{1}};\nTCCR1A = 0b00000000;\nTCCR1B = {{2}};\nwhile ((TIFR1 & (1<<0)) == {{3}}) {}\nTCCR1B = 0b00000000;\nTIFR1  = {{4}};",
         [{"id": "1", "accept": ["3036", "65536-62500", "65536 - 62500", "65536-(F_CPU/256)"], "options": ["3036", "62500", "65536", "62499"]},
          {"id": "2", "accept": ["0b00000100", "0x04", "4", "(1<<CS12)", "1<<CS12"], "options": ["0b00000100", "0b00000101", "0b00000011", "0b00001100"]},
          {"id": "3", "accept": ["0"], "options": ["0", "1", "0xFF", "TOV1"]},
          {"id": "4", "accept": ["0b00000001", "1", "(1<<0)", "1<<0", "0x01"], "options": ["0b00000001", "0", "0b11111110", "0xFF"]}],
         "1 s · 16 MHz / 256 = 62 500 trin → TCNT1 = 65536 − 62500 = 3036. Prescaler 256 = CS12:10 = 100. Vent mens flaget er 0. Nulstil ved at skrive 1."),
    fill("L13-F2", 13, "delay-kode", 2,
         "Udfyld hullerne: 1 ms delay med Timer 0, Normal Mode, f_cpu = 16 MHz, prescaler 64.",
         "TCNT0  = {{1}};\nTCCR0A = 0b00000000;\nTCCR0B = {{2}};\nwhile ((TIFR0 & (1<<0)) == 0) {}\nTCCR0B = 0b00000000;\nTIFR0  = 0b00000001;",
         [{"id": "1", "accept": ["6", "256-250"], "options": ["6", "250", "5", "255"]},
          {"id": "2", "accept": ["0b00000011", "0x03", "3"], "options": ["0b00000011", "0b00000010", "0b00000100", "0b00000101"]}],
         "Trin = 1 ms · 16 MHz / 64 = 250. TCNT0 = 256 − 250 = 6. Prescaler 64 = CS02:00 = 011."),
]

# ---------------------------------------------------------------- L14
f_ctc = lambda fcpu, N, OCR: fcpu / (2 * N * (1 + OCR))
assert round(f_ctc(3_686_400, 1024, 199)) == 9
assert 4_000_000 / (2 * 8 * 1000) - 1 == 249
assert round(F / (2 * 8 * 440) - 1) == 2272
assert abs(f_ctc(F, 8, 2272) - 440) < abs(f_ctc(F, 8, 2271) - 440)
assert round(F / (2 * 1024 * 256), 1) == 30.5 and round(F / (1024 * 256), 1) == 61.0
assert F / (64 * (249 + 1)) == 1000
assert F / (2 * 64 * 1000) - 1 == 124
assert F / (2 * 64 * 440) - 1 > 255 and F / (2 * 256 * 440) - 1 <= 255
assert 0b01000010 == (1 << 6) | (1 << 1)
assert 0b00001011 == (1 << 3) | 0b011

L14 = [
    mcq("L14-01", 14, "slide", 354, "ben-frekvens", 2,
        "Mega2560, f_cpu = 3,6864 MHz. Timer 0 er i CTC mode med 'Toggle OC0A on compare match', prescaler 1024, OCR0A = 199. Hvilken frekvens måles på OC0A?",
        [("18 Hz", "Du har glemt faktor 2 for toggle: 3 686 400 / (1024 · 200) = 18 Hz er *match-frekvensen*."),
         ("199 Hz", "OCR er ikke en frekvens."),
         ("1024 Hz", "Det er prescaleren."),
         ("9 Hz", "Rigtigt: f = 3 686 400 / (2 · 1024 · 200) = 9 Hz.")],
        3, "f_ben = f_cpu / (2 · N · (1 + OCR)) = 3 686 400 / (2 · 1024 · 200) = 9 Hz."),
    mcq("L14-02", 14, "slide", 355, "OCR-beregning", 2,
        "Timer 1 er i CTC mode 4, CPU = 4 MHz, prescaler 8. Hvilken værdi skal i OCR1A for et 1000 Hz firkantsignal på OC1A?",
        [("OCR1A = 1000;", "1000 er frekvensen, ikke registerværdien."),
         ("OCR1A = 4000000;", "Det er f_cpu og i øvrigt for stort til 16 bit."),
         ("OCR1A = 249;", "Rigtigt: 4 000 000 / (2 · 8 · 1000) − 1 = 250 − 1 = 249."),
         ("OCR1A = 999;", "Svarer til prescaler 1 og uden faktor 2. Forkert regning.")],
        2, "OCR = f_cpu / (2 · N · f) − 1 = 4 000 000 / 16 000 − 1 = 249."),
    mcq("L14-03", 14, "new", None, "OCR-beregning med afrunding", 3,
        "Timer 1, CTC, toggle OC1A, f_cpu = 16 MHz, prescaler 8. Hvilken OCR1A giver tonen A (440 Hz) *tættest* på?",
        [("2271", "Giver 440,14 Hz. Tæt på, men 2272 er tættere."),
         ("2272", "Rigtigt: 16 MHz / (2 · 8 · 440) − 1 = 2271,7 → 2272 giver 439,95 Hz."),
         ("4545", "Det er uden faktor 2 (16 MHz / (8 · 440) − 1)."),
         ("1136", "Det er med faktor 4 i stedet for 2.")],
        1, "OCR = 16 000 000 / 7040 − 1 = 2271,73. Heltal tættest på frekvensen: 2272 → 439,95 Hz (fejl 0,05 Hz), 2271 → 440,14 Hz."),
    mcq("L14-04", 14, "new", None, "laveste frekvens", 3,
        "Hvad er den laveste frekvens, du kan få på OC0A med Timer 0 i CTC mode (toggle) ved f_cpu = 16 MHz?",
        [("61 Hz", "Det ville være uden faktor 2: 16 MHz / (1024 · 256)."),
         ("30,5 Hz", "Rigtigt: største prescaler (1024) og største OCR (255): 16 MHz / (2 · 1024 · 256)."),
         ("15,6 Hz", "Forkert: for lav, det kræver 16 bit eller større prescaler."),
         ("7,6 Hz", "Forkert.")],
        1, "Laveste frekvens ⇒ største N og OCR. Timer 0 er 8 bit, OCR ≤ 255."),
    mcq("L14-05", 14, "new", None, "interrupt-frekvens", 2,
        "Timer 0 er i CTC mode, f_cpu = 16 MHz, prescaler 64, OCR0A = 249, og TIMER0_COMPA_vect er enabled. Hvor ofte kaldes ISR'en?",
        [("500 Hz", "Det ville være ben-frekvensen ved toggle, ikke interrupt-frekvensen."),
         ("1000 Hz", "Rigtigt: f = 16 MHz / (64 · 250) = 1000 Hz, dvs. hvert millisekund."),
         ("250 Hz", "Forkert."),
         ("4000 Hz", "Forkert.")],
        1, "Interruptet kommer ved *hvert* match: f = f_cpu / (N · (1 + OCR)). Ingen faktor 2 (den hører kun til toggle-benet)."),
    mcq("L14-06", 14, "new", None, "registerværdier", 2,
        "Hvilken værdi af TCCR0A giver CTC mode og 'Toggle OC0A on compare match'?",
        [("0b01000010", "Rigtigt: COM0A0 = 1 (bit 6) og WGM01 = 1 (bit 1)."),
         ("0b01000001", "WGM00 = 1 giver Phase Correct PWM, ikke CTC."),
         ("0b10000010", "COM0A1:0 = 10 betyder *clear* på match, ikke toggle."),
         ("0b00000010", "CTC ja, men OC0A er frakoblet (COM = 00).")],
        0, "CTC = mode 2 = WGM02:00 = 010 → WGM01 (bit 1) i TCCR0A. Toggle = COM0A1:0 = 01 → bit 6."),
    mcq("L14-07", 14, "new", None, "registerværdier", 3,
        "Hvilken TCCR1B giver CTC mode 4 (TOP = OCR1A) og prescaler 64 på Timer 1?",
        [("0b00001011", "Rigtigt: WGM12 = 1 (bit 3) + CS = 011 (/64)."),
         ("0b00000011", "Mangler WGM12: det er Normal Mode med /64."),
         ("0b00001100", "CS = 100 er /256."),
         ("0b00011011", "WGM13 = 1 sammen med WGM12 = 1 er mode 12 (TOP = ICR1), ikke mode 4.")],
        0, "Mode 4: WGM13:10 = 0100. WGM12 er bit 3 i TCCR1B. CS12:10 = 011 → /64."),
    mcq("L14-08", 14, "new", None, "OC-ben", 1,
        "Hvilket ben er OC1A på Mega2560 (og sidder samtidig på buzzeren på shieldet)?",
        [("PB7", "Det er OC0A (og OC1C)."), ("PB5", "Rigtigt: OC1A = PB5. Shieldets buzzer sidder på PORTB bit 5."),
         ("PB6", "Det er OC1B."), ("PE3", "Det er OC3A.")],
        1, "Timer 1: OC1A = PB5, OC1B = PB6, OC1C = PB7. Timer 0: OC0A = PB7. Timer 2: OC2A = PB4."),
    mcq("L14-09", 14, "new", None, "opsætning", 2,
        "Du har sat Timer 1 til CTC med toggle på OC1A, men ser intet signal på benet. Hvad mangler mest sandsynligt?",
        [("DDRB bit 5 skal sættes til udgang", "Rigtigt: OC-funktionen styrer pin-værdien, men benet skal være konfigureret som udgang."),
         ("PORTB bit 5 skal sættes til 1", "PORT-bitten overstyres af OC-funktionen."),
         ("SEI skal kaldes", "Interrupts er ikke nødvendige for ben-toggling."),
         ("TIFR1 skal nulstilles", "Flag har ingen betydning for hardware-toggle.")],
        0, "Glemt DDR er den klassiske fejl. OC-benet fungerer kun som output, hvis DDR-bitten er 1."),
    mcq("L14-10", 14, "new", None, "mode 4 vs 12", 2,
        "I Timer 1's CTC mode 12 (WGM13:10 = 1100), hvilket register bestemmer TOP?",
        [("OCR1A", "Det gælder mode 4."), ("ICR1", "Rigtigt: i mode 12 er TOP = ICR1 (slide 341)."),
         ("TCNT1", "Det er selve tælleren."), ("TIMSK1", "Det er interrupt-maskeregisteret.")],
        1, "Mode 4: TOP = OCR1A. Mode 12: TOP = ICR1. Fordel ved mode 12: OCR1A kan bruges frit til noget andet (fx compare-interrupt)."),
    mcq("L14-11", 14, "new", None, "-1 fælden", 2,
        "Timer 0, CTC, toggle OC0A, f_cpu = 16 MHz, prescaler 64. Hvilken OCR0A giver 1 kHz?",
        [("125", "Glemt −1. Ville give 16 MHz / (2 · 64 · 126) = 992 Hz."), ("124", "Rigtigt: 16 MHz / (2 · 64 · 1000) − 1 = 124."),
         ("250", "Glemt faktor 2."), ("249", "Det er svaret, hvis benet ikke toggler men ISR'en skal kaldes 1 kHz.")],
        1, "OCR = 125 − 1 = 124. Tjek: 16 MHz / (2 · 64 · 125) = 1000 Hz."),
    mcq("L14-12", 14, "new", None, "valg af prescaler", 3,
        "Hvilken er den *mindste* prescaler, der på Timer 0 (8 bit) kan give 440 Hz på OC0A (toggle) ved f_cpu = 16 MHz?",
        [("8", "OCR ≈ 2271 > 255."), ("64", "OCR ≈ 282 > 255. Så tæt på, men ikke nok."),
         ("256", "Rigtigt: OCR = 16 MHz / (2 · 256 · 440) − 1 ≈ 70 ≤ 255."), ("1024", "Virker (OCR ≈ 16), men ikke den mindste.")],
        2, "Tjek hver N: OCR(8) = 2271, OCR(64) = 282, OCR(256) = 70. Den første ≤ 255 er N = 256."),
    fill("L14-F1", 14, "CTC-kode", 2,
         "Udfyld hullerne: 1 kHz firkantsignal på OC0A, f_cpu = 16 MHz, prescaler 64.",
         "DDRB  |= (1<<{{1}});\nTCCR0A = {{2}};\nTCCR0B = {{3}};\nOCR0A  = {{4}};",
         [{"id": "1", "accept": ["7", "PB7", "PORTB7"], "options": ["7", "5", "6", "4"]},
          {"id": "2", "accept": ["0b01000010", "0x42", "66"], "options": ["0b01000010", "0b01000001", "0b10000010", "0b00000010"]},
          {"id": "3", "accept": ["0b00000011", "0x03", "3"], "options": ["0b00000011", "0b00000010", "0b00001011", "0b00000100"]},
          {"id": "4", "accept": ["124"], "options": ["124", "125", "249", "250"]}],
         "OC0A = PB7. COM0A0 = 1 (toggle) + WGM01 = 1 → 0b01000010. WGM02 = 0, CS = 011 (/64) → 0b00000011. OCR0A = 16 MHz / (2 · 64 · 1000) − 1 = 124."),
]

# ---------------------------------------------------------------- L15
assert round(F / (64 * 256), 1) == 976.6
assert round(64 / 255 * 100) == 25 and round((1 - 64 / 255) * 100) == 75
assert round(64 / 255 * 5, 2) == 1.25
assert round(F / (64 * 2 * 256)) == 488
assert round(F / (8 * 1024)) == 1953
assert round(3_686_400 / (256 * 2 * 1024), 2) == 7.03
assert 0b10000011 == (1 << 7) | 0b11
assert 0b10000001 == (1 << 7) | 1 and 0b00001010 == (1 << 3) | 0b010

L15 = [
    mcq("L15-01", 15, "slide", 391, "OCR for 50 % duty", 3,
        "Denne kode initierer Timer 1: `DDRB = 0xFF; TCCR1A = 0b11000011; TCCR1B = 0b00000001;`. Hvilken værdi skal i OCR1A for 50 % duty cycle på OC1A?",
        [("OCR1A = 128;", "128 ville være 50 % af en 8-bit TOP (255). Her er TOP = 1023."),
         ("OCR1A = 256;", "25 % af TOP = 1023."),
         ("OCR1A = 512;", "Rigtigt: WGM13:10 = 0011 = mode 3 (Phase Correct 10 bit), TOP = 1023. 50 % ≈ 512."),
         ("OCR1A = 1024;", "Over TOP: giver 100 % (eller 0 %) duty.")],
        2, "Aflæs mode: TCCR1A bit 1:0 = 11 (WGM11:10), TCCR1B bit 4:3 = 00 (WGM13:12) → mode 3, 10-bit Phase Correct, TOP = 0x3FF = 1023. 50 % ⇒ OCR ≈ 512."),
    mcq("L15-02", 15, "slide", 392, "PWM-frekvens", 3,
        "Timer 1 er i '10 bit Phase Correct PWM', f_cpu = 3,6864 MHz, prescaler 256. Hvilken frekvens har PWM-signalet?",
        [("Cirka 14 Hz", "Det er dobbelt så højt: du har glemt faktor 2 for Phase Correct."),
         ("Cirka 3600 Hz", "Forkert. Du har sandsynligvis divideret med for lidt."),
         ("Cirka 7 Hz", "Rigtigt: 3 686 400 / (256 · 2 · 1024) = 7,03 Hz."),
         ("Cirka 1 Hz", "Forkert.")],
        2, "Phase Correct: f = f_cpu / (N · 2 · (TOP+1)), TOP = 1023."),
    mcq("L15-03", 15, "new", None, "duty cycle", 2,
        "Timer 0, Fast PWM mode 3 (TOP = 255), non-inverting (COM0A1:0 = 10), OCR0A = 64. Hvilken duty cycle?",
        [("25 %", "Rigtigt: 64 / 255 ≈ 25 %."), ("50 %", "Ville kræve OCR0A ≈ 128."),
         ("75 %", "Det er duty ved *inverting* mode (1 − 64/255)."), ("12,5 %", "Forkert.")],
        0, "Non-inverting: duty = OCR / TOP = 64 / 255 ≈ 25 %. Gennemsnitsspænding ≈ 1,25 V ved 5 V."),
    mcq("L15-04", 15, "new", None, "inverting", 2,
        "Samme opsætning, men COM0A1:0 = 11 (inverting) og OCR0A = 64. Hvilken duty cycle?",
        [("25 %", "Det er non-inverting."), ("75 %", "Rigtigt: inverting: duty = 1 − 64/255 ≈ 75 %."),
         ("50 %", "Forkert."), ("0 %", "Forkert.")],
        1, "Inverting: signalet er højt *efter* match og lavt ved BOTTOM. Duty = 1 − OCR/TOP."),
    mcq("L15-05", 15, "new", None, "PWM-frekvens", 2,
        "Timer 0 i Fast PWM (TOP = 255), f_cpu = 16 MHz, prescaler 64. Hvilken PWM-frekvens?",
        [("976,6 Hz", "Rigtigt: 16 MHz / (64 · 256)."), ("488 Hz", "Det er Phase Correct (halv frekvens)."),
         ("62,5 kHz", "Det er uden prescaler (16 MHz / 256)."), ("250 kHz", "Forkert.")],
        0, "Fast PWM: f = f_cpu / (N · (TOP+1)) = 16 000 000 / (64 · 256) = 976,6 Hz."),
    mcq("L15-06", 15, "new", None, "fast vs phase correct", 2,
        "Samme Timer 0, prescaler 64, 16 MHz, men nu Phase Correct (TOP = 255). Cirka hvilken PWM-frekvens?",
        [("244 Hz", "Det er fjerdedelen. Forkert."), ("490 Hz", "Rigtigt: ca. halvdelen af fast PWM (slidens formel: 488 Hz; databogens: 490 Hz)."),
         ("976 Hz", "Det er Fast PWM."), ("1953 Hz", "Forkert.")],
        1, "Phase Correct tæller op *og* ned, derfor halv frekvens: f_cpu / (N · 2 · (TOP+1)) ≈ 488 Hz (databogens N·2·TOP giver 490 Hz). Begge afrundes til 'cirka 490 Hz'."),
    mcq("L15-07", 15, "new", None, "register-aflæsning", 3,
        "Timer 0: `TCCR0A = 0b10000011; TCCR0B = 0b00000011;` Hvad er opsat?",
        [("Fast PWM, TOP = 0xFF, non-inverting på OC0A, prescaler 64", "Rigtigt: WGM02:00 = 011 = mode 3; COM0A1:0 = 10; CS = 011."),
         ("Phase Correct PWM, TOP = 0xFF, non-inverting, prescaler 8", "Phase Correct er WGM = 001, og CS = 011 er /64."),
         ("CTC mode, toggle, prescaler 64", "CTC er WGM = 010 og COM = 01."),
         ("Fast PWM, inverting, prescaler 64", "COM0A1:0 = 11 er inverting; her er det 10.")],
        0, "Bit 7:6 = COM0A1:0 = 10 (clear on match = non-inverting). Bit 1:0 = WGM01:00 = 11. TCCR0B: WGM02 = 0, CS = 011."),
    mcq("L15-08", 15, "new", None, "TOP = OCRnA", 3,
        "Timer 0 er i Fast PWM mode 7 (TOP = OCR0A). På hvilket ben kan du få PWM?",
        [("OC0A (PB7)", "OCR0A bruges til at definere TOP, så OC0A kan kun toggle."), ("OC0B (PG5)", "Rigtigt: OCR0B er frit og kan bruges som duty cycle."),
         ("OC1A (PB5)", "Det er Timer 1."), ("Ingen af dem", "OC0B virker fint.")],
        1, "Når OCRnA er TOP, 'bruger' du A-kanalen. B-kanalen styrer duty cycle."),
    mcq("L15-09", 15, "new", None, "TOP i 16-bit modes", 2,
        "Hvilken TOP har Timer 1 i mode 7?",
        [("0x00FF", "Det er mode 5 (Fast PWM 8 bit)."), ("0x01FF", "Det er mode 6 (9 bit)."),
         ("0x03FF", "Rigtigt: mode 7 = Fast PWM 10 bit, TOP = 1023."), ("ICR1", "Det er mode 14.")],
        2, "Mønster: modes 5/6/7 = Fast PWM 8/9/10 bit, TOP = 2^bit − 1."),
    mcq("L15-10", 15, "new", None, "PWM-frekvens 16 bit", 2,
        "Timer 1, Fast PWM 10 bit (mode 7), f_cpu = 16 MHz, prescaler 8. Hvilken frekvens?",
        [("1953 Hz", "Rigtigt: 16 MHz / (8 · 1024)."), ("3906 Hz", "Forkert: det er 8-bit-TOP."),
         ("977 Hz", "Det er halvdelen, altså Phase Correct."), ("15625 Hz", "Forkert.")],
        0, "f = f_cpu / (N · (TOP+1)) = 16 000 000 / (8 · 1024) = 1953 Hz."),
    mcq("L15-11", 15, "new", None, "gennemsnitsspænding", 1,
        "Et Fast PWM-signal (0/5 V) har 25 % duty cycle. Hvad er gennemsnitsspændingen?",
        [("1,25 V", "Rigtigt: 0,25 · 5 V."), ("2,5 V", "Det er 50 % duty."), ("3,75 V", "Det er 75 % duty."), ("0,25 V", "Forkert.")],
        0, "V_gns = duty · V_høj."),
    mcq("L15-12", 15, "new", None, "register-opsætning", 3,
        "Hvilke værdier giver Fast PWM 8 bit (mode 5), non-inverting på OC1A og prescaler 8?",
        [("TCCR1A = 0b10000001; TCCR1B = 0b00001010;", "Rigtigt: COM1A1 = 1, WGM10 = 1; WGM12 = 1 og CS = 010."),
         ("TCCR1A = 0b10000001; TCCR1B = 0b00000010;", "Mangler WGM12: WGM13:10 = 0001 er mode 1 (Phase Correct 8 bit)."),
         ("TCCR1A = 0b11000001; TCCR1B = 0b00001010;", "COM1A1:0 = 11 er inverting."),
         ("TCCR1A = 0b10000011; TCCR1B = 0b00001010;", "WGM11:10 = 11 med WGM12 = 1 er mode 7 (10 bit), ikke 8 bit.")],
        0, "Mode 5: WGM13:10 = 0101 → WGM12 (TCCR1B bit 3) og WGM10 (TCCR1A bit 0). CS12:10 = 010."),
    fill("L15-F1", 15, "PWM-kode", 2,
         "Udfyld hullerne: ca. 25 % duty cycle på OC0A med Fast PWM 8 bit, non-inverting, prescaler 64.",
         "DDRB  |= (1<<7);\nTCCR0A = {{1}};\nTCCR0B = {{2}};\nOCR0A  = {{3}};",
         [{"id": "1", "accept": ["0b10000011", "0x83", "131"], "options": ["0b10000011", "0b11000011", "0b10000001", "0b01000010"]},
          {"id": "2", "accept": ["0b00000011", "0x03", "3"], "options": ["0b00000011", "0b00001011", "0b00000010", "0b00000101"]},
          {"id": "3", "accept": ["64", "63", "65", "0x40"], "options": ["64", "128", "192", "255"]}],
         "COM0A1:0 = 10 (non-inverting) + WGM01:00 = 11 → 0b10000011. WGM02 = 0, CS = 011 → 0b00000011. 25 % af TOP = 255 → OCR0A ≈ 64."),
]

for n, qs in (("L13", L13), ("L14", L14), ("L15", L15)):
    ids = [q["id"] for q in qs]
    assert len(ids) == len(set(ids))
    for q in qs:
        if q["type"] == "mcq":
            assert len(q["options"]) >= 2 and q["answer"] in [o["id"] for o in q["options"]]
            assert all(o["why"] for o in q["options"])
    json.dump(qs, open(os.path.join(OUT, n + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(n, len(qs), "questions,", sum(q["source"] == "slide" for q in qs), "from slides")
