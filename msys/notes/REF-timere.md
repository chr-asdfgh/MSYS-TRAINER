# Reference – Timere på Mega2560 (efter timer-noten "Mega2560 Timers", 2016)

> Kilde: "Mega2560 Timers" (28 s.). Supplerer L13–L15. **[ny]** = min uddybning. Registertabeller ligger maskinlæsbart i `reference/timer-register-tables.json`.

## 1. Tankegang: timeren er en selvstændig maskine
En timer er hardware på chippen og kører **uafhængigt af CPU'en**. Du konfigurerer den, og så arbejder den videre, mens CPU'en laver noget andet. Derfor er interrupts bedre end at vente (polle) på flaget: ved polling står CPU'en stille og venter.
Mega2560 har 6 timere: **Timer 0 og 2 er 8 bit (max 255)**, **Timer 1, 3, 4, 5 er 16 bit (max 65535)**.

## 2. 16-bit registre og rækkefølge (assembly) – vigtig fælde
**Navnet [ny]:** H/L = *High*/*Low* byte, fx TCNT1H og TCNT1L. **ASSR** = *Asynchronous Status Register* (Timer 2 på eget urkrystal). **TOSC1/2** = *Timer Oscillator*-benene.

Et 16-bit register (TCNT1, OCR1A, ICR1) består fysisk af to 8-bit halvdele (`TCNT1H`, `TCNT1L`). Der er kun én fælles midlertidig høj-byte, så rækkefølgen er afgørende:
- **Skrivning: HIGH først, derefter LOW.**
- **Læsning: LOW først, derefter HIGH.**
I C klarer compileren det: `TCNT1 = 12345; unsigned int x = TCNT3;`.

## 3. Prescaler og timerclock
`f_timerclock = f_cpu / N`, og én tick varer `N / f_cpu`. Ved 16 MHz:

| N | f_count | T_count |
|---|---|---|
| 1 | 16 MHz | 62,5 ns |
| 8 | 2 MHz | 0,5 µs |
| 32 *(kun Timer 2)* | 500 kHz | 2 µs |
| 64 | 250 kHz | 4 µs |
| 128 *(kun Timer 2)* | 125 kHz | 8 µs |
| 256 | 62,5 kHz | 16 µs |
| 1024 | 15,625 kHz | 64 µs |

**CS-bits (Timer 0, 1, 3, 4, 5):** 000 stop · 001 /1 · 010 /8 · 011 /64 · 100 /256 · 101 /1024 · 110 ekstern clock, faldende kant · 111 ekstern clock, stigende kant.
**Timer 2:** 000 stop · 001 /1 · 010 /8 · 011 /32 · 100 /64 · 101 /128 · 110 /256 · 111 /1024. **Timer 2 har ingen T-pin**, men kan køre asynkront fra et 32,768 kHz-ur-krystal på TOSC1/TOSC2 (ASSR.AS2 = 1), som en real-time counter.
**Tællebenene:** T0 = PD7, T1 = PD6, T3 = PE6, T4 = PH7, T5 = PL2. På I/O-shieldet er T0 (PD7) koblet til en trykknap (lav = trykket), som kaldes "SW0 til tælling". **[ny]** Pas på: "SW0–SW7" på PORTA er en *anden* række knapper. Læs altid, hvilken port opgaven nævner.

## 4. Normal mode
Timeren tæller 0 → MAX, derefter overflow (TOVn sættes) og tæller videre fra 0.
Metode (polling):
1. Skriv beregnet startværdi `x` til TCNTn.
2. Giv clock (skriv prescaler-bits i TCCRnB).
3. Vent på TOVn: `while ((TIFRn & (1<<TOVn)) == 0) {}`
4. Fjern clock (`TCCRnB = 0`).
5. Nulstil flaget ved at **skrive 1 til det**: `TIFRn = (1<<TOVn);`

`Delay = (MAX+1 − x) · N / f_cpu` og `x = (MAX+1) − T · f_cpu / N`. **Længste delay:** x = 0 og N = 1024 → Timer 0: 16,384 ms; Timer 1: 4,194 s (ved 16 MHz).
**Timer-notens eksempel (3 s på Timer 1):** 16 MHz / 1024 = 15625 ticks/s → `TCNT1 = 65536 − (3·15625) = 18661; TCCR1A = 0; TCCR1B = 0b00000101;`.
**Lavest mulige frekvens for et firkantsignal** = 1 / (2 · længste delay) ≈ 0,119 Hz på Timer 1. Faktoren 2 kommer af, at signalet skal toggle to gange pr. periode.
**Hvorfor skrive 1 for at nulstille?** Flaget kan kun sættes af hardwaren og nulstilles af software, og det gøres ved at skrive 1. **[ny]** Brug derfor `TIFRn = (1<<TOVn)` og **ikke** `|=`: `|=` læser først hele registeret og skriver 1 tilbage til *alle* flag, der tilfældigvis er sat, og nulstiller dem ved et uheld.

## 5. Output compare-enhed og waveform generator
Hver timer sammenligner **hele tiden** TCNTn med OCRn (i hardware). Ved lighed (**match**) sendes et signal til waveform generatoren, som styrer port-benet **OCn** (to bit COMnx1:0 vælger hvordan). Match kan også give et interrupt. Standard efter reset er "no action".
- **Timer 0 og 2** har to systemer (A og B), **Timer 1, 3, 4, 5** har tre (A, B, C). Hvert system har sit eget OCR og sin egen port-pin, så Timer 1 kan lave tre PWM-signaler med forskellig duty cycle (men samme frekvens, for de deler TOP).
- **OC-pins:** Timer 0: OC0A = PB7, OC0B = PG5 · Timer 1: PB5, PB6, PB7 · Timer 2: OC2A = PB4, OC2B = PH6 · Timer 3: PE3, PE4, PE5 · Timer 4: PH3, PH4, PH5 · Timer 5: PL3, PL4, PL5.
- **OC-benet skal sættes som udgang (DDR), ellers kommer signalet ikke ud.**
- På I/O-shieldet er PB (inkl. OC0A og OC1A) koblet til LED'erne.

## 6. CTC mode (50 % duty cycle)
Timeren tæller 0 → OCRn og nulstilles ved match. Med COM = 01 (toggle) bliver benet toggled ved hvert match:
**Benfrekvens = f_cpu / (2 · N · (1 + OCRn))**. Derfor `OCR = f_cpu / (2·N·f) − 1`.
Timer 0/2: mode 2 (WGM2:0 = 010, TOP = OCRA). Timer 1/3/4/5: mode 4 (TOP = OCRnA) eller **mode 12 (TOP = ICRn)**. I mode 12 styres frekvensen af ICRn, så OCRnA er fri.
COM-tabel (ikke-PWM): 00 frakoblet · 01 toggle · 10 clear · 11 set (ved compare match).

## 7. PWM mode (variabel duty cycle)
Vigtigste opdeling: **Fast PWM** (tæller kun opad) og **ikke-fast** (Phase Correct / Phase-and-Frequency Correct: tæller op og ned).
- **Fast PWM:** `f = f_cpu / (N · (1 + TOP))`. Figuren viser et signal sat ved match og nulstillet ved TOP, så **timer-notens duty = 1 − OCRn/TOP** (COM = 11, *inverterende*). Med COM = 10 (*ikke-inverterende*, clear ved match, set ved BOTTOM) er duty = **OCRn/TOP** (slidenes formel). Samme formel, to COM-valg.
- **Phase Correct:** `f = f_cpu / (N · 2 · TOP)` (timer-noten og databog). **Slidene bruger N·2·(TOP+1)** *(se L15-noten)*. Forskellen er under 0,5 % ved 8 bit. Duty = 1 − OCRn/TOP i timer-notens figur.
- **TOP afhænger af mode!** 8-bit: 0xFF eller OCRA. 16-bit: 0x00FF / 0x01FF / 0x03FF (8/9/10-bit), ICRn eller OCRnA.

**Alle WGM-modes (16-bit timere):**
0 Normal (0xFFFF) · 1/2/3 Phase Correct 8/9/10-bit (0x00FF/0x01FF/0x03FF) · 4 CTC (OCRnA) · 5/6/7 Fast PWM 8/9/10-bit · 8 Phase&Freq Correct (ICRn) · 9 Phase&Freq Correct (OCRnA) · 10 Phase Correct (ICRn) · 11 Phase Correct (OCRnA) · 12 CTC (ICRn) · 13 reserveret · 14 Fast PWM (ICRn) · 15 Fast PWM (OCRnA).
**8-bit timere (Timer 0, 2):** 0 Normal · 1 Phase Correct (0xFF) · 2 CTC (OCRA) · 3 Fast PWM (0xFF) · 5 Phase Correct (OCRA) · 7 Fast PWM (OCRA) · 4 og 6 reserveret.
**WGM-bits er delt:** Timer 0/2: WGM1:0 i TCCRnA bit 1:0, WGM2 i TCCRnB bit 3. Timer 1/3/4/5: WGM11:10 i TCCRnA bit 1:0, WGM13:12 i TCCRnB bit 4:3.
Eksempel: Timer 1 mode 14 (Fast PWM, TOP = ICR1), N = 1 → `TCCR1A = 0b00000010; TCCR1B = 0b00011001;`.

**COM-tabeller i PWM:**
- *Fast PWM:* 00 frakoblet · 01 toggle OCnA kun hvis WGM2 = 1 (8-bit) eller mode 14/15 (16-bit) (ellers frakoblet) · 10 ikke-inverterende (clear ved match, set ved BOTTOM) · 11 inverterende (set ved match, clear ved BOTTOM).
- *Phase Correct:* 10 = clear ved match op-tælling, set ved match ned-tælling · 11 = set op-tælling, clear ned-tælling.
- **Pointe:** i Fast PWM mode 15 er OCR1A = TOP, så OC1A kan kun toggle. Brug OC1B/OC1C til PWM, eller brug mode 14 (TOP = ICR1).

## 8. Fælder
- Ombytning af skrive-/læserækkefølgen af 16-bit halvdele i assembly.
- Glemte DDR på OC-benet.
- Glemt `−1` i CTC-formlerne (OCR = tællerværdi − 1).
- Forveksle prescaler 32/128 (kun Timer 2) med de andre timere.
- Glemme at TOP afhænger af mode, så forkert frekvens eller duty.
- Forveksle inverterende og ikke-inverterende duty (OCR/TOP vs 1 − OCR/TOP).
- Bruge `|=` til at nulstille et flag i TIFR.
