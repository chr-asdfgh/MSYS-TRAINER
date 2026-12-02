// Reference data for the "Opslag" page. src: 'noter' = from the study notes,
// 'databog' = ATmega2560 datasheet / AVR instruction set manual, 'C' = the C standard / avr-gcc.
(function (g) {
  'use strict';

  const prefixes = {
    title: 'Talpræfikser',
    head: ['Skrivemåde', 'System', 'Eksempel', 'Kilde'],
    rows: [
      ['`0b…`', 'binær', '`0b01101011`', 'noter'],
      ['`0x…` (eller `$…` i assembly)', 'hex', '`0x6B`, `$6B`', 'noter'],
      ['(intet præfiks)', 'decimal', '`107`', 'noter'],
      ['`\'A\'`', 'ASCII-tegn (C)', '`\'A\'` = 65, `\'0\'` = 48, `\'\\n\'` = 10', 'noter'],
    ],
  };

  const cTypes = {
    title: 'C: variabeltyper på AVR',
    head: ['Type', 'Bit', 'Område', 'Bemærk', 'Kilde'],
    rows: [
      ['`uint8_t`', '8', '0 … 255', 'Brug den mindste type der passer (hurtigst, mindst RAM)', 'noter'],
      ['`int8_t`', '8', '−128 … 127', '2-komplement', 'noter'],
      ['`uint16_t`', '16', '0 … 65 535', '= `unsigned int` på AVR', 'noter'],
      ['`int16_t`', '16', '−32 768 … 32 767', '= `int` på AVR (kun 16 bit!)', 'noter'],
      ['`uint32_t`', '32', '0 … 4 294 967 295', '= `unsigned long`', 'noter'],
      ['`int32_t`', '32', '−2 147 483 648 … 2 147 483 647', '= `long`', 'noter'],
      ['`char`', '8', '−128 … 127', 'Signed på avr-gcc. Strenge er `char`-arrays afsluttet med 0', 'C'],
      ['`float` / `double`', '32', '≈ ±3,4·10³⁸, ca. 7 cifre', 'avr-gcc: `double` er også 32 bit som standard. Langsomt uden FPU', 'C'],
      ['`volatile`', '–', '–', 'Variabler delt mellem ISR og hovedprogram skal være `volatile`', 'noter'],
      ['`const`', '–', '–', 'Kan ikke ændres efter initialisering', 'C'],
    ],
    notes: [
      'Mellemresultater regnes i den største af operandernes typer, mindst `int` (16 bit): `10 * y` med `uint16_t y` kan løbe over, selvom resultatet gemmes i en `uint32_t` (noter L10 §3).',
      'Integer promotion: `uint8_t` og `int8_t` laves om til `int` før regning, så `uint8_t a = 200, b = 100; uint16_t c = a + b;` giver 300 (C).',
      'Stor → lille type: de mest betydende bits mistes. `uint8_t y = 12345;` giver 57 (noter L10 §2).',
    ],
  };

  const cOperators = {
    title: 'C: operatorer (højeste prioritet først)',
    head: ['Prioritet', 'Operator', 'Betydning', 'Eksempel', 'Kilde'],
    rows: [
      ['1', '`()` `[]` `->` `.` `x++` `x--`', 'kald, array, struct, efter-tæl', '`s[0]`, `i++`', 'C'],
      ['2', '`!` `~` `-` `++x` `--x` `*` `&` `(type)` `sizeof`', 'NOT, bit-NOT, minus, før-tæl, pointer, adresse, cast', '`~(1<<4)` = `0b11101111`', 'noter'],
      ['3', '`*` `/` `%`', 'gange, heltalsdivision, rest', '`17 / 5` = 3, `17 % 5` = 2', 'C'],
      ['4', '`+` `-`', 'plus, minus', '', 'C'],
      ['5', '`<<` `>>`', 'skift venstre/højre', '`1<<5` = `0b00100000`, `0b11100000 >> 3` = `0b00011100`', 'noter'],
      ['6', '`<` `<=` `>` `>=`', 'sammenligning', '', 'C'],
      ['7', '`==` `!=`', 'lig med, forskellig fra', '', 'C'],
      ['8', '`&`', 'bitvis AND', '`PINB & (1<<5)`', 'noter'],
      ['9', '`^`', 'bitvis XOR (toggle)', '`PORTB ^= (1<<2)`', 'C'],
      ['10', '`|`', 'bitvis OR', '`PORTB | 0b00010000`', 'noter'],
      ['11', '`&&`', 'logisk AND', '`if (a && b)`', 'noter'],
      ['12', '`||`', 'logisk OR', '', 'noter'],
      ['13', '`? :`', 'betinget udtryk', '`x = (a > b) ? a : b;`', 'C'],
      ['14', '`=` `+=` `-=` `*=` `/=` `%=` `&=` `|=` `^=` `<<=` `>>=`', 'tildeling', '`a |= b` ≡ `a = a | b`', 'noter'],
      ['15', '`,`', 'komma', '', 'C'],
    ],
    notes: [
      '**Fælde:** `==` binder stærkere end `&`. `UCSR0A & 0b10000000 == 0` betyder `UCSR0A & (0b10000000 == 0)` = altid 0. Skriv `(UCSR0A & 0b10000000) == 0` (noter L17-18, slide 504).',
      '`&` og `|` er bitvise, `&&` og `||` er logiske. I C er alt forskelligt fra 0 TRUE (noter L10).',
    ],
  };

  const cIdioms = {
    title: 'C: bit-idiomer',
    head: ['Mål', 'Kode', 'Kilde'],
    rows: [
      ['Sæt bit n', '`PORTB |= (1<<n);`', 'noter'],
      ['Nulstil bit n', '`PORTB &= ~(1<<n);`', 'noter'],
      ['Toggle bit n', '`PORTB ^= (1<<n);`', 'C'],
      ['Test bit n', '`if (PINB & (1<<n)) { }`', 'noter'],
      ['Vent mens bit n = 0', '`while ((REG & (1<<n)) == 0) {}`', 'noter'],
      ['Nulstil interrupt-/timerflag', '`TIFR0 = (1<<TOV0);` (skriv 1, brug `=`, ikke `|=`)', 'noter'],
      ['Flere bits på én gang', '`TCCR1B = (1<<WGM12)|(1<<CS11)|(1<<CS10);`', 'noter'],
    ],
  };

  // Assembly instructions. flags: which SREG flags change. cyc: slide values; real: ATmega2560 if different.
  const asmGroups = [
    {
      group: 'Dataflytning',
      rows: [
        ['`LDI Rd,K`', 'Rd ← K (konstant)', '–', '1', '', 'Kun R16–R31', 'noter'],
        ['`MOV Rd,Rr`', 'Rd ← Rr', '–', '1', '', '', 'noter'],
        ['`CLR Rd`', 'Rd ← 0 (= EOR Rd,Rd)', 'Z=1 N=0 V=0 S=0', '1', '', '', 'noter'],
        ['`SER Rd`', 'Rd ← 0xFF', '–', '1', '', 'Kun R16–R31', 'noter'],
        ['`IN Rd,A`', 'Rd ← I/O(A)', '–', '1', '', 'I/O-adresse 0x00–0x3F', 'noter'],
        ['`OUT A,Rr`', 'I/O(A) ← Rr', '–', '1', '', 'I/O-adresse 0x00–0x3F', 'noter'],
        ['`LDS Rd,k`', 'Rd ← data(k)', '–', '2', '', 'Hele adresserummet (fx PORTH, TCCR1B)', 'noter'],
        ['`STS k,Rr`', 'data(k) ← Rr', '–', '2', '', 'Hele adresserummet', 'noter'],
        ['`PUSH Rr`', 'stack ← Rr, SP − 1', '–', '2', '', 'LIFO', 'databog'],
        ['`POP Rd`', 'SP + 1, Rd ← stack', '–', '2', '', '', 'databog'],
        ['`LD`/`ST Rd,X`', 'indirekte via X/Y/Z', '–', '2', '', 'X = R27:R26, Y = R29:R28, Z = R31:R30', 'databog'],
      ],
    },
    {
      group: 'Aritmetik',
      rows: [
        ['`ADD Rd,Rr`', 'Rd ← Rd + Rr', 'Z C N V S H', '1', '', '', 'noter'],
        ['`ADC Rd,Rr`', 'Rd ← Rd + Rr + C', 'Z C N V S H', '1', '', 'Høj byte ved 16-bit addition', 'noter'],
        ['`SUB Rd,Rr`', 'Rd ← Rd − Rr', 'Z C N V S H', '1', '', '', 'noter'],
        ['`SUBI Rd,K`', 'Rd ← Rd − K', 'Z C N V S H', '1', '', 'Kun R16–R31', 'noter'],
        ['`SBC`/`SBCI`', 'Rd ← Rd − Rr − C', 'Z C N V S H', '1', '', '', 'noter'],
        ['`INC Rd`', 'Rd ← Rd + 1', 'Z N V S (ikke C)', '1', '', '', 'noter'],
        ['`DEC Rd`', 'Rd ← Rd − 1', 'Z N V S (ikke C)', '1', '', '', 'noter'],
        ['`NEG Rd`', 'Rd ← −Rd (2-komplement)', 'Z C N V S H', '1', '', '', 'noter'],
        ['`ADIW`/`SBIW Rd,K`', '16-bit ± K (R25:R24 … R31:R30)', 'Z C N V S', '2', '', 'K = 0–63', 'databog'],
        ['`CP Rd,Rr` / `CPI Rd,K`', 'Rd − Rr, kun flag', 'Z C N V S H', '1', '', 'Bruges før BRxx', 'noter'],
      ],
    },
    {
      group: 'Logik og skift',
      rows: [
        ['`AND`/`ANDI`', 'bitvis AND (nulstil bits)', 'Z N V=0 S', '1', '', 'ANDI kun R16–R31', 'noter'],
        ['`OR`/`ORI`', 'bitvis OR (sæt bits)', 'Z N V=0 S', '1', '', 'ORI kun R16–R31', 'noter'],
        ['`EOR Rd,Rr`', 'bitvis XOR (toggle)', 'Z N V=0 S', '1', '', '', 'noter'],
        ['`COM Rd`', 'Rd ← ~Rd (1-komplement)', 'Z C=1 N V=0 S', '1', '', '', 'noter'],
        ['`LSL Rd`', 'skift venstre, bit 7 → C (× 2)', 'Z C N V S H', '1', '', '', 'noter'],
        ['`LSR Rd`', 'skift højre, bit 0 → C (÷ 2 unsigned)', 'Z C N=0 V S', '1', '', '', 'noter'],
        ['`ASR Rd`', 'skift højre, bit 7 bevares (÷ 2 signed)', 'Z C N V S', '1', '', '', 'noter'],
        ['`ROL Rd`', 'rotér venstre gennem C', 'Z C N V S H', '1', '', '', 'noter'],
        ['`ROR Rd`', 'rotér højre gennem C', 'Z C N V S', '1', '', '', 'noter'],
        ['`SWAP Rd`', 'byt høj/lav nibble', '–', '1', '', '`0xA5` → `0x5A`', 'noter'],
      ],
    },
    {
      group: 'Hop, kald og løkker',
      rows: [
        ['`RJMP k`', 'hop (relativt)', '–', '2', '', '', 'noter'],
        ['`JMP k`', 'hop (absolut, hele flash)', '–', '3', '', '', 'noter'],
        ['`BRNE k`', 'hop hvis Z = 0', '–', '2/1', '', '2 hvis hoppet tages, 1 hvis ikke', 'noter'],
        ['`BREQ k`', 'hop hvis Z = 1', '–', '2/1', '', '', 'noter'],
        ['`BRLO`/`BRCS k`', 'hop hvis C = 1 (unsigned <)', '–', '2/1', '', '', 'databog'],
        ['`BRSH`/`BRCC k`', 'hop hvis C = 0 (unsigned ≥)', '–', '2/1', '', '', 'databog'],
        ['`BRLT k` / `BRGE k`', 'hop hvis S = 1 / S = 0 (signed < / ≥)', '–', '2/1', '', '', 'databog'],
        ['`BRMI k` / `BRPL k`', 'hop hvis N = 1 / N = 0', '–', '2/1', '', '', 'databog'],
        ['`RCALL k`', 'kald subrutine (relativt)', '–', '3', '4', 'Returadresse på stacken', 'noter'],
        ['`CALL k`', 'kald subrutine (absolut)', '–', '4', '5', '', 'noter'],
        ['`RET`', 'retur fra subrutine', '–', '4', '5', 'Slidequiz s. 105 bruger 4', 'noter'],
        ['`RETI`', 'retur fra ISR, sætter I = 1', 'I', '4', '5', '', 'noter'],
      ],
    },
    {
      group: 'Bit og skip',
      rows: [
        ['`SBI A,b`', 'sæt bit b i I/O-register', '–', '2', '', 'Kun I/O-adresse 0x00–0x1F', 'noter'],
        ['`CBI A,b`', 'nulstil bit b i I/O-register', '–', '2', '', 'Kun I/O-adresse 0x00–0x1F', 'noter'],
        ['`SBIC A,b`', 'spring over næste, hvis bit = 0', '–', '1/2/3', '', '1 = intet spring, 2/3 = spring over 1-/2-ords instruktion', 'noter'],
        ['`SBIS A,b`', 'spring over næste, hvis bit = 1', '–', '1/2/3', '', '', 'noter'],
        ['`SBRC`/`SBRS Rr,b`', 'som SBIC/SBIS, men på et register', '–', '1/2/3', '', '', 'databog'],
        ['`SEI` / `CLI`', 'interrupts til / fra (I-flag)', 'I', '1', '', 'I C: `sei()` / `cli()`', 'noter'],
        ['`NOP`', 'ingenting (1 cyklus)', '–', '1', '', 'Bruges i delay-løkker', 'noter'],
      ],
    },
  ];

  const sreg = {
    title: 'Statusregister SREG (bit 7 … 0)',
    head: ['Bit', 'Flag', 'Betydning', 'Kilde'],
    rows: [
      ['7', '**I**', 'Global interrupt enable (`SEI`/`CLI`)', 'noter'],
      ['6', 'T', 'Bit-lager til `BST`/`BLD`', 'noter'],
      ['5', 'H', 'Half carry (mente fra bit 3 til 4)', 'noter'],
      ['4', 'S', 'Sign = N ⊕ V (rigtigt fortegn ved signed sammenligning)', 'noter'],
      ['3', 'V', '2-komplement overflow (signed)', 'noter'],
      ['2', '**N**', 'Negativt resultat (bit 7 = 1)', 'noter'],
      ['1', '**Z**', 'Resultatet blev 0', 'noter'],
      ['0', '**C**', 'Carry / mente (unsigned overflow)', 'noter'],
    ],
    notes: ['Kun instruktioner der bruger ALU\'en ændrer flag. `MOV`, `LDI`, `IN`, `OUT`, `LDS`, `STS` ændrer ingen (noter L05-06).'],
  };

  const directives = {
    title: 'Assembler-direktiver og registre',
    head: ['Navn', 'Betydning', 'Kilde'],
    rows: [
      ['`.EQU navn = værdi`', 'Konstant, kan ikke ændres', 'noter'],
      ['`.SET navn = værdi`', 'Konstant, kan ændres senere', 'noter'],
      ['`.INCLUDE "m2560def.inc"`', 'Henter navne som DDRB, SPH, SREG', 'noter'],
      ['`.ORG adresse`', 'Placér den følgende kode på en bestemt adresse (fx vektortabellen)', 'databog'],
      ['`.DEF navn = Rn`', 'Giv et register et navn', 'databog'],
      ['`HIGH(x)` / `LOW(x)`', 'Høj/lav byte af en 16-bit værdi, fx `LDI R16,HIGH(RAMEND)`', 'noter'],
      ['R0–R31', 'Arbejdsregistre. LDI, SER, SUBI, ANDI, ORI, CPI virker kun på R16–R31', 'noter'],
      ['X, Y, Z', 'Pointerregistre: R27:R26, R29:R28, R31:R30', 'databog'],
      ['SP (SPH:SPL)', 'Stack pointer: peger på næste ledige plads, stacken vokser nedad', 'noter'],
    ],
  };

  const io = {
    title: 'Adresser: hvilken instruktion må bruges?',
    head: ['Område', 'Data-adresse', 'Instruktioner', 'Kilde'],
    rows: [
      ['Registre R0–R31', '0x0000–0x001F', 'alle registerinstruktioner', 'noter'],
      ['Standard I/O (fx PORTB, DDRB, PINB, TIFR0)', '0x0020–0x005F (I/O 0x00–0x3F)', '`IN`/`OUT` (1 cyklus); `SBI`/`CBI`/`SBIC`/`SBIS` kun I/O 0x00–0x1F', 'noter'],
      ['Udvidet I/O (fx PORTH–L, TCCR1A/B, TIMSKn, UBRRn, ADCSRA, EICRA)', '0x0060–0x01FF', 'kun `LDS`/`STS` (2 cyklusser)', 'noter'],
      ['Intern SRAM', '0x0200–0x21FF', '`LDS`/`STS`, `LD`/`ST`, stacken', 'noter'],
    ],
  };

  const api = { prefixes, cTypes, cOperators, cIdioms, asmGroups, sreg, directives, io };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (g.APP = g.APP || {}).referenceData = api;
})(this);
