# Lektion 3–4 – Arduino Mega2560, Microchip Studio og AVR-arkitektur

> Kilde: slides s. 17–55. **[ny]** = min uddybning.

## 1. Board ≠ computer
Arduino Mega2560-*boardet* er ikke vores computer. Den monterede **ATmega2560** er. Boardet giver strøm, krystal, USB-bro og pin-header.
Vi bruger **Microchip Studio 7** (assembly og C, simulering/debug, download). *Arduino IDE er "no go" i kurset.*

**Mega2560 I/O shield (slide 25):** 8 LED på **PORTB** (LED0..7), 8 trykknapper på **PORTA** (SW0..7), buzzer på **PORTB bit 5**, potentiometer på ADC0 (PF0), T0 = PD7 = SW0, to interrupt-knapper, LM75 temperatursensor, accelerometer.

## 2. Microcontroller vs. almindelig computer
Alt (CPU, RAM, Flash, timere, porte, seriel) er på én chip. Der er ikke et eksternt adresse-/databus-system som i en PC.

## 3. Harvard-arkitektur
AVR er **Harvard**: *separate* hukommelser og busser til program (Flash) og data (SRAM). Von Neumann deler én hukommelse/bus. **Hvorfor Harvard?** CPU'en kan hente næste instruktion samtidig med, at den læser/skriver data → hurtigere.

## 4. CPU'en
- **32 arbejdsregistre R0–R31** (8 bit, "General Purpose")
- **ALU** (regnemaskine) + **SREG** (statusregister: I T H S V N Z C)
- **PC** (program counter), instruktions-register og -dekoder
- Instruktioner er maskinkoder (0'er og 1'er) i **Flash**, 16 bit brede (nogle 32 bit).

**Pipelining:** mens én instruktion *udføres*, *hentes* næste. Derfor når AVR ca. **1 instruktion pr. clock-cyklus** for simple instruktioner.

## 5. Adresserum (data)
| Område | Mega2560-adresse |
|---|---|
| R0–R31 | 0x0000–0x001F |
| Standard I/O (64) | 0x0020–0x005F (I/O-adresse 0x00–0x3F) |
| Extended I/O | 0x0060–0x01FF |
| SRAM | 0x0200–**0x21FF** (RAMEND = 0x21FF) |
Se også lektion 5: IN/OUT virker kun for I/O-adresser 0x00–0x3F, ellers LDS/STS.

## 6. AVR-grupper
Classic (AT90S…), **Mega** (ATmega…), Tiny (ATtiny…), Special purpose (AT90PWM, AT90USB).

## 7. Programmet igennem værktøjerne
1. Skriv `.asm`/`.c`  → 2. Build (F7) → `.hex` (maskinkode) → 3. Programmér (via bootloader/ISP) eller simulér/debug (watch, register-vindue, I/O view).

## 8. Fælder
- At kalde boardet "microcontrolleren".
- Forveksle Harvard (adskilt) med von Neumann (fælles).
- Glemme at *hver instruktion fylder 1–2 ord i Flash*, mens data ligger i SRAM.
