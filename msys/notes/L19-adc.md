# Lektion 19 – A/D-konvertering

> Kilde: slides s. 535–578. **[ny]** = min uddybning.

## 1. Hvorfor ADC?
**Navnet [ny]:** **ADC** = *Analog-to-Digital Converter*. **V_ref** = referencespændingen (fuld skala). **AREF** = benet til en ekstern reference, **AVCC** = *Analog VCC*, ADC'ens forsyning.

Verden er analog (temperatur, lys, potentiometer). Microcontrolleren er digital. ADC'en omsætter en spænding til et tal.

## 2. Grundformler
```
Opløsning (1 LSB) = V_ref / 2^n
N / (2^n − 1) = V_in / V_ref
```
- 12 bit, V_ref = 5 V: 5 / 4096 = **1,22 mV** (10 bit: 4,88 mV).
- **Dobbelt V_in → dobbelt output**; **halv V_ref → dobbelt output** (samme spænding fylder mere af skalaen). Quiz: 2 V → 400, så 1 V → **200**; V_ref 4 V → 2 V med output 400 → **800**.

## 3. Mega2560's ADC
- **10 bit** (0–1023), **successive approximation**.
- Resultat i `ADCH:ADCL`, læses i C som `x = ADCW;` (kun læsning).
- **16 indgange:** ADC0–7 = PF0–7, ADC8–15 = PK0–7. Single ended = spænding refereret til stel. Der findes også differentielle kanaler med forstærkning (10×, 200×).

### Registre
Bittabellerne er som i databogen **[ny]**. Bit 7 står til venstre, ligesom første ciffer efter `0b`. "–" er en ubrugt bit.

**ADMUX: reference, justering og kanal**
**Navnet [ny]:** **ADMUX** = *ADC Multiplexer Selection Register*. En multiplexer er en omskifter: ADMUX vælger, **hvilken indgang** (ADC0–15) der måles på (MUX-bittene). Den vælger også V_ref (REFS = *Reference Selection*) og ADLAR = *ADC Left Adjust Result*.

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| ADMUX | REFS1 | REFS0 | ADLAR | MUX4 | MUX3 | MUX2 | MUX1 | MUX0 |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

- **REFS1:0** (bit 7:6): V_ref (tabellen herunder)
- **ADLAR** (bit 5): left adjust (se "Left adjust")
- MUX4:0 (bit 4:0): kanal. MUX5 ligger i ADCSRB.

**ADCSRA: tænd, start og prescaler**
**Navnet [ny]:** **ADCSRA** = *ADC Control and Status Register A*. ADEN = *ADC Enable*, ADSC = *ADC Start Conversion*, ADATE = *ADC Auto Trigger Enable*, ADIF = *ADC Interrupt Flag*, ADIE = *ADC Interrupt Enable*, ADPS = *ADC Prescaler Select*.

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| ADCSRA | ADEN | ADSC | ADATE | ADIF | ADIE | ADPS2 | ADPS1 | ADPS0 |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

- **ADEN** (bit 7): enable, skal være 1
- **ADSC** (bit 6): start / busy
- ADATE (bit 5): auto-trigger · ADIF (bit 4): flag · **ADIE** (bit 3): interrupt enable
- **ADPS2:0** (bit 2:0): prescaler

**ADCSRB: trigger-kilde**
**Navnet [ny]:** **ADCSRB** = *ADC Control and Status Register B*. ADTS = *ADC Auto Trigger Source*, ACME = *Analog Comparator Multiplexer Enable* (ikke pensum).

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| ADCSRB | – | ACME | – | – | MUX5 | ADTS2 | ADTS1 | ADTS0 |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

- ADTS2:0: trigger-kilde ved auto-trigger · MUX5: øverste kanal-bit

**Eksempel [ny]:** `ADMUX = 0b01000000` → REFS1:0 = 01 (AVCC), ADLAR = 0, kanal ADC0. `ADCSRA = 0b10000111` → ADEN = 1, ADPS2:0 = 111 (/128).

### V_ref (REFS1:0)
| 00 | AREF (ekstern pin) |
| 01 | **AVCC** (forsyning, med kondensator på AREF) |
| 10 | intern 1,1 V |
| 11 | intern 2,56 V |

### ADC-prescaler (ADPS2:0)
Faktor 2, 2, 4, 8, 16, 32, 64, **128** for 000…111. **ADC-clocken skal være 50–200 kHz** for fuld 10-bit nøjagtighed. Ved 16 MHz: /64 = 250 kHz (for højt), **/128 = 125 kHz** ✓.

