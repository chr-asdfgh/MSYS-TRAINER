# Lektion 13 – Timere i Normal Mode (ATmega2560)

> Kilde: slides s. 292–328. Afsnit markeret **[ny]** er min egen uddybning, som ikke står på slides.

## 1. Hvorfor timere?
En timer er et stykke hardware, der tæller *uafhængigt af CPU'en*. Alternativet er at brænde CPU-tid af i en `for`-løkke (primitiv delay), hvor tiden afhænger af compileren og optimeringsniveauet. Med en timer er tiden bestemt af hardwaren: clock-frekvens og prescaler.

Normal mode i en sætning: **tælleregisteret TCNTn tæller op fra en startværdi til MAX, ruller over til 0, og sætter dermed overflow-flaget.** Det er alt. Al beregning går ud på: *hvor mange trin er der fra startværdien til overflow, og hvor lang tid tager ét trin?*

**Billedet: et ur, der tikker [ny]**
```text
TCNT0:  0 → 1 → 2 → … → 254 → 255 → 0 → 1 → …
                                  ↑
                         OVERFLOW: TOV0 = 1
```
- TCNT lægger selv 1 til for hvert trin. CPU'en laver ikke noget imens.
- Når tælleren hopper fra MAX (255 eller 65535) til 0, hedder det **overflow**. Hardwaren sætter så flaget **TOVn** til 1, som en lampe der tænder.
- Du bestemmer to ting: **hvor hurtigt** den tikker (prescaler N) og **hvor den starter** (startværdi x i TCNT). Alle formler i §5 kommer af de to ting.

## 2. De seks timere

| Timer | Bredde | MAX | Prescalere |
|---|---|---|---|
| 0 | 8 bit | 255 | 1, 8, 64, 256, 1024 |
| 1, 3, 4, 5 | 16 bit | 65535 | 1, 8, 64, 256, 1024 |
| 2 | 8 bit | 255 | 1, 8, **32**, 64, **128**, 256, 1024 |

**Klassisk fælde:** Timer 2 har en anden prescaler-liste end alle de andre (32 og 128 findes kun her).
Efter RESET står alle timere i Normal mode med **"No clock"**, dvs. de tæller slet ikke, før du skriver prescaler-bits.

## 3. Registre (hvorfor to TCCR-registre?)
`TCCRnA` og `TCCRnB` er styreregistre. Mode-bits (WGM) er spredt ud over begge, og clock-valget (CS) ligger altid i `TCCRnB`.

**Navnet [ny]:** n er timerens nummer (0–5).
- **TCCR** = *Timer/Counter Control Register* (A og B): opsætning af timeren
- **TCNT** = *Timer/Counter*: selve tælleren
- **OCR** = *Output Compare Register*: tallet TCNT sammenlignes med (L14–15)
- Bit: **WGM** = *Waveform Generation Mode* (mode), **CS** = *Clock Select* (prescaler), **COM** = *Compare Output Mode* (hvad OC-benet gør), FOC = *Force Output Compare*, ICNC/ICES = *Input Capture Noise Canceler / Edge Select* (ikke pensum)

Bittabellerne er som i databogen **[ny]**. Bit 7 står til venstre, ligesom første ciffer efter `0b`. "–" er en ubrugt bit.

### Timer 0 (og Timer 2): 8 bit
| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| TCCR0A | COM0A1 | COM0A0 | COM0B1 | COM0B0 | – | – | WGM01 | WGM00 |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| TCCR0B | FOC0A | FOC0B | – | – | WGM02 | CS02 | CS01 | CS00 |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

- **WGM02:00**: mode. WGM01:00 ligger i TCCR0A bit 1:0, WGM02 i TCCR0B bit 3.
- **CS02:00**: prescaler, de 3 nederste bit i TCCR0B (se tabellen herunder).
- COM0A/COM0B (bit 7:4): hvad OC-benene gør. Bruges i CTC og PWM (L14–15).
- Timer 2 har samme placering med 2 i navnene: `TCCR2A`, `TCCR2B` (WGM22 + CS22:20).

