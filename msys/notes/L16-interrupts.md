# Lektion 16 – Interrupts

> Kilde: slides s. 395–446. **[ny]** = min uddybning.

## 1. Hvorfor?
Alternativet er **polling**: programmet spørger hele tiden "er der sket noget?". Det spilder CPU-tid og kan misse hændelser, mens CPU'en laver andet. Et **interrupt** er en midlertidig afbrydelse udløst af hardware. CPU'en kører din **ISR** (interrupt service rutine) og vender derefter tilbage.

Brug interrupts, når hændelser sker **uforudsigeligt** og/eller kræver **hurtig reaktion**.

## 2. Sekvensen (slide 403)
1. Igangværende instruktion færdiggøres
2. PC gemmes på stacken (4 cyklusser)
3. Hop til interrupt-vektoren (3 cyklusser)
4. **Global interrupt-flag (I) nulstilles** → andre interrupts blokeres
5. `RETI`: PC hentes fra stacken, I sættes igen (4 cyklusser)
Stacken bruges altså automatisk (skal være initialiseret).

## 3. Enable: begge niveauer skal være 1
- **Globalt:** `sei()` (I = 1), `cli()` slukker.
- **Lokalt:** hver interrupt-type har sin egen enable-bit.
**Begge** skal være sat, før interruptet kan ske. Det er den hyppigste fejl.

## 4. ISR i C
```c
#include <avr/io.h>
#include <avr/interrupt.h>

ISR(TIMER1_OVF_vect)       // navn = vektor-navn
{
    PORTB ^= 0xFF;
}
int main(void)
{
    DDRB = 0xFF;
    TIMSK1 |= 0b00000001;  // lokalt: TOIE1
    sei();                 // globalt
    while (1) {}
}
```
**ISR må ikke stå inde i `main()`** eller en anden funktion.

**ISR-navne (Mega2560):** `INT0_vect`…`INT7_vect`, `PCINT0_vect`…, `TIMERn_OVF_vect`, `TIMERn_COMPA_vect`, `_COMPB_`, `_COMPC_`, `TIMERn_CAPT_vect`, `USARTn_RX_vect`, `USARTn_TX_vect`, `USARTn_UDRE_vect`, `ADC_vect`, `WDT_vect`, `SPI_STC_vect`, `TWI_vect`, `EE_READY_vect`.

**Navnet [ny]:** **ISR** = *Interrupt Service Routine*, **RETI** = *Return from Interrupt*, *vect* = vektor. I vektornavnene: OVF = *overflow*, COMPA = *compare match A*, CAPT = *input capture*, RX/TX = modtaget/sendt, UDRE = *Data Register Empty*, PCINT = *Pin Change Interrupt*, WDT = *Watchdog Timer*, SPI_STC = *SPI Serial Transfer Complete*, TWI = *Two-Wire Interface* (I²C), EE_READY = EEPROM klar.

## 5. Eksterne interrupts INT0–INT7
Pins: INT0 = PD0, INT1 = PD1, INT2 = PD2, INT3 = PD3, INT4–7 = PE4–PE7.

Bittabellerne er som i databogen **[ny]**. Bit 7 står til venstre, ligesom første ciffer efter `0b`. "–" er en ubrugt bit.

### EICRA og EICRB: hvornår udløses det?
**Navnet [ny]:** **EICR** = *External Interrupt Control Register* (A: INT0–3, B: INT4–7). **ISC** = *Interrupt Sense Control*: hvad der "sanses" (kant eller niveau).

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| EICRA | ISC31 | ISC30 | ISC21 | ISC20 | ISC11 | ISC10 | ISC01 | ISC00 |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| EICRB | ISC71 | ISC70 | ISC61 | ISC60 | ISC51 | ISC50 | ISC41 | ISC40 |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Hvert interrupt INTn har **to bit**, ISCn1 og ISCn0 (n = interruptets nummer). INT0–INT3 ligger i EICRA, INT4–INT7 i EICRB **[ny]**:

| Interrupt | Register | Bit | Bitnavne |
|---|---|---|---|
| INT0 | EICRA | 1:0 | ISC01, ISC00 |
| INT1 | EICRA | 3:2 | ISC11, ISC10 |
| INT2 | EICRA | 5:4 | ISC21, ISC20 |
| INT3 | EICRA | 7:6 | ISC31, ISC30 |
| INT4 | EICRB | 1:0 | ISC41, ISC40 |
| INT5 | EICRB | 3:2 | ISC51, ISC50 |
| INT6 | EICRB | 5:4 | ISC61, ISC60 |
| INT7 | EICRB | 7:6 | ISC71, ISC70 |