Som tabel **[ny]** (ADPS2:0 = de 3 nederste bit i ADCSRA):

| ADPS2:0 | Faktor | f_ADC ved 16 MHz | f_ADC ved 8 MHz |
|---|---|---|---|
| 000 | /2 | 8 MHz | 4 MHz |
| 001 | /2 | 8 MHz | 4 MHz |
| 010 | /4 | 4 MHz | 2 MHz |
| 011 | /8 | 2 MHz | 1 MHz |
| 100 | /16 | 1 MHz | 500 kHz |
| 101 | /32 | 500 kHz | 250 kHz |
| 110 | /64 | 250 kHz | **125 kHz ✓** |
| 111 | **/128** | **125 kHz ✓** | **62,5 kHz ✓** |

Vælg den prescaler, der giver 50–200 kHz: f_ADC = f_cpu / faktor.

### Konverteringstid
Normal konvertering: **13 ADC-clockperioder** (første: 25; auto-triggered: 13,5). Quiz: 16 MHz / 128 = 125 kHz → 13 / 125 kHz = **104 µs**. Ved 200 kHz: 65 µs = 15 380 konverteringer/s.

### Left adjust
ADLAR = 0: ADCH indeholder bit 9:8, ADCL bit 7:0. ADLAR = 1: ADCH = de 8 mest betydende bit (bit 9:2). Praktisk for 8-bit-aflæsning.

Sådan ligger de 10 resultat-bit ADC9…ADC0 **[ny]**:

**Navnet [ny]:** **ADCH/ADCL** = *ADC Data Register High/Low*. **ADCW** (W = *word*) er begge på én gang som 16-bit tal.

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| ADCH, ADLAR = 0 | – | – | – | – | – | – | ADC9 | ADC8 |
| ADCL, ADLAR = 0 | ADC7 | ADC6 | ADC5 | ADC4 | ADC3 | ADC2 | ADC1 | ADC0 |
| ADCH, ADLAR = 1 | ADC9 | ADC8 | ADC7 | ADC6 | ADC5 | ADC4 | ADC3 | ADC2 |
| ADCL, ADLAR = 1 | ADC1 | ADC0 | – | – | – | – | – | – |

## 4. Start
**Manuelt:**
```c
ADMUX  = 0b01000000;          // REFS = 01 (AVCC), kanal ADC0
ADCSRA = 0b10000111;          // ADEN=1, prescaler ... 
ADCSRA |= 0b01000000;         // ADSC = 1: start
while (ADCSRA & 0b01000000) {}  // vent til ADSC = 0 (færdig)
x = ADCW;
```
(Her er prescaler-bits `111` = 128.)
**Automatisk:** ADATE = 1 + trigger-kilde (fx Timer 1 overflow, ADTS = 110). **Interrupt:** ADIE = 1 + `sei()` + `ISR(ADC_vect)`. ADIF sættes efter hver konvertering og nulstilles automatisk i ISR.

**Trigger-kilde (ADTS2:0 i ADCSRB) [ny]:** bruges kun, når ADATE = 1 i ADCSRA. Med ADATE = 0 starter du hver konvertering selv med ADSC.

| ADTS2:0 | Start af hver konvertering |
|---|---|
| 000 | Free running: starter igen efter hver konvertering |
| 001 | Analog comparator |
| 010 | Eksternt interrupt INT0 |
| 011 | Timer 0 compare match A |
| **100** | **Timer 0 overflow** |
| 101 | Timer 1 compare match B |
| **110** | **Timer 1 overflow** |
| 111 | Timer 1 capture event |

Eksempel: `ADCSRA = 0b10100111;` (ADEN = 1, ADATE = 1, /128) og `ADCSRB = 0b00000110;` (ADTS = 110) → hver konvertering startes af Timer 1 overflow.

## 5. Eksempel: potentiometer
Potentiometeret på shieldet sidder på ADC0 (PF0). LAB13: manuel start → aflæs; auto-start på Timer 1 overflow med interrupt; simpel regulering (sammenlign potentiometer og kondensator-spænding).

## 6. Fælder
- Glemme ADEN.
- ADC-clock uden for 50–200 kHz.
- Ved manuel start venter slides på **ADSC = 0** (bit 6 i ADCSRA); ADIF er flaget, der bruges ved interrupt/auto-trigger.
- Forveksle V_ref og V_in i formlen.
- Største ADC-værdi er **1023** (10 bit), ikke 1024.
- ADLAR glemt → forkert aflæsning af ADCH.
