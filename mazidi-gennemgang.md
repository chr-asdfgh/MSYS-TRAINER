# Gennemgang: Mazidi-bogen mod noterne

Bog: *The AVR Microcontroller and Embedded Systems: Using Assembly and C* (Mazidi, Naimi, Naimi), Pearson New International Edition. Bogen er skrevet til **ATmega32**; noterne og kurset bruger **ATmega2560**, så registernavne og adresser er tjekket mod Mega2560.

Jeg har sammenlignet bogens kapitler 1–12, 14, 16 og 17 med noterne L02–L19, REF-noterne og spørgsmålsbanken. Kun ting, der er **væsentlige for de emner kurset har**, er med. Intet er ændret endnu.

Jeg kan ikke se slides. Ved hvert punkt står derfor, om jeg tror, det er eksamensrelevant, men det er din vurdering.

---

## 1. ADC-formlen: slides og bogen er uenige (vigtigst)
**Tjekket i slides (merged.pdf), slide 538 "ADC generelt":** `V_res = V_ref / 2^N = 1 LSB` og `V_in / V_ref = ADC_result / (2^N − 1)`. **L19 gengiver altså slides korrekt.** Uenigheden ligger i slides selv: 2^N i den ene formel og 2^N − 1 i den anden. Grafen på samme slide (ideel 3-bit ADC) passer med 2^N, for kode 111 ligger ved 7/8 af fuld skala.
**Bogen (kap. 14, "ADC characteristics"):** step size = V_ref / 2^n og `Dout = V_in / step size`, dvs. **ADC = V_in · 2^n / V_ref** (1024 ved 10 bit). Databogen for ATmega2560 bruger også `ADC = V_in · 1024 / V_ref`.
**Betydning:** oftest kun ±1 i svaret. 2,5 V ved V_ref = 5 V giver 512 med begge, men 4 V giver 819 (bog: 4 · 1024 / 5 = 819,2) mod 818 (slides: 4 · 1023 / 5 = 818,4). Spørgsmålsbanken følger slides.
**Forslag:** formlen fra slides bliver stående, fordi det er den underviseren bruger. Jeg tilføjer en **[ny]**-bemærkning i L19 om, at bogen og databogen bruger 1024, ligesom noterne gør ved Phase Correct-formlerne. Appens ADC-formel viser begge værdier.

## 2. CTC-delay uden interrupt: OCF-flaget mangler
**Hvor:** L14 (CTC) nævner slet ikke compare match-flaget.
**Bogen (kap. 10 §1, CTC mode):** man venter på **OCFn** i TIFR (`SBRS R20,OCF0` / `while(!(TIFR & (1<<OCF0)));`) og nulstiller det ved at **skrive 1**. Det er præcis samme metode som TOV i Normal mode, som L13 forklarer.
**Mega2560:** flaget hedder `OCFnA` i `TIFRn` (fx `TIFR0`, bit 1). Ved polling i C: `while(!(TIFR0 & (1<<OCF0A))); TIFR0 = 1<<OCF0A;`.
**Forslag:** et kort afsnit i L14: "Vent på match uden interrupt" + fælden "glemt at nulstille OCF (skriv 1)".

## 3. Interrupt i assembly: vektortabel, .ORG og RETI
**Hvor:** L16 viser kun ISR i C. §9 taler om ISR i assembly (context saving), men ikke hvordan den sættes op.
**Bogen (kap. 11 §2):**
```
.ORG 0x0000
      JMP MAIN          ; reset: spring forbi vektortabellen
.ORG OVF0addr           ; Timer0 overflow-vektor (Mega2560: 0x002E)
      JMP T0_OV_ISR
.ORG 0x0100             ; programmet ligger efter vektortabellen
MAIN: ...               ; SP sættes op, TIMSK0, SEI
T0_OV_ISR: ...
      RETI              ; skal være sidste instruktion
```
Pointer fra bogen: hold programmet væk fra vektortabellen, `RETI` (ikke `RET`), og SEI + lokal enable. Bogen gemmer også **SREG** i ISR'en (`IN R16,SREG` / `PUSH R16`). L16 nævner det kun i en parentes.
**Mega2560:** vektorerne fylder 2 ord hver og har andre adresser end på ATmega32. Brug navnene fra `m2560def.inc` (`OVF0addr`, `OC1Aaddr`, `INT0addr` …).
**Forslag:** nyt afsnit i L16 med eksemplet ovenfor og SREG-gemning som rigtig regel. Eksamen har ≥ 15 % assembly, så jeg vurderer det som væsentligt.

