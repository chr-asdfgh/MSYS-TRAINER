# Lektion 14 – Timere i CTC mode (Clear Timer on Compare match)

> Kilde: slides s. 329–356. Afsnit markeret **[ny]** er min egen uddybning.

## 1. Idéen
I Normal mode bestemmer *MAX* (255/65535), hvornår timeren ruller over, og du skal forindlæse TCNT hver gang for at ændre tiden. I CTC mode bestemmer **du** toppen: hardwaren sammenligner hele tiden `TCNTn` med `OCRn`, og ved match **nulstilles timeren automatisk**. Så får du en periodisk hændelse uden at gøre noget i software.

```
TCNT:  0 1 2 … OCR │ 0 1 2 … OCR │ 0 …
                  match          match
```
Ved hvert match kan hardwaren desuden (valgfrit):
- **toggle/clear/set et port-ben (OCn-benet)** automatisk, dvs. firkantsignal uden CPU-arbejde
- udløse et **compare-interrupt**

## 2. Formler

**Tid mellem matches** (også interrupt-frekvensen): 
```
f_match = f_cpu / (N · (1 + OCRn))
```
**Frekvens på ben med "toggle on compare match":**
```
f_ben = f_cpu / (2 · N · (1 + OCRn))
OCRn  = f_cpu / (2 · N · f_ben) − 1
```
**Hvorfor 2?** Ét match *skifter* kun benets tilstand (lav→høj). En hel periode kræver to skift (høj→lav). Derfor er benets frekvens det halve af match-frekvensen.

**Hvorfor 1 + OCRn / −1?** Tælleren går 0, 1, …, OCR. Det er OCR+1 forskellige værdier, før den nulstilles.

**Eksempel [ny]:** 1 kHz firkant på OC0A, 16 MHz, prescaler 64: OCR0A = 16 000 000 / (2·64·1000) − 1 = 125 − 1 = **124** (ikke 125).

## 3. Opsætning pr. timer (mode-bits)

| Timer | CTC-mode | Hvor sættes bits | TOP |
|---|---|---|---|
| 0 | mode 2: WGM02:00 = 010 | WGM01 i `TCCR0A` | OCR0A |
| 2 | mode 2: WGM22:20 = 010 | WGM21 i `TCCR2A` | OCR2A |
| 1,3,4,5 | **mode 4**: WGMn3:0 = 0100 | WGMn2 i `TCCRnB` (bit 3) | OCRnA |
| 1,3,4,5 | **mode 12**: WGMn3:0 = 1100 | WGMn3 og WGMn2 i `TCCRnB` | **ICRn** |

Slides understreger: i mode 12 styres TOP (og dermed frekvensen) af 16-bit-registeret `ICRn`, ikke OCRnA.

**Pin-styring (COMnx1:0)** i CTC (non-PWM) mode:

| COMnA1 COMnA0 | Virkning |
|---|---|
| 00 | OC-benet frakoblet (normal port) |
| **01** | **Toggle** på compare match (det vi normalt vælger) |
| 10 | Clear på match |
| 11 | Set på match |

For Timer 0/2 ligger COMnA i bit 7:6 af `TCCRnA`, COMnB i bit 5:4. For Timer 1,3,4,5 ligger COMnA 7:6, COMnB 5:4, COMnC 3:2.

**Eksempler:**
```c
// Timer 0, CTC, toggle OC0A, prescaler 64
DDRB   |= (1<<7);          // OC0A = PB7 SKAL være udgang
TCCR0A  = 0b01000010;      // COM0A0=1 (toggle), WGM01=1 (CTC)
TCCR0B  = 0b00000011;      // WGM02=0, CS = 011 = /64
OCR0A   = 124;

// Timer 1, CTC mode 4, toggle OC1A, prescaler 8
DDRB   |= (1<<5);          // OC1A = PB5 (= buzzer på shield)
TCCR1A  = 0b01000000;      // COM1A0=1 (toggle), WGM11:10 = 00
TCCR1B  = 0b00001010;      // WGM12=1 (bit 3), CS = 010 = /8
OCR1A   = 249;
```

## 4. OC-benene (skal kunne udenad)
| Timer | A | B | C |
|---|---|---|---|
| 0 | PB7 | PG5 | – |
| 1 | PB5 | PB6 | PB7 |
| 2 | PB4 | PH6 | – |
| 3 | PE3 | PE4 | PE5 |
| 4 | PH3 | PH4 | PH5 |
| 5 | PL3 | PL4 | PL5 |

Husk **DDR-bit = 1** på benet. OC-funktionen styrer benets *værdi*, men retningen bestemmer DDR stadig. Glemmer du det, sker der intet.

## 4b. Vent på match uden interrupt [ny]
Ved hvert compare match sætter hardwaren flaget **OCFnA** i `TIFRn` (`TIFR0`: bit 0 = TOV0, **bit 1 = OCF0A**, bit 2 = OCF0B). Det er samme metode som TOV i Normal mode (L13): vent på flaget, og **nulstil det ved at skrive 1**.
```c
// 1 ms delay: Timer 0, CTC, prescaler 64 @ 16 MHz → 250 kHz → 250 tællinger = OCR0A 249
TCCR0A = 1<<WGM01;            // CTC
OCR0A  = 249;
TCNT0  = 0;
TCCR0B = 0b00000011;          // start, /64
while ((TIFR0 & (1<<OCF0A)) == 0) {}   // vent på match
TIFR0  = 1<<OCF0A;            // nulstil flaget (skriv 1, brug = ikke |=)
```
Fordelen frem for Normal mode: timeren starter selv forfra fra 0, så man behøver ikke indlæse TCNT igen før næste periode.
Med compare-interrupt (`OCIE0A` i `TIMSK0`, L16) nulstilles flaget automatisk.

## 5. Hvornår CTC frem for Normal?
Når du vil have en *gentagende* periode eller en bestemt *frekvens* (tone, tidsbase til interrupts, fx 1 ms-tick). Normal mode er til engangs-delay med forindlæsning.

## 6. Fælder
- **−1 glemt** (OCR = 125 i stedet for 124).
- **Faktor 2 glemt** ved toggle-ben (frekvens bliver dobbelt så høj som ønsket).
- **Interrupt-frekvens ≠ ben-frekvens:** interruptet kommer med `f_cpu / (N·(1+OCR))`, benet toggler med halvdelen.
- **OCR for stor til 8 bit** (Timer 0/2: max 255): vælg større prescaler. Timer 1,3,4,5 kan op til 65535.
- **Mode 4 vs 12:** TOP er OCRnA hhv. ICRn.
- **DDR ikke sat** på OC-benet.
- **OCF-flaget ikke nulstillet** ved polling (skriv 1 til det), så næste venten slutter med det samme [ny].
- **Prescaler-bits** står i `TCCRnB`. Mode-bits er delt mellem A og B.
