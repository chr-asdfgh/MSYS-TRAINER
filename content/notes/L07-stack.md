# Lektion 7 – Stacken

> Kilde: slides s. 114–125. **[ny]** = min uddybning.

## 1. Hvad og hvorfor
Stacken er et stykke SRAM, der bruges som "midlertidigt lager" i *sidst-ind-først-ud*-rækkefølge (LIFO). Den bruges til (1) dine egne PUSH/POP og (2) **automatisk** til at huske returadresse ved CALL og interrupt.

## 2. Stack pointer
`SP` = `SPH:SPL` (16 bit) peger på næste *ledige* plads. **Navnet [ny]:** SP = *Stack Pointer*, SPH/SPL = dens *High*/*Low* byte. **Stacken vokser nedad:**
- `PUSH` skriver og **dekrementerer** SP
- `POP` **inkrementerer** SP og læser

**SP skal initialiseres** før brug (ellers peger den et tilfældigt sted). Mega2560: `RAMEND = 0x21FF`.
```
LDI R16, HIGH(RAMEND)
OUT SPH, R16
LDI R16, LOW(RAMEND)
OUT SPL, R16
```

## 3. PUSH/POP
```
LDI R20,0x10
LDI R21,0x20
LDI R22,0x30
PUSH R20
PUSH R21
PUSH R22
POP  R21      ; R21 = 0x30
POP  R0       ; R0  = 0x20
POP  R20      ; R20 = 0x10
```
**Husk LIFO:** sidst skubbet ind kommer først ud. **Slide-quiz (s. 119):** `PUSH R30; PUSH R31; POP R30; POP R31` *bytter* R30 og R31 (R30 = 31, R31 = 30).

## 4. CALL / RET
`CALL label` gemmer adressen på næste instruktion på stacken og hopper. `RET` henter den og fortsætter. Det er derfor stacken skal være sat op, *før* du kalder subrutiner. `RCALL` er den relative (kortere) variant.

**Returadressen [ny]:** er adressen på instruktionen *efter* kaldet. Flash adresseres i ord (2 byte). `CALL`, `JMP`, `LDS` og `STS` fylder **2 ord**, næsten alt andet fylder 1 ord. Derfor:
- `CALL` på adresse 0x0100 → returadresse **0x0102**
- `RCALL` på adresse 0x0100 → returadresse **0x0101**

`RJMP`/`RCALL` når kun −2048…+2047 ord fra PC. `JMP`/`CALL` når hele Flash.
Flere niveauer: SP holder styr på toppen = nuværende returadresse. **Risiko for stack overflow** ved dybe kald/rekursion.
*(Slides regner 2 bytes pr. kald. På Mega2560 med 22-bit PC er det reelt 3 bytes [ny].)*

## 5. Fælder
- SP ikke initialiseret.
- POP i forkert rækkefølge (giver byttede registre).
- PUSH uden tilsvarende POP → SP ryger forkert, `RET` hopper et tilfældigt sted hen.
- Stack overflow (stack møder variabler).