### Timer 1, 3, 4, 5: 16 bit
| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| TCCRnA | COMnA1 | COMnA0 | COMnB1 | COMnB0 | COMnC1 | COMnC0 | WGMn1 | WGMn0 |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| TCCRnB | ICNCn | ICESn | – | WGMn3 | WGMn2 | CSn2 | CSn1 | CSn0 |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

- **WGMn3:0**: mode. WGMn1:0 ligger i TCCRnA bit 1:0, WGMn3:2 i TCCRnB bit 4:3.
- **CSn2:0**: prescaler, de 3 nederste bit i TCCRnB.
- COMnA/B/C (bit 7:2): tre OC-ben (A, B, C).

**Normal mode = alle WGM-bits 0** → `TCCRnA = 0b00000000`.

### Clock-valg (CSn2:0)
Timer 0, 1, 3, 4, 5 har samme koder. **Timer 2 har sin egen liste** fra kode 011 og op (32 og 128 findes kun her). Kolonnen med ét trin er **[ny]**.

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

Eksempel: `TCCR0B = 0b00000011;` → CS = 011 → /64 på Timer 0, men `TCCR2B = 0b00000011;` → /32 på Timer 2.

Eksterne clock-ben: T0=PD7 (= SW0 på shield, lav når trykket), T1=PD6, T3=PE6, T4=PH7, T5=PL2. Timer 2 har ikke.

## 4. Overflow-flaget
Når timeren ruller over, sættes bit 0 (TOVn) i `TIFRn` til 1 (`TIFR0`, `TIFR1`, `TIFR2`, `TIFR3`, …).

**Navnet [ny]:** **TIFR** = *Timer Interrupt Flag Register*. **TOV** = *Timer Overflow*, **OCF** = *Output Compare Flag*, ICF = *Input Capture Flag*.

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| TIFR0 (og TIFR2) | – | – | – | – | – | OCF0B | OCF0A | TOV0 |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| TIFRn (n = 1, 3, 4, 5) | – | – | ICFn | – | OCFnC | OCFnB | OCFnA | TOVn |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

- **TOVn** (bit 0): overflow (denne lektion)
- OCFnA/B/C (bit 1–3): compare match (L14)
- ICFn (bit 5): input capture (ikke pensum)

**Hvorfor skriver man 1 for at nulstille?** Det er en AVR-konvention for flag: flaget nulstilles ved at *skrive et 1-tal* til det.
```c
TIFR0 = 0b00000001;   // nulstil TOV0
```
**Fælde [ny]:** `TIFR0 |= 1;` ser ud til at virke, men `|=` læser hele registeret, og alle *andre* flag der er sat læses som 1 og bliver skrevet tilbage som 1, dvs. nulstillet ved et uheld. Brug `=`.

## 5. Delay-formlen (kernen)

```
T_timer  = N / f_cpu                       (tid for ét trin)
T_delay  = (MAX+1 − x) · N / f_cpu         (x = startværdi i TCNT)
```
hvor MAX+1 er 256 (8 bit) eller 65536 (16 bit).

**Hvorfor MAX+1, ikke MAX?** Tælleren rammer MAX (255) og *derefter* 0. Overgangen 255→0 er selve overflow. Fra startværdi x til overflow er der altså 256 − x trin.

**Formlen bygget op trin for trin [ny]**

*1. Hvor lang tid tager ét trin?* CPU-clocken (16 MHz) deles først med prescaleren N, så ét trin varer N / f_cpu:

| N | ét trin @ 16 MHz |
|---|---|
| 1 | 0,0625 µs |
| 8 | 0,5 µs |
| 64 | **4 µs** |
| 256 | 16 µs |
| 1024 | 64 µs |

*2. Hvor mange trin er der til overflow?* Fra x til overflow er der 256 − x trin (8 bit) eller 65536 − x (16 bit). Tjek med x = 0: 0, 1, …, 255 er 256 trin.

