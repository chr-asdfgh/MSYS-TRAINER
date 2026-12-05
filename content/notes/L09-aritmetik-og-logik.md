# Lektion 9 – Aritmetiske og logiske instruktioner

> Kilde: slides s. 157–205. **[ny]** = min uddybning.

## 1. Samme hardware, forskellig fortolkning
Et bitmønster betyder ingenting uden en kodning. `0b10001000` er **136** (unsigned) eller **−120** (2-komplement).
Samme ADD-instruktion bruges til begge, **det er kun vores tolkning, der ændres.**

## 2. Fortegnskodninger
| Kodning | −5 i 8 bit | Regel |
|---|---|---|
| Signed magnitude | `0b10000101` | MSB = fortegn, to nuller |
| 1-komplement | `0b11111010` | inverter alle bits, to nuller |
| **2-komplement** | `0b11111011` | inverter alle bits, **læg 1 til** |
**2-komplement bruges i praksis.** 8-bit område: −128 … +127. `0b10000000` = −128. 3 bit: −4…+3.

**Hvorfor 2-komplement?** Addition og subtraktion virker uden speciel håndtering, og der er kun ét nul.

## 3. Overflow
- **Unsigned:** carry ud (C = 1) betyder, at resultatet ikke kan være i 8 bit.
- **Signed:** **V-flaget** angiver overflow. 100 + 100 = 200 > 127 → V = 1 (resultatet læses som −56). C er irrelevant for signed.

## 4. Addition og subtraktion
`ADD Rd,Rr`, **`ADC Rd,Rr`** (med carry), `SUB`, `SUBI`, `SBC`, `SBCI`.
**16 bit addition** (R21:R20 + R23:R22):
```
ADD R20,R22   ; lav byte
ADC R21,R23   ; høj byte + carry
```
**Hvorfor ADC?** Carry fra lav byte skal med ind i høj byte.
Subtraktion i hardware: *tag 2-komplement af tallet, læg sammen, inverter carry.*

## 5. Logik og bit-manipulation
| Mål | Instruktion | Eksempel (bit 7 i R16) |
|---|---|---|
| **Nulstil** bit | `AND` med maske hvor bit = 0 | `LDI R17,0b01111111` / `AND R16,R17` |
| **Sæt** bit | `OR` med maske hvor bit = 1 | `LDI R17,0b10000000` / `OR R16,R17` |
| **Toggle** bit | `EOR` (XOR) | `LDI R17,0b10000000` / `EOR R16,R17` |
Konstant-varianter: `ANDI`, `ORI`. Huskeregel: **AND nulstiller, OR sætter, EOR inverterer.**

**Hvorfor? Kig på én bit ad gangen [ny]**

AND, OR og EOR regner hver bitposition for sig: bit 0 med bit 0, bit 1 med bit 1 osv. Der er ingen mente mellem bits. Masken er derfor en "styrebit" for hver position:

| | maskebit = 0 | maskebit = 1 |
|---|---|---|
| **AND** | x AND 0 = **0** → nulstil | x AND 1 = **x** → behold |
| **OR** | x OR 0 = **x** → behold | x OR 1 = **1** → sæt |
| **EOR** | x EOR 0 = **x** → behold | x EOR 1 = **ikke x** → inverter |

- **AND giver kun 1, når *begge* bits er 1.** Et 0 i masken kan aldrig give 1, så den bit bliver 0. Et 1 i masken lader x bestemme: 1 AND 1 = 1, 0 AND 1 = 0.
- **OR giver 1, når *mindst én* bit er 1.** Et 1 i masken giver altid 1. Et 0 i masken lader x bestemme.
- **EOR giver 1, når bits er *forskellige*.** Mod 1 er 0 forskellig (→ 1) og 1 ens (→ 0), så x vendes. Mod 0 er resultatet bare x.

