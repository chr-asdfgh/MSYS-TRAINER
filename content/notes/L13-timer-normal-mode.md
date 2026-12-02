# Lektion 13 – Timere i Normal Mode (ATmega2560)

> Kilde: slides s. 292–328. Afsnit markeret **[ny]** er min egen uddybning, som ikke står på slides.

## 1. Hvorfor timere?
En timer er et stykke hardware, der tæller *uafhængigt af CPU'en*. Alternativet er at brænde CPU-tid af i en `for`-løkke (primitiv delay), hvor tiden afhænger af compileren og optimeringsniveauet. Med en timer er tiden bestemt af hardwaren: clock-frekvens og prescaler.

Normal mode i en sætning: **tælleregisteret TCNTn tæller op fra en startværdi til MAX, ruller over til 0, og sætter dermed overflow-flaget.** Det er alt. Al beregning går ud på: *hvor mange trin er der fra startværdien til overflow, og hvor lang tid tager ét trin?*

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

- Timer 0: `TCCR0A` (WGM01:00, COM-bits), `TCCR0B` (WGM02 + CS02:00)
- Timer 1,3,4,5: `TCCRnA` (WGMn1:0, COM-bits), `TCCRnB` (WGMn3:2 + CSn2:0)
- Timer 2: `TCCR2A`, `TCCR2B` (WGM22 + CS22:20)

**Normal mode = alle WGM-bits 0** → `TCCRnA = 0b00000000`.

**Clock-valg (CSn2:0), Timer 0/1/3/4/5:**

| CSn2 CSn1 CSn0 | Betydning |
|---|---|
| 000 | Ingen clock (stoppet) |
| 001 | /1 |
| 010 | /8 |
| 011 | /64 |
| 100 | /256 |
| 101 | /1024 |
| 110 | Ekstern clock på Tn-ben, faldende kant |
| 111 | Ekstern clock på Tn-ben, stigende kant |

**Timer 2 (CS22:0):** 001=/1, 010=/8, 011=/32, 100=/64, 101=/128, 110=/256, 111=/1024.

Eksterne clock-ben: T0=PD7 (= SW0 på shield, lav når trykket), T1=PD6, T3=PE6, T4=PH7, T5=PL2. Timer 2 har ikke.

## 4. Overflow-flaget
Når timeren ruller over, sættes bit 0 (TOVn) i `TIFRn` til 1 (`TIFR0`, `TIFR1`, `TIFR2`, `TIFR3`, …).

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

**Vend den om for at finde x:**
```
antal_trin = T_delay · f_cpu / N
x = (MAX+1) − antal_trin
```
- Største delay (x = 0), 16 MHz, prescaler 1024: Timer 0/2 = **16,384 ms**, Timer 1 = **4,194 s**.
- Overflow-frekvens uden forindlæsning: `f_cpu / (N · (MAX+1))`.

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
