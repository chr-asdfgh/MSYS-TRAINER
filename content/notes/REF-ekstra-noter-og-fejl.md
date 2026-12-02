# Reference – Ekstra noter (AVR-regneark/studienoter) og kendte fejl i dem

> Kilde: fire uofficielle Word-noter (gratis studienoter) + timer-noten "Mega2560 Timers". **[ny]** = min tilføjelse. Brug dem som genopfriskning, men **tjek mod slides/databog**, da de indeholder fejl (liste nederst).

## 1. Tal og koder (fra "AVR Microcontroller and Embedded Systems")
- Samme tal, fire skrivemåder: `0b01001100 = 0x4C = 76 = 'L'`.
- Bitvægte: 1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024.
- Datastørrelser: bit, nibble (4 bit), byte (8), word (16). KB = 2¹⁰ byte.
- **ASCII-tricks:** ASCII-ciffer → tal: `AND 0x0F` (fjern øvre nibble '3'). Tal → ASCII-ciffer: `OR 0x30`. Stort ↔ lille bogstav: skift **bit 5** (`OR 0x20` giver lille, `AND 0xDF` giver stort).
- 2's complement: invertér alle bits og læg 1 til. Området for 8 bit er −128…+127; D7 er fortegnsbit.
- Overflow ved signed addition (to tal med samme fortegn giver forkert fortegn): tjek **V-flaget** (og N).
- XOR (`EOR`) af to ens værdier giver 0 → hurtig test af ens værdier / nulstilling.
- `LSL` = ×2, `LSR` = ÷2 (unsigned), `ASR` = ÷2 med bevaret fortegn.

