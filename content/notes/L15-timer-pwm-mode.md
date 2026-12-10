# Lektion 15 – Timere i PWM mode

> Kilde: slides s. 357–394. Afsnit markeret **[ny]** er min egen uddybning.

## 1. Hvorfor PWM?
**Navnet [ny]:** **PWM** = *Pulse Width Modulation*: man ændrer (modulerer) pulsens bredde. **TOP** = højeste værdi i perioden, **BOTTOM** = 0. **Duty cycle** = den del af perioden, benet er højt. **Non-inverting/inverting** = om benet er højt før eller efter compare match.

Du vil styre *effekt* (lysstyrke, motorhastighed) med et digitalt ben, der kun kan være 0 eller 5 V. Løsningen: tænd/sluk så hurtigt, at belastningen kun mærker gennemsnittet.

```
Duty cycle = (pulsbredde / periode) · 100 %
Gennemsnitsspænding = duty · 5 V
```
Frekvensen er mindre vigtig, så længe den er høj nok. Det er **duty cycle**, du styrer.

## 2. To familier af PWM

**Fast PWM:** timeren tæller 0 → TOP, nulstilles, tæller igen (savtand).
```
Frekvens   = f_cpu / (N · (TOP+1))
Duty (non-inverting) = OCRn / TOP        (slidens formel)
Duty (inverting)     = 1 − OCRn / TOP
```
**Phase Correct ("ikke-fast") PWM:** timeren tæller 0 → TOP → 0 (trekant). Symmetrisk og derfor mere "ren", men halv frekvens.
```
Frekvens   = f_cpu / (N · 2 · (TOP+1))     (slidens formel)
Duty = OCRn / TOP  (eller 1 − OCRn/TOP)
```
**Hvorfor halv frekvens?** Én periode kræver både op- og nedtælling, dvs. dobbelt så mange trin.

**Sådan løser du quizzerne: regn antal trin først [ny]** (samme metode som L13 §5b)
1. **Antal trin pr. periode:** Fast PWM = `TOP + 1`. Phase Correct = `2 · (TOP + 1)` (op og ned). TOP finder du i mode-tabellen i §3: 8 bit = 255, 9 bit = 511, 10 bit = 1023.
2. **Frekvens** = `f_cpu / (N · antal trin)`. **Duty** = `OCR / TOP` (inverting: `1 − OCR / TOP`). Baglæns: `OCR = duty · TOP`.

| Opgave | Skridt 1: antal trin | Skridt 2: svar |
|---|---|---|
| Timer 0, Fast PWM, TOP 255, 16 MHz, N = 64. Frekvens? | 255 + 1 = **256** | 16 000 000 / (64 · 256) = **976,6 Hz** |
| Samme, men Phase Correct? | 2 · 256 = **512** | 16 000 000 / (64 · 512) ≈ **488 Hz** |
| Timer 1, Fast PWM 10 bit, 16 MHz, N = 8. Frekvens? | 1023 + 1 = **1024** | 16 000 000 / (8 · 1024) ≈ **1953 Hz** |
| Timer 1, Phase Correct 10 bit, 3,6864 MHz, N = 256. Frekvens? | 2 · 1024 = **2048** | 3 686 400 / (256 · 2048) ≈ **7 Hz** |
| TOP 255, non-inverting, OCR0A = 64. Duty? | – | 64 / 255 ≈ **25 %** (inverting: 75 %) |
| 10 bit (TOP 1023), 50 % duty. OCR1A? | – | 0,5 · 1023 ≈ **512** |

> ⚠ **Afvigelse mellem slides og databog:** Databogen skriver phase-correct som `f_cpu / (N · 2 · TOP)` (uden +1), og fast PWM-duty som `(OCR+1)/(TOP+1)`. Slides bruger formlerne ovenfor. Forskellen er under 0,5 % ved store TOP (fx 255/1023), men mærkbar ved små TOP. **Brug slidens formler til eksamen**, og vælg det svar, der ligger nærmest. Svarmulighederne er normalt langt fra hinanden.

## 3. Mode-tabeller (kan slås op, men forstå mønstret)

**Timer 0 og 2 (8 bit):**
| Mode | WGM2:0 | Type | TOP |
|---|---|---|---|
| 1 | 001 | Phase Correct | 0xFF |
| 3 | 011 | Fast PWM | 0xFF |
| 5 | 101 | Phase Correct | OCRnA |
| 7 | 111 | Fast PWM | OCRnA |

Hvis TOP = OCRnA (mode 5/7), er OCnA-benet "optaget" til at definere TOP og kan kun toggle. PWM kommer på **OCnB**.

**Timer 1,3,4,5 (16 bit):**
| Mode | Type | TOP |
|---|---|---|
| 1 / 2 / 3 | Phase Correct 8 / 9 / 10 bit | 0x00FF / 0x01FF / **0x03FF** |
| 5 / 6 / 7 | Fast PWM 8 / 9 / 10 bit | 0x00FF / 0x01FF / **0x03FF** |
| 8 / 9 | Phase *and Frequency* Correct | ICRn / OCRnA |
| 10 / 11 | Phase Correct | ICRn / OCRnA |
| 14 / 15 | Fast PWM | ICRn / OCRnA |

