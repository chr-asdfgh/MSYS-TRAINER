# Lektion 2 – Talsystemer

> Kilde: slides s. 1–16. **[ny]** = min uddybning.

## 1. Hvorfor?
Microcontrolleren kender kun bits. Registre er 8 bit, og vi skriver deres indhold i binært, hexadecimalt eller decimalt, alt efter hvad der er mest læseligt. Det er *samme tal* i tre skrivemåder.

## 2. Positionstal
Et tals værdi = sum af (ciffer · grundtal^position), talt fra højre fra 0.
- Decimal (g = 10): 217 = 2·10² + 1·10¹ + 7·10⁰
- Binær (g = 2): 0b00010100 = 1·2⁴ + 1·2² = 16 + 4 = **20**
- Hexadecimal (g = 16, A=10 … F=15)

## 3. Skrivemåde i Microchip Studio (og C)
| Præfiks | System | Eksempel |
|---|---|---|
| `0b` | binær | `0b01101011` |
| `0x` (eller `$` i assembly) | hex | `0x6B` |
| (intet) | decimal | `107` |
Alle tre er det samme tal: `0b01101011 = 0x6B = 107`.

## 4. Konvertering
**Decimal → binær:** divider med 2 gentagne gange og skriv resten bagfra, eller træk de største 2-potenser fra: 217 = 128 + 64 + 16 + 8 + 1 → `0b11011001`.
**Binær ↔ hex:** *hver gruppe på 4 bit = ét hex-ciffer.* Det er derfor hex bruges.
`1101 1001` → D 9 → `0xD9`. Det er også 217.
Hex-cifre: A=10, B=11, C=12, D=13, E=14, F=15.

**Hurtig huskeregel [ny]:** 8,4,2,1 over hver nibble: 1101 = 8+4+1 = 13 = D; 1001 = 8+1 = 9.

## 5. Binær addition
Som decimal addition, men mente allerede ved 1+1 = 10₂.
```
  0 0 1 1 0 1 0 1   (53)
+ 0 0 0 1 1 0 1 1   (27)
= 0 1 0 1 0 0 0 0   (80)
```
**Overflow [ny]:** 8 bit kan højst rumme 255. 200 + 100 = 300 → resultatet bliver 44 (300 − 256) og carry = 1.

## 6. Fælder
- Forveksle `0x10` (16) med `10` (ti) eller `0b10` (2).
- Glemme at læse hex-cifre fra venstre som *høj* nibble.
- Tro at et bitmønster "har" en værdi uden at kende kodningen (unsigned/signed, se lektion 9).
