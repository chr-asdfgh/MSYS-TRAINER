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

## 8. Fælder
- Forveksle COM og NEG.
- LSR på negativt tal (giver stort positivt tal), brug ASR.
- Glemme ADC ved 16 bit.
- At læse V/C forkert: **C for unsigned, V for signed**.
- Bruge AND til at sætte bit, eller OR til at nulstille.