De to bit vælger, hvad der udløser interruptet:

| ISCn1 ISCn0 | Udløser ved |
|---|---|
| 00 | **lavt niveau** |
| 01 | **enhver ændring** |
| 10 | **faldende kant** |
| 11 | **stigende kant** |

### EIMSK: lokal enable
**Navnet [ny]:** **EIMSK** = *External Interrupt Mask Register*. En "maske" bestemmer, hvilke interrupts der slippes igennem: 1 = tilladt.

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| EIMSK | INT7 | INT6 | INT5 | INT4 | INT3 | INT2 | INT1 | INT0 |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Bit n enabler INTn. `EIMSK |= 0b00001100;` enabler INT2 og INT3.

### EIFR: flag
**Navnet [ny]:** **EIFR** = *External Interrupt Flag Register*. INTF = *Interrupt Flag*.

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| EIFR | INTF7 | INTF6 | INTF5 | INTF4 | INTF3 | INTF2 | INTF1 | INTF0 |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Flaget nulstilles automatisk, når ISR'en kører. Vil du selv nulstille et flag (fx før du enabler interruptet), så **skriv 1** til bitten **[ny]**: `EIFR = 0b00010000;` nulstiller INTF4. Forkert: `EIFR = 0` gør ingenting (at skrive 0 til et flag ændrer det ikke). `EIFR &= ~(1<<4)` skriver 0 til INTF4 (ingen virkning) og 1 tilbage til alle andre flag, der er sat, så de nulstilles ved et uheld. `EIFR = 1` rammer INTF0. Samme regel som TOV i TIFRn (L13 §4).

### Eksempler
- INT0 på faldende kant: ISC01:00 = 10 i bit 1:0 → `EICRA = 0b00000010` **[ny]**.
- **Slide-quiz (s. 427):** INT0 faldende (`EICRA = 0b00000010`), INT4 stigende (`EICRB = 0b00000011`), `EIMSK = 0b00010001`.
- **Slide-quiz (s. 428):** `EICRA = 0b00000001` → ISC01:00 = 01 → **enhver ændring**.

(Pin change interrupts PCINT findes også, men er ikke pensum.)

## 6. Timer-interrupts
Der er **ingen** fælles `TIMSK` på Mega2560, men én pr. timer.

**Prescaler (CSn2:0 = de 3 nederste bit i TCCRnB) [ny]:** samme tabel som L13 §3. Fra kode 011 og op har Timer 2 andre værdier.

| CSn2:0 | Timer 0, 1, 3, 4, 5 | Timer 2 | Ét trin ved 16 MHz (Timer 0, 1, 3, 4, 5) |
|---|---|---|---|
| 000 | stoppet (ingen clock) | stoppet | – |
| 001 | /1 | /1 | 62,5 ns |
| 010 | /8 | /8 | 0,5 µs |
| 011 | **/64** | **/32** | 4 µs |
| 100 | **/256** | **/64** | 16 µs |
| 101 | **/1024** | **/128** | 64 µs |
| 110 | ekstern clock på Tn-ben, faldende kant | **/256** | – |
| 111 | ekstern clock på Tn-ben, stigende kant | **/1024** | – |

Timeren skal have en clock, før der kommer interrupts: uden CS-bits (000) tæller den ikke. Eksempel: `TCCR1B = 0b00000100;` → /256: overflow hver 65536 · 256 / 16 MHz = 1,05 s.

**Navnet [ny]:** **TIMSK** = *Timer Interrupt Mask Register* (lokal enable for timer-interrupts). **TOIE** = *Timer Overflow Interrupt Enable*, **OCIE** = *Output Compare Interrupt Enable*.

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| TIMSK0 (og TIMSK2) | – | – | – | – | – | OCIE0B | OCIE0A | TOIE0 |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| TIMSKn (n = 1, 3, 4, 5) | – | – | ICIEn | – | OCIEnC | OCIEnB | OCIEnA | TOIEn |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Hvert enable-bit i TIMSKn hører til flaget på **samme bitplads** i TIFRn **[ny]**:

| Bit | Enable-bit (TIMSKn) | Flag (TIFRn) | Interrupt ved | ISR-navn | Timere |
|---|---|---|---|---|---|
| 0 | **TOIEn** | TOVn | overflow | `TIMERn_OVF_vect` | alle |
| 1 | **OCIEnA** | OCFnA | compare match A | `TIMERn_COMPA_vect` | alle |
| 2 | OCIEnB | OCFnB | compare match B | `TIMERn_COMPB_vect` | alle |
| 3 | OCIEnC | OCFnC | compare match C | `TIMERn_COMPC_vect` | 1, 3, 4, 5 |
| 5 | ICIEn | ICFn | input capture (ikke pensum) | `TIMERn_CAPT_vect` | 1, 3, 4, 5 |

