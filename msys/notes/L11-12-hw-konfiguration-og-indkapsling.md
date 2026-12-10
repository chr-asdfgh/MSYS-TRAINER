# Lektion 11–12 – HW-konfiguration og indkapsling (moduler)

> Kilde: slides s. 249–291. **[ny]** = min uddybning.

## Lektion 11 – AVR hardware-konfiguration

### Reset, strøm og clock
- **RESET**-ben: aktiv lav; nulstiller registre og genstarter programmet.
- **Lige efter RESET [ny]:** programtælleren PC = 0x0000 (reset-vektoren), og I/O-registrene har kendte startværdier (databogens "Initial Value"). Det betyder bl.a.:
  - DDRx = 0 → **alle ben er indgange**, PORTx = 0 → ingen pull-up
  - TCCRnB = 0 → **alle timere står stille** (Normal mode, ingen clock)
  - SREG = 0 → I = 0, **interrupts er slået fra**
  - Programmet starter forfra, det fortsætter **ikke**, hvor det slap. SRAM og R0–R31 nulstilles ikke.
- **Brown-out reset** er kun aktiv, hvis programmøren har enablet den (fuse). Den nulstiller chippen, når forsyningsspændingen falder for lavt.
- **Clock-kilde** vælges med **fuses** via et programmeringsværktøj (AVRdude). Arduino Mega2560 er sat op til **ekstern krystal** (16 MHz), og det anbefales ikke at ændre det.
- Strømforbrug stiger med frekvensen → sænk clock for at spare strøm.

### CLKPR (kun Mega2560, findes ikke i Mega32)
**Navnet [ny]:** CLKPR = *Clock Prescale Register*: deler CPU-clocken ned. CLKPCE = *Clock Prescaler Change Enable*, CLKPS = *Clock Prescaler Select*.
System clock prescaler sænker CPU-clocken. **Skrivning kræver en bestemt sekvens**, så fejl ikke ændrer clocken ved et uheld:
```c
CLKPR = 0b10000000;   // CLKPCE = 1 — skal være FØRST
CLKPR = 0b00000101;   // straks derefter (inden for 4 cyklusser): CLKPS3:0
```
| CLKPS3:0 | Faktor |
|---|---|
| 0000 | 1 |
| 0001 | 2 |
| 0010 | 4 |
| 0011 | 8 |
| 0100 | 16 |
| 0101 | **32** |
| 0110 | 64 |
| 0111 | 128 |
| 1000 | **256** |
Quiz (s. 263): 1 MHz krystal + `CLKPR = 0b00001000` → 1 MHz / 256 = **3,9 kHz**.
**Pointe:** ændres F_CPU, ændres alle timer-/UART-/ADC-beregninger.

### Programmering
- **ISP** (In-System Programming, over SPI) bruges meget
- Parallel (sjældent), JTAG (dyrt udstyr)
- **Bootloader:** et lille program på chippen, der modtager et `.hex` over fx USB/seriel. Arduino-boards leveres med en bootloader fra fabrikken. AVRdude sender `.hex`-filen.
- `.hex` er tekstfil med maskinkoder (adresse + data + checksum).

## Lektion 12 – Indkapsling (moduler og drivere)

**Problem:** al kode for LED, buzzer og tastatur i én fil og én funktion ("spaghetti") er svær at overskue, vedligeholde og genbruge.
**Løsning:** én **C-fil pr. hardware-enhed** (`led.c`, `buzzer.c`, `tastatur.c`) + `control.c` med `main()`.

Fordele: overskuelighed (færre fejl), vedligeholdelse, **genbrug** (skrives og testes én gang), **indkapsling** (data og funktioner beskyttes).

**Header-filer (.h):**
- `.h` indeholder **prototyperne** (grænsefladen), `.c` indeholder **implementeringen**.
- **Hvorfor header?** Filerne oversættes én ad gangen. Når `control.c` kaldes, kender compileren ikke funktionerne i `led.c`, så den har brug for prototyperne via `#include "led.h"`. Derefter *linkes* alt.
- `.c` + `.h` for en enhed kaldes tilsammen en **driver**.
- `#include "led.h"` (anførselstegn) for egne filer; `<avr/io.h>` for systemfiler [ny].

## Fælder
- Header uden prototyper → compiler-advarsel/fejl i `control.c`.
- Definere funktioner i `.h` (skal i `.c`); `.h` er til prototyper.
- Glemme at `F_CPU` skal passe til den faktiske clock (og CLKPR-indstillingen).