Eksempler med samme R16 = `1011 0110` og en maske, der rammer den nederste nibble:
```
AND (nulstil bit 0-3)        OR (sæt bit 0-3)             EOR (inverter bit 0-3)
  R16   = 1011 0110            R16   = 1011 0110            R16   = 1011 0110
  maske = 1111 0000            maske = 0000 1111            maske = 0000 1111
  AND   = 1011 0000            OR    = 1011 1111            EOR   = 1011 1001
          ^^^^ ^^^^                    ^^^^ ^^^^                    ^^^^ ^^^^
          |    maske 0 -> 0            |    maske 1 -> 1            |    maske 1 -> vendt
          maske 1 -> kopieret          maske 0 -> kopieret          maske 0 -> kopieret
```
Den øverste nibble (`1011`) kommer uændret igennem alle tre, fordi masken dér er "behold" (1 for AND, 0 for OR og EOR). Kun de bits, masken peger på, ændres.

Samme regel med én bit, som i tabellen ovenfor (bit 7):
```
  R16   = 1011 0110     R16   = 0011 0110     R16   = 1011 0110
  maske = 0111 1111     maske = 1000 0000     maske = 1000 0000
  AND   = 0011 0110     OR    = 1011 0110     EOR   = 0011 0110
          ^ bit 7 -> 0          ^ bit 7 -> 1          ^ bit 7 vendt (1 -> 0)
```
**EOR to gange giver det oprindelige tal:** `1011 1001` EOR `0000 1111` = `1011 0110`. Derfor bruges EOR til at blinke en LED: samme instruktion tænder og slukker skiftevis.

I C er det samme regel med operatorerne `&`, `|` og `^` (se L10 §7): `x &= ~(1<<7)` nulstiller, `x |= (1<<7)` sætter, `x ^= (1<<7)` inverterer.

## 6. Skift og rotation
| Instruktion | Virkning |
|---|---|
| `LSL` | skift venstre, 0 ind, MSB → C. **× 2** |
| `LSR` | skift højre, 0 ind, LSB → C. **÷ 2** (unsigned) |
| `ASR` | højre, MSB bevares. **÷ 2 for signed** (−48 → −24) |
| `ROL`/`ROR` | rotér gennem carry |
| `SWAP` | byt høj/lav nibble (`0xA5` → `0x5A`) |
| `COM` | 1-komplement (inverter) |
| `NEG` | 2-komplement (−x) |
Eksempel ROR (slide 194): start `0x26` (C = 0): efter 3×ROR → `0b10000100`, C = 1.
Eksempel LSR: `0x26` (38) → 19 (C=0) → 9 (C=1) → 4 (C=1): C er resten.

## 7. Sammenligning
`CP Rd,Rr`, `CPI Rd,K` sætter flag som en subtraktion, men gemmer ikke resultatet. Brug efterfulgt af `BREQ`/`BRNE`/…

**Signed eller unsigned branch [ny]:** efter `CP`/`CPI` skal du vælge branch efter, hvordan tallene skal læses (samme tema som §1):

| Hop hvis Rd … Rr | unsigned | signed |
|---|---|---|
| **=** / **≠** | `BREQ` / `BRNE` (Z) | `BREQ` / `BRNE` (Z) |
| **≥** | `BRSH` (C = 0) | `BRGE` (S = 0) |
| **<** | `BRLO` (C = 1) | `BRLT` (S = 1) |

Eksempel: `LDI R16,0x80` / `CPI R16,0x01`. Resultatet 0x80 − 0x01 = 0x7F giver C = 0, N = 0, V = 1, S = N ⊕ V = 1.
- **unsigned:** 128 ≥ 1 → `BRLO` hopper **ikke**, `BRSH` hopper.
- **signed:** −128 < 1 → `BRLT` hopper.

Signed bruger S og ikke N, fordi N alene er forkert, når subtraktionen giver overflow (som her: N = 0, men −128 er mindre end 1).

## 8. Fælder
- Forveksle COM og NEG.
- LSR på negativt tal (giver stort positivt tal), brug ASR.
- Glemme ADC ved 16 bit.
- At læse V/C forkert: **C for unsigned, V for signed**.
- `BRLO`/`BRSH` på signed tal (brug `BRLT`/`BRGE`) [ny].
- Bruge AND til at sætte bit, eller OR til at nulstille.