## 4. Sammenligning: signed og unsigned branches
**Hvor:** L09 §7 siger kun "brug efterfulgt af BREQ/BRNE/…". BRLO/BRSH/BRLT/BRGE står kun som liste i REF-noten.
**Bogen (kap. 6 §3, Table 2):** efter `CP`/`CPI`:
- **unsigned:** `BRSH` (≥, C = 0) og `BRLO` (<, C = 1)
- **signed:** `BRGE` (≥, S = 0) og `BRLT` (<, S = 1)

Eksempel: 0x80 mod 0x01 er *større* unsigned (128 > 1), men *mindre* signed (−128 < 1). Det er netop L09's tema "samme bits, forskellig fortolkning".
**Forslag:** en lille tabel i L09 §7 + fælden "BRLO/BRSH på signed tal".

## 5. UART: U2X (dobbelt hastighed)
**Hvor:** L17-18 §6 har kun `UBRR = f/(16·baud) − 1`.
**Bogen (kap. 12 §3, "Doubling the baud rate"):** sættes **U2X** i `UCSRnA`, bliver formlen `baud = f/(8·(UBRR+1))`, dvs. `UBRR = f/(8·baud) − 1`. Det giver ofte mindre baud-fejl (fx 115200 ved 16 MHz: −3,5 % med U2X = 0, +2,1 % med U2X = 1).
**Usikkert:** jeg ved ikke, om slides bruger U2X. Spørgsmålsbanken gør ikke.
**Forslag:** to linjer i L17-18 §6 og evt. et U2X-valg i appens UBRR-formel.

## 6. Returadresse og instruktionsstørrelse (mindre)
**Hvor:** L07 §4 siger "RCALL er den relative (kortere) variant", men ikke hvad det betyder for returadressen.
**Bogen (kap. 3 §8 og kap. 4 §1–2):** `JMP`, `CALL`, `LDS` og `STS` fylder **2 ord** (4 byte). Alt andet fylder 1 ord. Returadressen = adressen på CALL + 2 (RCALL: + 1). RJMP og RCALL når ±2K ord, JMP og CALL hele Flash.
**Forslag:** én sætning i L07 §4. Appens stack-visualiser og stack-opgaver regner allerede sådan.

## 7. SBRS/SBRC: skip på bit i et *register* (fra Quizlet-noten)
**Hvor:** L08 forklarer kun `SBIC`/`SBIS` (bit i I/O-register 0x00–0x1F). `SBRS`/`SBRC` står ingen steder i noterne, men **spørgsmålsbanken bruger dem i 6 opgaver** (ASM: `LDS R17,UCSR0A` / `SBRS R17,5` / `RJMP W`).
**Hvorfor væsentligt:** på Mega2560 ligger fx `UCSR0A` (0xC0) og Timer1-registrene uden for I/O-området, så `SBIS` kan ikke bruges. Man læser registeret med `LDS` og tester bitten med `SBRS`/`SBRC`. Det hænger direkte sammen med L08 §3 (IN/OUT vs LDS/STS).
**Forslag:** to linjer + det lille eksempel i L08 ved SBIC/SBIS, og en henvisning fra L17-18 (vent på UDRE0/RXC0 i assembly).

---