Flaget nulstilles automatisk, når ISR'en kører. Du skal ikke selv nulstille det.

**Slide-quiz (s. 437):** Timer 1 overflow-interrupt: `TIMSK1 |= 0b00000001; sei();` (bit 0 = TOIE1 og global enable).

## 7. Prioritet
Ved samtidige anmodninger vinder **laveste vektor-nummer** (højeste prioritet): RESET → INT0 … INT7 → PCINT → WDT → Timer2 → Timer1 → Timer0 → SPI → USART0 … → ADC → … → USART3 TX (lavest). Sorteringen er den samme som i vektortabellen.

## 8. Nesting
Ved ISR-start er I = 0, så interrupts er blokeret. Vil man tillade interrupt i interrupt, kaldes `sei()` i begyndelsen af ISR'en. `RETI` sætter I igen automatisk.

## 9. Resource-konflikt (assembly)
Hvis hovedprogram og ISR bruger **samme register** (fx R20), ødelægger ISR'en hovedprogrammets værdi. Løsning 1: brug forskellige registre. **Løsning 2 (standard): context saving**: `PUSH` brugte registre først i ISR og `POP` dem før `RETI`. (SREG skal også gemmes, hvis ISR'en ændrer flag [ny].) C-compileren gør det automatisk for dig.

## 9b. ISR i assembly: vektortabel, .ORG og RETI [ny]
I C finder compileren selv vektoren ud fra navnet. I assembly skal du selv lægge et hop i **vektortabellen** i starten af Flash. På Mega2560 fylder hver vektor **2 ord** (plads til en `JMP`), så tabellen går fra 0x0000 til 0x0071. Brug navnene fra `m2560def.inc` (`INT0addr`, `OVF0addr`, `OC1Aaddr` …) i stedet for at regne adresserne ud.
```
.INCLUDE "m2560def.inc"
.ORG 0x0000
       JMP  MAIN           ; reset-vektor: spring forbi tabellen
.ORG OVF0addr              ; 0x002E: Timer0 overflow
       JMP  T0_OVF_ISR
.ORG 0x0100                ; programmet ligger efter vektortabellen
MAIN:  LDI  R16,HIGH(RAMEND)
       OUT  SPH,R16        ; stacken SKAL sættes op (PC gemmes der)
       LDI  R16,LOW(RAMEND)
       OUT  SPL,R16
       SER  R16
       OUT  DDRB,R16       ; PORTB = udgange
       LDI  R16,0b00000101
       OUT  TCCR0B,R16     ; Normal mode, /1024
       LDI  R16,1<<TOIE0
       STS  TIMSK0,R16     ; lokal enable (TIMSK0 ligger i extended I/O → STS)
       SEI                 ; global enable
LOOP:  RJMP LOOP

T0_OVF_ISR:
       PUSH R16            ; gem registeret ISR'en bruger
       IN   R16,SREG
       PUSH R16            ; gem flagene (COM nedenfor ændrer dem)
       IN   R16,PORTB
       COM  R16
       OUT  PORTB,R16      ; toggle PORTB
       POP  R16
       OUT  SREG,R16       ; flag tilbage
       POP  R16
       RETI                ; IKKE RET: RETI sætter I = 1 igen
```
Regler:
- Hold programmet **væk fra vektortabellen** (`JMP MAIN` + `.ORG 0x0100`).
- **Stacken** skal være sat op, før `SEI`.
- **Gem SREG** i ISR'en, hvis den ændrer flag. Ellers kan en `BRNE` i hovedprogrammet pludselig se ISR'ens flag.
- Afslut med **`RETI`**. Med `RET` forbliver I = 0, og der kommer aldrig flere interrupts.

## 10. Fælder
- Glemmer `sei()` eller den lokale enable.
- ISR inde i `main()`.
- Forkert vektor-navn (stavefejl giver ikke altid compilerfejl, men en "bad interrupt").
- **Variabler delt med ISR skal være `volatile`** [ny].
- Lange ISR'er (bør være korte).
- Assembly: `RET` i stedet for `RETI`, SREG ikke gemt, eller program lagt oven i vektortabellen (§9b) [ny].
- EICRA/EICRB forvekslet, eller ISC-bits læst forkert.
- Antage, at interrupt-knapperne på shield altid hedder det samme: slide 25 siger INT3 = SW3 og INT4 = SW4, slide 422 siger INT2 = SW2 og INT3 = SW3. Tjek dit shield.