*3. Gang dem sammen:* tid = antal trin · tid pr. trin, altså T = (256 − x) · N / f_cpu. Det er hele delay-formlen. Alle andre formler i Normal mode er den samme formel vendt om.

**Sådan vælger du prescaler [ny]:** regn antal trin = T · f_cpu / N for N = 1, 8, 64, … og tag den **første**, der giver højst 256 trin (65536 for 16 bit). Den mindste prescaler, der passer, giver den fineste opløsning. Eksempel: 1 ms på Timer 0:

| N | trin = 0,001 · 16 000 000 / N | passer i 8 bit? |
|---|---|---|
| 1 | 16 000 | nej |
| 8 | 2 000 | nej |
| 64 | **250** | **ja** → x = 256 − 250 = 6 |

**Vend den om for at finde x:**
```
antal_trin = T_delay · f_cpu / N
x = (MAX+1) − antal_trin
```
- Største delay (x = 0), 16 MHz, prescaler 1024: Timer 0/2 = **16,384 ms**, Timer 1 = **4,194 s**.
- Overflow-frekvens uden forindlæsning: `f_cpu / (N · (MAX+1))`.

**Overflow-frekvensen forklaret [ny]:** kører timeren bare rundt fra 0, tager én omgang (MAX+1) · N / f_cpu. Antal omgange pr. sekund er det omvendte. Eksempel: 16 MHz / (1024 · 256) ≈ **61 overflows pr. sekund** = én hver 16,384 ms. Det er også det **længste** delay, Timer 0 kan lave. Med forindlæsning x bliver det f_cpu / (N · (256 − x)), som i Timer 0-eksemplet i §6: 2 MHz / 200 = 10 kHz.

## 5b. Sådan løser du quizzerne: regn antal trin først [ny]
Du behøver ikke vende formlerne om. **Alle timer-opgaver går gennem ét mellemtal: antal trin** (hvor mange gange timeren tæller, før der sker noget). Regn det først, og oversæt det så til det, der spørges om.

**Vej 1: tid eller frekvens er givet → find registeret**

*Skridt 1: find antal trin*
| Givet | antal trin = |
|---|---|
| en tid T | `T · f_cpu / N` |
| en frekvens f (overflow/match pr. sekund) | `f_cpu / (N · f)` |
| en frekvens på et toggle-ben (CTC, L14) | `f_cpu / (2 · N · f)` |

*Skridt 2: oversæt til registeret*
| Mode | register = |
|---|---|
| Normal, 8 bit | `TCNT = 256 − antal trin` |
| Normal, 16 bit | `TCNT = 65536 − antal trin` |
| CTC (L14) | `OCR = antal trin − 1` |

**Vej 2: registeret er givet → find tid eller frekvens.** Samme to skridt baglæns:
1. Register → antal trin: `256 − TCNT`, `65536 − TCNT` eller `OCR + 1`
2. Antal trin → svar: tid = `antal trin · N / f_cpu`, frekvens = `f_cpu / (N · antal trin)` (toggle-ben: del frekvensen med 2 til sidst)

**Hvis du alligevel vil vende en formel:** når `a = b / c`, gælder også `c = b / a`. Svaret og tallet under brøkstregen bytter plads. Tjek med tal: 6 = 12 / 2, så er 2 = 12 / 6. Derfor er `f = f_cpu / (N · trin)` det samme som `trin = f_cpu / (N · f)`.