## Quizlet-noten: resultat
Sættet har 152 kort og bygger på samme bog (ATmega32). Ud over punkt 7 bekræfter det punkt 3 (RETI/vektortabel), 4 (BRLO/BRSH/BRLT/BRGE) og 5 (U2X). Resten er allerede dækket (SREG-flag, direktiver, stak, skift, C-typer, timere, TEMP, interrupts, UART-flag, ADC inkl. 25/13 cyklusser og ADLAR).

**Pas på, hvis du øver med Quizlet-kortene.** De følger ATmega32, og nogle er forkerte for kurset:
- "SP skal pege over 0x60": på Mega2560 starter SRAM ved **0x200**. Brug `RAMEND`.
- "RESET nulstiller alle registre **og SRAM**": SRAM nulstilles ikke. Det gør I/O-registrene, fx DDR (derfor er alle ben input).
- "Signed numbers: MSB er fortegn, resten er størrelse": det er *signed magnitude*. AVR bruger 2-komplement (L09 §2).
- "Timer-registre ligger i I/O, brug IN/OUT": på Mega2560 ligger fx `TCCR1A`/`TCNT1` i extended I/O og kræver `LDS`/`STS`.
- Registernavne uden nummer (`TCCR0`, `TIFR`, `UCSRA`, `SFIOR`) og "Timer0 har 4 modes" / "INT2 er kun kantstyret" gælder ATmega32. Mega2560 har `TCCR0A/B`, `TIFR0`, `UCSR0A` osv.
- BRNE-kortet har en tastefejl: "if (Z = 1) then branch" skal være Z = 0.

**Forbehold (ikke rettet):** Quizlet og L16 siger, at det tager 4 cyklusser at gå ind i en interrupt. Databogen for Mega2560 siger mindst **5** (22-bit PC = 3 byte på stakken), og RETI tager også 5. Det er samme sag som RET-bemærkningen i L05-06. Slides' tal bliver stående.

**Ikke taget med (ikke i kurset):** EEPROM, makroer, checksum, IJMP/ICALL, BSET/BCLR, CBR, BST/BLD-detaljer, adresseringsformer, modem, parallel/seriel ADC-chips.

---

## Ikke taget med (bogen har det, men kurset ser ikke ud til at bruge det)
Ingen af disse findes i noterne eller spørgsmålsbanken. Sig til, hvis slides alligevel har nogen af dem.
- Indirekte adressering (X/Y/Z, `LD`/`ST` med `+`/`−`) og opslagstabeller i Flash (`LPM`, `.DB`): kap. 7
- EEPROM, checksum og makroer: kap. 7
- `MUL` (resultat i R1:R0), division ved gentagen subtraktion, BCD↔ASCII i assembly: kap. 6
- Instruktions-pipeline: kap. 3 §9 og kap. 4 §3 (forklarer, hvorfor et taget branch koster 2 cyklusser)
- Counter mode med eksterne pulser på T0/T1: kap. 10 §2 (L13 nævner kun CS-koderne)
- Input capture: kap. 16
- LCD/tastatur, relæ/stepmotor, DAC/sensorer, SPI, I2C: kap. 13, 14 §3–4, 15, 18 og 19

## Allerede dækket af noterne (tjekket)
Talsystemer og 2-komplement, SREG-flag, direktiver (.EQU/.SET/.INCLUDE), delay-løkker og cyklusser, stack og SP, porte (DDR/PORT/PIN, pull-up, SBI/CBI/SBIC/SBIS, IN/OUT mod LDS/STS), logik og skift, C-typer og `_delay_ms` med `F_CPU`, fuses og hex-fil, timere (Normal/CTC/PWM, 16-bit TEMP-rækkefølge, Phase Correct-formlerne), interrupts i C (enable på to niveauer, prioritet, eksterne INT), UART-registre og flag, ADC-registre og prescaler.

---

**Status (2026-12-05):** punkt 2, 3, 4, 6 og 7 er sat ind i L14, L16, L09, L07 og L08 + L17-18 som **[ny]**. Punkt 5 (U2X) står kun i L17-18 som tekst; appens UBRR-formel er uændret. Punkt 1 er ikke gennemført: formlerne fra forelæsningen bevares indtil videre.