Mønster: **mode 1-3 phase correct, 5-7 fast, begge i 8/9/10 bit** (TOP = 2^bit − 1). 10 bit → TOP = 1023.

**Prescaler (CSn2:0 = de 3 nederste bit i TCCRnB) [ny]:** samme tabel som L13 §3. Fra kode 011 og op har Timer 2 andre værdier.

| CSn2:0 | Timer 0, 1, 3, 4, 5 | Timer 2 | Ét trin ved 16 MHz (Timer 0, 1, 3, 4, 5) |
|---|---|---|---|
| 000 | stoppet (ingen clock) | stoppet | – |
| 001 | /1 | /1 | 62,5 ns |
| 010 | /8 | /8 | 0,5 µs |
| 011 | **/64** | **/32** | 4 µs |
| 100 | **/256** | **/64** | 16 µs |
| 101 | **/1024** | **/128** | 64 µs |
| 110 | ekstern clock på Tn-ben, faldende kant | **/256** | – |
| 111 | ekstern clock på Tn-ben, stigende kant | **/1024** | – |

Eksempel: `TCCR0B = 0b00000011;` → WGM02 = 0 og CS = 011 → /64. Med Fast PWM 8 bit på Timer 0 giver det 16 MHz / (64 · 256) = 976,6 Hz. `TCCR1B = 0b00001010;` → WGM12 = 1 (mode 5–7 Fast PWM) og CS = 010 → /8.

## 4. Pin-styring i PWM (COMnx1:0)

**Fast PWM:**
| COMnx1:0 | Virkning |
|---|---|
| 10 | **Non-inverting:** clear på match, set ved BOTTOM |
| 11 | **Inverting:** set på match, clear ved BOTTOM |
| 01 | Kun hvis WGM02/WGMn3 = 1 (mode 7 / 15 / 14): toggle på match; ellers frakoblet |

**Phase Correct:**
| COMnx1:0 | Virkning |
|---|---|
| 10 | Clear på match ved optælling, set ved nedtælling |
| 11 | Set på match ved optælling, clear ved nedtælling |

**Vigtig forskel:** der er *to forskellige COM-tabeller*, en for fast og en for phase correct. Brug den rigtige (slides s. 380).

## 5. Gennemregnede eksempler

**Slide-quiz (s. 391):**
```c
DDRB   = 0xFF;
TCCR1A = 0b11000011;   // COM1A1:0 = 11, WGM11:10 = 11
TCCR1B = 0b00000001;   // WGM13:12 = 00, CS = 001 (prescaler 1)
```
WGM13:10 = 0011 = **mode 3: Phase Correct 10 bit, TOP = 1023**. COM = 11 = *set på match ved optælling* (inverting). For 50 % duty: OCR1A ≈ TOP/2 ≈ **512**. (Der er ingen andre svar nær: 128 og 256 er 8-bit-værdier, 1024 er over TOP.)

**Slide-quiz (s. 392):** Timer 1, 10-bit phase correct, f_cpu = 3,6864 MHz, prescaler 256:
f = 3 686 400 / (256 · 2 · 1024) = **7,03 Hz ≈ 7 Hz**.

**[ny] Fast PWM 8 bit på Timer 0, 16 MHz, prescaler 64, OCR0A = 64:**
- f = 16 000 000 / (64 · 256) = **976,6 Hz**
- non-inverting: duty = 64/255 ≈ **25 %** → 1,25 V i gennemsnit
- inverting: duty ≈ **75 %**
```c
DDRB  |= (1<<7);         // OC0A = PB7
TCCR0A = 0b10000011;    // COM0A1=1 (non-inv), WGM01:00 = 11 → mode 3 Fast PWM
TCCR0B = 0b00000011;    // WGM02=0, CS = 011 (/64)
OCR0A  = 64;
```

**[ny] Timer 1, Fast PWM 8 bit (mode 5), non-inverting på OC1A, prescaler 8:**
```c
TCCR1A = 0b10000001;    // COM1A1=1, WGM10=1
TCCR1B = 0b00001010;    // WGM12=1, CS = 010 (/8)
```
WGM13:10 = 0101 = mode 5 ✓.

## 6. Fælder
- **Forkert COM-tabel** (fast vs phase correct).
- **Inverting/non-inverting byttet:** non-inverting ⇒ højere OCR = højere duty; inverting ⇒ omvendt.
- **TOP afhænger af mode.** Brug ikke 255, hvis modet er 10-bit (1023) eller har TOP = ICRn/OCRnA.
- **Phase correct har halv frekvens** af fast ved samme N og TOP.
- **OC-benets DDR** skal være udgang (som i CTC).
- **Mode 7 på Timer 0/2** (TOP = OCRnA): OCnA kan ikke bruges til PWM, brug OCnB.
- **OCR for stor:** OCR > TOP giver 100 % (eller 0 %) duty, ikke en fejl.
