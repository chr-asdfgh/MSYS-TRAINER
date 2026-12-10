# Lektion 8 – Digitale porte

> Kilde: slides s. 126–156. **[ny]** = min uddybning.

## 1. Tre registre pr. port
Hver port Px (A, B, C, …) har tre I/O-registre:
- **DDRx** — retning: **1 = udgang, 0 = indgang** (default 0 = indgang)
- **PORTx** — hvis udgang: værdien på benet (1 = 5 V, 0 = 0 V). Hvis indgang: **1 slår intern pull-up til**
- **PINx** — læser *altid* benets faktiske spænding (uanset retning)

**Navnet [ny]:** x er portens bogstav (A–L). **DDR** = *Data Direction Register* (retning), **PORT** = *Port Data Register* (det du skriver ud), **PIN** = *Port Input Pins* (det du læser ind). Portene kaldes også **GPIO** = *General Purpose Input/Output*.

| DDRx.n | PORTx.n | Ben |
|---|---|---|
| 0 | 0 | indgang, høj impedans (floating) |
| 0 | 1 | indgang med **pull-up** |
| 1 | 0 | udgang 0 |
| 1 | 1 | udgang 1 |

**Hvorfor pull-up?** En åben kontakt ville ellers give et "svævende" ben. Pull-up trækker det til 1, kontakten trækker det til 0 → **active low** (trykket = 0).

Mega2560 har 86 GPIO-ben (PORTA–PORTL, ingen PORTI). På shieldet: SW0–7 på PORTA, LED0–7 på PORTB.

## 2. Assembly-eksempler
```
LDI R20,0xFF
OUT DDRB,R20      ; PORTB = udgange
LDI R20,0b01010101
OUT PORTB,R20     ; mønster ud
...
LDI R20,0
OUT DDRA,R20      ; PORTA = indgange
IN  R20,PINA      ; læs
OUT PORTB,R20     ; spejl til LED
```
**Quiz (s. 135):** alle ben på PORTD som udgange → `SER R16` + `OUT DDRD,R16`.

## 3. IN/OUT vs LDS/STS
`IN`/`OUT` virker kun for I/O-adresser 0x00–0x3F (1 cyklus). **Porte H, J, K, L ligger højere** → her skal bruges `LDS`/`STS` (2 cyklusser). (Slide 137.)

**Hvorfor? To adresser til samme register [ny]**

Alt i AVR'en har en adresse i ét stort **data space** (0x0000–0x21FF): arbejdsregistre, I/O-registre og SRAM. Portens register *er* en adresse i data space. Der bliver ikke gemt en kopi af porten nogen steder. De nederste 64 I/O-registre har **også** et kort nummer, I/O-adressen.

| Data-adresse | Indhold | Instruktioner |
|---|---|---|
| 0x0000–0x001F | R0–R31 | registerinstruktioner |
| 0x0020–0x005F | Standard I/O, fx PORTA–PORTG | `IN`/`OUT` med I/O-adresse 0x00–0x3F; `SBI`/`CBI`/`SBIC`/`SBIS` kun I/O 0x00–0x1F |
| 0x0060–0x01FF | Udvidet I/O, fx PORTH–PORTL, TCCR1A/B, TIMSKn, UBRRn, ADCSRA | kun `LDS`/`STS` |
| 0x0200–0x21FF | SRAM (variabler, stack) | `LDS`/`STS`, `LD`/`ST`, `PUSH`/`POP` |

- **Data-adresse = I/O-adresse + 0x20**, fordi R0–R31 fylder de første 32 adresser. PORTB har I/O-adresse 0x05 og data-adresse 0x25.
- `IN`/`OUT` gemmer et 6-bit I/O-nummer i selve instruktionen: 1 ord, **1 cyklus**, men kan kun nå 64 registre.
- `LDS`/`STS` har en fuld 16-bit data-adresse med: 2 ord, **2 cyklusser**, men kan nå *hele* data space.
- PORTH–PORTL ligger over 0x5F og har derfor **ingen** I/O-adresse: PINH = 0x100, DDRH = 0x101, PORTH = 0x102, …, PINL = 0x109, DDRL = 0x10A, PORTL = 0x10B.
- PORTA–PORTG har I/O-adresser 0x00–0x14 (under 0x20), så `SBI`/`CBI` virker på dem.

```
OUT  0x05,R16      ; PORTB via I/O-adressen     (1 cyklus)
STS  0x0025,R16    ; PORTB via data-adressen    (2 cyklusser) - samme register
STS  0x010B,R16    ; PORTL: kun muligt med STS
LDS  R16,0x0109    ; læs PINL
```

**Fælde [ny]:** I `m2560def.inc` er `PORTB` defineret som **I/O-adressen** 0x05, men `PORTL` som **data-adressen** 0x10B. `OUT PORTB,R16` og `STS PORTL,R16` er rigtige. Men `STS PORTB,R16` skriver til data-adresse 0x05, og det er **register R5**, ikke porten. Med `STS`/`LDS` på en standard-I/O skal man selv lægge 0x20 til: `STS PORTB+0x20,R16`.

I C er det ligegyldigt: `PORTL = 0xFF;` virker, og compileren vælger selv `STS`.

## 4. Enkelt-bit instruktioner
- `SBI P,b` / `CBI P,b` — sæt/nulstil bit i I/O-register, **kun I/O-adresser < 0x20**.
- `SBIC P,b` — spring næste instruktion over **hvis bit = 0**
- `SBIS P,b` — spring næste instruktion over **hvis bit = 1**
```
SBI DDRA,4        ; PA4 = udgang
L1: SBI PORTA,4
    CBI PORTA,4
    JMP L1        ; toggler PA4
```
Switch på PB0 (pull-up, active low): `SBIC PINB,0` springer over, når knappen er **trykket** (bit = 0).

**SBRC/SBRS: samme spring, men på et register [ny]**
- `SBRC Rr,b` — spring næste instruktion over **hvis bit b i Rr = 0**
- `SBRS Rr,b` — spring næste instruktion over **hvis bit b i Rr = 1**

De bruges, når bitten ligger i et I/O-register over 0x1F, hvor `SBIC`/`SBIS` ikke virker. Så læser man først registeret ind (med `IN` eller `LDS`, se §3) og tester bagefter i registeret. Eksempel: vent til UART0 er klar til at sende (`UCSR0A` ligger på data-adresse 0xC0):
```
W:  LDS  R17,UCSR0A   ; læs status (extended I/O → LDS)
    SBRS R17,5        ; UDRE0 = bit 5: er den 1, springes RJMP over
    RJMP W            ; ikke klar: prøv igen
    STS  UDR0,R16     ; send tegnet i R16
```

## 5. PWM-intro
Duty cycle = høj-tid / periode. Quiz (s. 153): høj i 1 delay, lav i 2 delays → 1/3 = **33 %**.

## 6. C
```c
DDRB  = 0xFF;            // udgange
DDRA  = 0x00;            // indgange
PORTA = 0xFF;            // pull-ups til
if ((PINA & (1<<2)) == 0) { /* SW2 trykket */ }
```

## 7. Fælder
- Skrive til PORT i stedet for DDR for at gøre ben til udgang.
- **Active low** forvekslet med active high.
- Bruge PORT til at læse input (brug PIN).
- Bruge SBI/CBI/IN/OUT på porte uden for rækkevidde.
- Glemme at `PORTx = 1` på et indgangsben slår pull-up til.