**Quizzerne regnet med metoden:**
| Opgave | Skridt 1: antal trin | Skridt 2: svar |
|---|---|---|
| Timer 0, 16 MHz, N = 64, 1 ms delay. TCNT0? | 0,001 · 16 000 000 / 64 = **250** | 256 − 250 = **6** |
| Timer 1, 16 MHz, N = 256, 0,5 s delay. TCNT1? | 0,5 · 16 000 000 / 256 = **31 250** | 65536 − 31 250 = **34 286** |
| Timer 1, 16 MHz, N = 256, 1 s delay. TCNT1? | 1 · 16 000 000 / 256 = **62 500** | 65536 − 62 500 = **3036** |
| Timer 0, 16 MHz, N = 8, overflow 10 000 gange/s. TCNT0? | 16 000 000 / (8 · 10 000) = **200** | 256 − 200 = **56** |
| Timer 0, 3,6864 MHz, N = 64, ingen forindlæsning. Overflow-frekvens? | 256 − 0 = **256** (vej 2) | 3 686 400 / (64 · 256) = **225 Hz** |
| Timer 1, 16 MHz, længste tid mellem overflows? | 65536 − 0 = **65 536**, N = 1024 | 65 536 · 1024 / 16 000 000 = **4,194 s** |

**Hvilken prescaler?** Spørges der om den mindste prescaler, så regn antal trin for N = 1, 8, 64, 256, 1024 og tag den første, hvor antal trin er højst 256 (8 bit) eller 65536 (16 bit). Eksempel: 2 s på Timer 1 ved 16 MHz: N = 256 giver 125 000 (for mange), N = 1024 giver **31 250** ✓.

## 6. Delay-metoden i 5 trin (fra slides)
```c
void T1Delay()                       // overflow hver 3. sekund, f_cpu = 16 MHz
{
    // 16 000 000 / 1024 = 15625 trin pr. sekund
    TCNT1  = 65536 - (3 * 15625);    // 1. forindlæs: 3 s = 46875 trin → 18661
    TCCR1A = 0b00000000;             // Normal mode
    TCCR1B = 0b00000101;             // 2. start clock: prescaler 1024
    while ((TIFR1 & (1<<0)) == 0) {} // 3. vent på overflow-flag
    TCCR1B = 0b00000000;             // 4. stop clock
    TIFR1  = 1<<0;                   // 5. nulstil flag (skriv 1)
}
```
Slides gør pointen at bogens eksempler (Mazidi) *ikke* skal bruges (de er overstreget): brug TCCRnA/TCCRnB-skrivemåden ovenfor.

**Timer 0-eksemplet (slide 33):** 16 MHz / 8 = 2 MHz; 2 MHz / 200 = 10 kHz, dvs. overflow 10000 gange i sekundet. `TCNT0 = 256-200;` `TCCR0B = 0b00000010;` (prescaler 8).

## 7. Fuldt gennemregnet eksempel [ny]
*Opgave: 1 ms delay med Timer 0, f_cpu = 16 MHz.*
1. Hvilken prescaler? 1 ms = 16000 clock-perioder. Timer 0 kan højst tælle 256 trin, så prescaler 1 (256 trin = 16 µs) og 8 (128 µs) og 64 (1,024 ms) er mulige at vurdere. Prescaler 64: 1 ms · 16 MHz / 64 = **250 trin** ≤ 256 ✓.
2. x = 256 − 250 = **6**.
3. `TCNT0 = 6; TCCR0B = 0b00000011;` (CS = 011 = /64).

*Tjek:* (256 − 6) · 64 / 16 000 000 = 1,000 ms ✓.

## 8. Fælder (typiske eksamensdistraktorer)
- **Glemmer at nulstille flaget** → næste delay slutter *med det samme*, fordi flaget allerede er 1.
- **256 vs 255** i formlen (se afsnit 5).
- **Forkert prescaler-liste på Timer 2.**
- **Glemmer at timeren er stoppet efter RESET** (ingen clock = tæller ikke).
- **Delay for stort til 8 bit:** hvis `antal_trin > 256` skal du vælge større prescaler eller Timer 1.
- **`|=` på TIFR** (se afsnit 4).
- **16-bit registre:** i C kan du skrive `TCNT1 = 12345;` direkte. Rækkefølgen H/L har kun betydning i assembly (skriv H først, læs L først).