## 2. Arkitektur og hukommelse
- Tre busser: data (hent/send data), adresse (find enhed), kontrol (read/write).
- CPU: registre (midlertidig lagring), **ALU** (aritmetik og logik), programtæller (adresse på næste instruktion), instruktionsdekoder.
- **Von Neumann:** samme bus → langsommere. **Harvard (AVR):** adskilte busser → hurtigere.
- Hukommelse: ROM-typer (PROM, EPROM, EEPROM, Flash, Mask ROM) til program, RAM (SRAM, DRAM, NV-RAM) til data.
- AVR-dataområdet består af: generelle registre (til ALU'en), specialregistre (I/O), intern SRAM (scratchpad).
- SREG: **I** global interrupt enable · **T** bit-copy · **H** halv-carry (BCD) · **S** sign · **V** 2's complement overflow · **N** negativ · **Z** nul · **C** carry.
- Filer fra Build: **.map** (adresser), **.lss/list** (assembly-listing), **.hex** (maskinkode i Intel-hex, little-endian). Record type 00 = data, 01 = sidste linje.
- Stack: `PUSH` skriver og dekrementerer SP, `POP` inkrementerer SP og læser. LIFO. Mega2560: RAMEND = 0x21FF.

## 3. Porte og kode
- DDRx: 0x00 = indgange, 0xFF = udgange. **PORTA–PORTG bruger IN/OUT, PORTH–PORTL bruger LDS/STS.**
- `IN R16,PINA` læser, `OUT PORTB,R16` skriver.
- To registre i en løkke: max 255 × 255 = 65 025 gennemløb.
- C: `#define F_CPU 16000000`, `#include <util/delay.h>` (kræver optimering ≠ None), `_delay_ms()`, `_delay_us()`.
- Typecast: `z = x + (10 * (unsigned long)y);` — castes y *før* gangen, ellers løber det over i 16 bit.
- Bitoperationer: AND nulstiller, OR sætter, EOR (XOR) toggler/tester, `~(1<<7) = 0b01111111`.
- `<stdlib.h>`: `itoa()` osv. til tal ↔ tekst.
- Checksum-byte: en ekstra byte, der gør det muligt at opdage korrupte data.

## 4. Interrupt og kommunikation (hurtigoversigt)
- Lokalt enable: `TIMSKn = (1<<TOIEn)` (overflow), `TIMSKn = (1<<OCIEnx)` (compare), `EIMSK |= (1<<INTn)`, `UCSRnB` med `RXCIEn`/`UDRIEn`. Globalt: `sei()`/`cli()`.
- ISR skrives uden for `main()`: `ISR(vektornavn) { ... }`. `sei()` i ISR'en tillader nesting.
- **Vektornavne:** INT0_vect…INT7_vect, PCINT0_vect…PCINT2_vect, TIMERn_COMPA/COMPB/OVF_vect (+ CAPT/COMPC for 16 bit), USARTn_RX_vect/TX_vect/UDRE_vect.
- Eksterne interrupt-ben: INT0 = PD0, INT1 = PD1, INT2 = PD2 (SW2), INT3 = PD3 (SW3), INT4–INT7 = PE4–PE7. EIFR sættes/nulstilles automatisk i ISR'en.
- UART: **enable sender** `UCSRnB = (1<<TXENn)`, **8 bit** `UCSRnC = (1<<UCSZn1)|(1<<UCSZn0)`, baud `UBRRn`, vent `while(!(UCSRnA & (1<<UDREn)))`, send `UDRn = x`. Modtag: `RXENn`, vent på `RXCn`, læs `UDRn`.
- Baud: `UBRR = 1 MHz / BAUD − 1` ved 16 MHz. Længere kabel → lavere baud.
- **ADC:** opløsning = V_ref / 2ⁿ · D_out = V_in / trin. **Successiv approximation** (eksempel: 1 V, trin 10 mV → 100 = 0b01100100 ved at afprøve bit 7 → bit 0). ADC-clock 50–200 kHz. Normal konvertering 13 cyklusser = 104 µs → 9615 målinger/s; auto-triggeret 13,5 cyklusser = 108 µs → 9259/s; differentiel 2,5× 14 cyklusser = 112 µs → 8928/s.
- ADC-registre: ADEN, ADSC, ADATE, ADIF, ADIE, ADPS2:0 i ADCSRA; REFS1:0 (01 = AVCC), ADLAR, MUX i ADMUX; trigger-kilde ADTS2:0 i ADCSRB.

## 5. Assemblyinstruktioner nævnt i notene
- **Datatransport:** LDI, LDS, STS, IN, OUT, MOV, PUSH, POP. `LDS Rd,K` kopierer en byte fra datahukommelsen til et register.
- **ALU:** ADD, ADC, ADIW, SUB, SBC, SUBI, SBCI, SBIW, MUL, MULS, MULSU, INC, DEC, AND, ANDI, OR, ORI, EOR, COM, NEG.
- **Forgrening:** TST, CP, CPI, BREQ, BRNE, BRSH, BRLO, BRCC, BRCS, BRMI, BRPL, BRVC, BRVS, BRGE, BRLT, RJMP, JMP, CALL, RET, NOP.
- **Bit:** CLI, SEI, CLR, SER, SBI, CBI, SBIC, SBIS, CLC, SEC, ROR, ROL, LSL, LSR, ASR, SWAP.
- Direktiver: `.EQU` (konstant), `.ORG` (startadresse), `.INCLUDE "M2560DEC.INC"`.
- **Immediate-instruktioner (LDI, SUBI, CPI, ANDI, ORI, SER) virker kun på R16–R31.**

## 6. Kendte fejl i de uofficielle noter (tjek mod slides/databog)
| Hvor | Hvad der står | Korrekt |
|---|---|---|
| Prescaler-tabellen | N = 32 og 128 vises som generelle | Findes **kun på Timer 2** |
| Prescaler-tabellen | Række 128: "16 MHz / 64 = 125 kHz" | 16 MHz / **128** = 125 kHz |
| OC-pins | Timer 3: PE5, PE6, PE7 · Timer 4: PH5–PH7 · Timer 5: PL5–PL7 | Timer 3: **PE3, PE4, PE5** · Timer 4: **PH3–PH5** · Timer 5: **PL3–PL5** |
| ADC-trigger | "ASTS2:0" | Hedder **ADTS2:0** |
| Forgrening | "BRML" | Hedder **BRMI** (branch if minus) |
| Vektornavn | "TIMVER0_COMPB_vect" | **TIMER0_COMPB_vect** |
| Lektion 1-noten | "ALU: If-else" | ALU laver aritmetik og logik. Beslutninger (if/else) bliver til hop, der aflæser ALU'ens flag |
| Lektion 2-noten | "AVR står for Advanced Virtual RISC" | AVR er ikke officielt en forkortelse (Atmel har aldrig defineret den) |
| "Mega2650 Timers" (titel) | 2650 | Chippen hedder **ATmega2560** |
| Slide 504 / slide 25 vs 422 | se L17–18 og L03–04 | (kendt fra tidligere) |
