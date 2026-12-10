# Lektion 10 – C-programmering (AVR GCC)

> Kilde: slides s. 206–248. **[ny]** = min uddybning.

## 1. Datatyper
Brug **altid den mindste type, der kan rumme værdien** (RAM er knap, og 8-bit-operationer er hurtigst) og brug `stdint.h`:
`uint8_t` 0–255, `int8_t` −128–127, `uint16_t` 0–65535, `int16_t` −32768–32767, `uint32_t` 0–4 294 967 295, `int32_t` ±2,1 mia.
(Mega: `int` er 16 bit, `long` er 32 bit [ny].)

## 2. Konvertering mellem størrelser
- **Lille → stor:** nuller sættes ind foran (værdien bevares).
- **Stor → lille:** de mest betydende bits **mistes**. `y = x` hvor x = 12345 = 0x3039 og y er 8 bit → y = 0x39 = **57**.

## 3. Mellemresultater (fælde nr. 1 i C-delen)
```c
unsigned long z, x = 15000;
unsigned int  y = 63000;
z = x + (10 * y);
```
`10 * y` beregnes i y's type (16 bit): 630 000 mod 65 536 = 40 176 → z = 15 000 + 40 176 = **55 176** (ikke 645 000).
**Fix: type cast på det, der skal udvides *før* gangen:** `z = x + (10 * (unsigned long)y);` → 645 000.
Cast *efter* beregningen (`(unsigned long)(10*y)`) hjælper ikke: tabet er allerede sket.

**Hvad er type casting? [ny]** `(type)variabel` konverterer *midlertidigt* værdien til den type, **programmøren skriver i parentesen**. Selve variablen ændrer ikke type. Den gælder kun i det udtryk, hvor castet står.

## 4. Porte i C
```c
#include <avr/io.h>
DDRB = 0xFF;       // udgange
PORTB = z;         // skriv
x = PINA;          // læs
```
Loop-tæller: en `for`-løkke med `z < 50000` kræver `unsigned int` (16 bit). Med `z < 100000` kræves `unsigned long`. Med 16-bit `z` bliver løkken uendelig (z ruller rundt ved 65535 og når aldrig 100000).

## 5. Delay i C
**Primitiv metode (`for`-løkke):** tiden afhænger af compileren → optimering **SKAL være "None" (O0)**, ellers kan compileren fjerne løkken.
**Bibliotek:**
```c
#define F_CPU 16000000
#include <util/delay.h>
_delay_ms(270);
_delay_us(536);
```
`F_CPU` skal defineres **før** include. Her **må optimering IKKE være "None"** (virker ulogisk, men er sandt). Metoden er compilerafhængig, ikke hardwareafhængig.

## 6. Operatorer
| Operator | Betydning | Eksempel |
|---|---|---|
| `&` | AND | `0b11101111 & 0b00000001 = 0b00000001` |
| `\|` | OR | `0b11101111 \| 0b00000001 = 0b11101111` |
| `~` | NOT | `~0b11101111 = 0b00010000` |
| `<<`, `>>` | shift | `0b11100000 >> 3 = 0b00011100` |
`a &= b` ≡ `a = a & b`, `a |= b` ≡ `a = a | b`.
(`&` og `|` er bitvise; `&&` og `||` er logiske.)

## 7. De tre bit-idiomer
```c
PORTB |=  (1<<4);        // sæt bit 4
PORTB &= ~(1<<4);        // nulstil bit 4
if (PINB & (1<<5)) { }   // test bit 5
```
**Hvorfor `~(1<<4)`?** `1<<4 = 00010000`; `~` giver `11101111`, en maske der nulstiller præcis bit 4. I C er *alt forskelligt fra nul* TRUE.
`#define LED 7` + `(1<<LED)` giver læselig kode, og maskinkoden bliver den samme.

## 8. Slide-eksempler
```c
DDRA = 0; DDRB = 0xFF;
while(1) { if ((PINA & 0b00000010) == 0) PORTB = 17; else PORTB = 117; }
```
SW1 trykket (bit 1 = 0, active low) → PORTB = 17 (`0b00010001`), ellers 117 (`0b01110101`).
```c
PORTB = PORTB | 0b00010000;   PORTB = PORTB & 0b11101111;
```
Sætter og nulstiller bit 4 hele tiden → PB4 blinker så hurtigt, at LED'en ser svagt tændt ud.

## 9. Debug
Før simulering: Optimization = "Optimize debugging experience" eller "None".

## 10. Fælder
- Mellemresultat i for lille type (se afsnit 3).
- Delay-metode ↔ forkert optimeringsniveau.
- `&` i stedet for `&&` (og omvendt).
- `PORTB = PORTB | x;` ≠ ændring af kun én bit, hvis x ikke er en maske.
- Variabelnavn der starter med tal / indeholder mellemrum / er et C-nøgleord.
