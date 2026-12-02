# Lektion 8 – Digitale porte

> Kilde: slides s. 126–156. **[ny]** = min uddybning.

## 1. Tre registre pr. port
Hver port Px (A, B, C, …) har tre I/O-registre:
- **DDRx** — retning: **1 = udgang, 0 = indgang** (default 0 = indgang)
- **PORTx** — hvis udgang: værdien på benet (1 = 5 V, 0 = 0 V). Hvis indgang: **1 slår intern pull-up til**
- **PINx** — læser *altid* benets faktiske spænding (uanset retning)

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
