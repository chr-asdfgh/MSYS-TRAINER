# Lektion 5–6 – Assembly, statusregister og delays

> Kilde: slides s. 56–113. **[ny]** = min uddybning.

## 1. Instruktionsgrupper
Aritmetisk/logisk (ADD, SUB, INC, DEC, AND, OR…), Branch (hop), Data transfer (LDI, MOV, IN, OUT, LDS, STS, PUSH, POP), Bit/bit-test (SBI, CBI, SBIC, SBIS…).

## 2. De vigtigste instruktioner
**Navnet [ny]:** R0–R31 er de 32 *General Purpose Registers* (arbejdsregistre) inde i CPU'en. Kun R16–R31 kan bruges med konstanter (LDI, SER, SUBI, ANDI, ORI, CPI). Rd = *destination* (resultatet), Rr = *register* (kilden), K = konstant.

| Instruktion | Virkning | Note |
|---|---|---|
| `LDI Rd,K` | Rd = konstant | **kun R16–R31** [ny] |
| `CLR Rd` | Rd = 0 | |
| `SER Rd` | Rd = 0xFF | kun R16–R31 [ny] |
| `MOV Rd,Rr` | Rd = Rr | påvirker ikke SREG |
| `ADD Rd,Rr` | Rd = Rd + Rr | påvirker flag |
| `SUB`, `SUBI Rd,K` | subtraktion | |
| `INC`/`DEC Rd` | ±1 | påvirker Z,N,V (ikke C) |
| `IN Rd,P` / `OUT P,Rr` | I/O ↔ register | 1 cyklus, I/O-adr. 0–63 |
| `LDS`/`STS` | data space ↔ register | **2 cyklusser**, hele adresserummet |

**Eksempel (slide 70):**
```
SER R20        ; R20 = 255
LDI R19,2
LDI R20,200    ; R20 = 200
ADD R20,R19    ; 202
INC R20        ; 203
INC R20        ; 204   → svar 204
```
(SER var en distraktion: den overskrives af LDI.)

## 3. Direktiver
- `.EQU navn = værdi` — konstant, kan **ikke** ændres (immutable)
- `.SET navn = værdi` — kan ændres senere (mutable)
- `.INCLUDE "m2560def.inc"` — henter navne som DDRB, SPH, SREG

## 4. Statusregister SREG (I T H S V N Z C)
**Navnet [ny]:** SREG = *Status Register*. Flagene beskriver resultatet af den sidste ALU-instruktion.

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| SREG | I | T | H | S | V | N | Z | C |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Bittabellen er som i databogen **[ny]**: bit 7 = I, bit 0 = C. Flagene forklaret:

| Flag | Betydning |
|---|---|
| **I** | Global interrupt enable (SEI/CLI) |
| T | Bit-copy-lager (BST/BLD) |
| H | Half carry (mente mellem bit 3 og 4) |
| S | Sign = N ⊕ V |
| V | 2-komplement overflow |
| **N** | Negativt resultat |
| **Z** | Resultatet blev 0 |
| **C** | Carry (mente) |
Kun instruktioner der bruger ALU'en påvirker flagene: `ADD`, `INC`, `DEC`, `CP`… men **ikke** `MOV` og `LDI` (slide 89).

## 5. Branch og cyklusser
`BRNE label` hopper hvis Z = 0. **Cyklusser: 2 hvis hop tages, 1 hvis ikke** (branch penalty). Fra slide 94: `RJMP` 2, `JMP` 3, `CALL`/`RET` 4/5, `CP`/`CPI` 1, `SBIC`/`SBIS` 1/2/3.

## 6. Time delay ved at tælle cyklusser
Standard-mønster:
```
LDI R16,50
AGAIN: NOP      ; 1
       NOP      ; 1
       DEC R16  ; 1
       BRNE AGAIN ; 2 (sidste gang 1)
```
Cyklusser: 1 (LDI) + 49·5 + 4 = **250**. Ved 16 MHz = 15,6 µs.

**Hvorfor "sidste gang 1"?** Når DEC giver 0, tages hoppet ikke, så BRNE koster kun 1.

Indlejret løkke (slide 104): total = 1 + 19·253 + 252 = **5060** cyklusser.

**Slide-quiz (s. 105):** `CLR R17; LDI R18,200; AGAIN: DEC R17; BRNE AGAIN; DEC R18; BRNE AGAIN; RET`. R17 starter på 0, så den indre løkke kører 256 gange (0→255→…→0). Samlet 154005 cyklusser (slidens facit tæller RET = 4).
> ⚠ På en rigtig ATmega2560 koster RET 5 cyklusser (22-bit PC), så reelt 154006. Svarmuligheden 154005 er den, slides forventer.

**Tid:** T = cyklusser / f_cpu. T = 1/f.

## 7. Fælder
- `LDI` på R0–R15 (assemblerfejl).
- Glemme at sidste BRNE kun koster 1.
- Tælle `DEC` med 0 → 256 gennemløb (ikke 0).
- Tro at `MOV`/`LDI` ændrer flag.
- Forveksle `.EQU` og `.SET`.
