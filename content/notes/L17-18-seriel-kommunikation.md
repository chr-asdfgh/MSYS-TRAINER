# Lektion 17–18 – Seriel kommunikation (UART/USART)

> Kilde: slides s. 447–534. **[ny]** = min uddybning.

## 1. Idé
**Navnet [ny]:** **UART** = *Universal Asynchronous Receiver/Transmitter*. **USART** = *Universal Synchronous/Asynchronous Receiver/Transmitter*: den kan også køre synkront, men vi bruger den asynkront. **TXD/RXD** = *Transmit/Receive Data* (benene). **Baud** = bit pr. sekund.

Data sendes bit for bit på én ledning (TX) og modtages på en anden (RX). **Asynkron**: ingen fælles clock, så begge sider skal være enige om **baud rate** og **frameformat**. Mega2560 har **4 USART'er**.

## 2. Frameformat (asynkront)
`[start-bit = 0] [5–9 databit, LSB først] [evt. paritet] [1–2 stop-bit = 1]`, linjen er **høj** i hvile.
- Start-bit synkroniserer **byte** (frame), baud rate synkroniserer **bit**.
- **8N1** = 8 databit, ingen paritet, 1 stopbit: 10 bit pr. tegn.
- **Baud rate** = bits/sekund = 1 / bit-tid. 9600 baud ≈ **104 µs** pr. bit.
- Tid pr. tegn ved 9600 8N1: 10 · 104 µs = **1,04 ms** (≈ 1 ms).
- **Paritet:** *Even*: antal 1-taller (data + P-bit) er **lige**. *Odd*: **ulige**. Paritetsfejl = antal forkert.
- Standard baud rates: 300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200.
- Simplex (én vej), half duplex (begge, ikke samtidig), **full duplex** (begge samtidig, to ledninger, som UART).

## 3. Elektrisk
TTL/CMOS: 0–5 V. **RS232:** logisk 0 = +3…+25 V, logisk 1 = −3…−25 V → MAX232 omsætter niveauer. USB/UART-konverter sidder på Arduino-boardet og kobler USB til **USART0**.

## 4. USART-pins på Mega2560
| USART | TXD | RXD |
|---|---|---|
| 0 | PE1 | PE0 (via USB-bro) |
| 1 | PD3 | PD2 |
| 2 | PH1 | PH0 |
| 3 | PJ1 | PJ0 |

## 5. Registre (n = 0..3)
Hvert register har en bittabel som i databogen og på slide 470–472 **[ny]**. Bit 7 står til venstre, ligesom første ciffer efter `0b`. "–" er en ubrugt bit.

- **UDRn**: data. Fysisk to registre: skriv = send, læs = modtaget tegn.
- **UBRRn** (UBRRHn:UBRRLn): baud rate (se §6).

**Navnet [ny]:** n er USART'ens nummer (0–3). **UDR** = *USART Data Register*, **UBRR** = *USART Baud Rate Register*, **UCSR** = *USART Control and Status Register* (A, B og C).

### UCSRnA: status
Bittene: RXC = *Receive Complete*, TXC = *Transmit Complete*, UDRE = *USART Data Register Empty*, FE = *Frame Error*, DOR = *Data OverRun*, UPE = *USART Parity Error*, U2X = dobbelt hastighed, MPCM = *Multi-processor Communication Mode* (ikke pensum) **[ny]**.

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| UCSRnA | RXCn | TXCn | UDREn | FEn | DORn | UPEn | U2Xn | MPCMn |
| Efter reset | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |

- **RXCn** (bit 7) = 1: nyt tegn modtaget
- **TXCn** (bit 6) = 1: send færdig
- **UDREn** (bit 5) = 1: klar til at skrive nyt tegn. Er 1 efter reset, fordi UDR er tom **[ny]**.
- FEn (bit 4): framing error · DORn (bit 3): data overrun · UPEn (bit 2): paritetsfejl (slides kalder den PEn)

### UCSRnB: tænd sender og modtager
Bittene: RXEN/TXEN = *Receiver/Transmitter Enable*, RXCIE/TXCIE/UDRIE = *… Interrupt Enable*, RXB8/TXB8 = 9. databit ved modtagelse/afsendelse **[ny]**.

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| UCSRnB | RXCIEn | TXCIEn | UDRIEn | RXENn | TXENn | UCSZn2 | RXB8n | TXB8n |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

- **RXENn** (bit 4) = 1: enable modtager · **TXENn** (bit 3) = 1: enable sender
- **RXCIEn** (bit 7): RX-interrupt · TXCIEn (bit 6) · UDRIEn (bit 5): se §8
- UCSZn2 (bit 2): den øverste databit-bit, se UCSRnC

### UCSRnC: frameformat
Bittene: UMSEL = *Mode Select*, UPM = *Parity Mode*, USBS = *Stop Bit Select*, UCSZ = *Character Size* (antal databit), UCPOL = *Clock Polarity* (kun synkron) **[ny]**.

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| UCSRnC | UMSELn1 | UMSELn0 | UPMn1 | UPMn0 | USBSn | UCSZn1 | UCSZn0 | UCPOLn |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 1 | 1 | 0 |

- UMSELn1:0 = 00: asynkron
- UPMn1:0: paritet. 00 = ingen, 10 = even, 11 = odd
- USBSn: 0 = 1 stopbit, 1 = 2 stopbit
- UCSZn: antal databit, se tabellen herunder

**Databit (UCSZn2:0).** UCSZ er delt over to registre **[ny]**: UCSZn2 ligger i **UCSRnB bit 2**, UCSZn1:0 i **UCSRnC bit 2:1**.

| Databit | UCSZn2 (UCSRnB) | UCSZn1:0 (UCSRnC) |
|---|---|---|
| 5 | 0 | 00 |
| 6 | 0 | 01 |
| 7 | 0 | 10 |
| **8** | **0** | **11** |
| 9 | 1 | 11 |

Ved 5–8 databit er UCSZn2 = 0 (som efter reset), så kun UCSRnC skal sættes.

### Eksempler: læs værdien med tabellen [ny]
| Kode | Bit | Betyder |
|---|---|---|
| `UCSR0B = (1<<RXEN0) \| (1<<TXEN0);` = `0b00011000` | bit 4 og bit 3 | modtager og sender tændt |
| `UCSR0C = 0b00000110;` | UMSEL 00 · UPM 00 · USBS 0 · UCSZ 11 · UCPOL 0 | asynkron, ingen paritet, 1 stopbit, 8 databit = **8N1** (= værdien efter reset) |
| `(1<<UDRE0)` = `0b00100000` | bit 5 i UCSR0A | den maske, slide-quizzen s. 475 bruger |

## 6. Baud rate
```
UBRR = f_cpu / (16 · baud) − 1        baud = f_cpu / (16 · (UBRR+1))
```
16 MHz: 9600 baud → UBRR = 103; 19200 → 51; 115200 → 8 (fejl −3,5 %).
Quiz: `UBRR1 = 3332` @ 16 MHz → 16 MHz / (16 · 3333) = **300 baud**. `UBRRH = 2, UBRRL = 255` → UBRR = 767 @ 3,6864 MHz → **300 baud**.
**U2X: dobbelt hastighed [ny]:** formlen ovenfor gælder med `U2Xn = 0` (standard efter reset). Sættes `U2Xn` (bit 1 i `UCSRnA`), deles der med 8 i stedet for 16:
```
UBRR = f_cpu / (8 · baud) − 1         baud = f_cpu / (8 · (UBRR+1))
```
Det kan give mindre baud-fejl. 115200 @ 16 MHz: U2X = 0 → UBRR = 8 → 111 111 baud (**−3,5 %**). U2X = 1 → UBRR = 16 → 117 647 baud (**+2,1 %**).

**3,6864 MHz [ny]** er en klassisk UART-krystalfrekvens, fordi den giver 0 % baud-fejl for standard baud rates (derfor optræder den i slide-quizzerne).

## 7. Kode
```c
void InitUART0(void)
{
    UBRR0  = 103;                          // 9600 baud @ 16 MHz
    UCSR0B = (1<<RXEN0) | (1<<TXEN0);      // = 0b00011000
    UCSR0C = (1<<UCSZ01) | (1<<UCSZ00);    // 8 databit = 0b00000110
}
void SendChar(char c)
{
    while ((UCSR0A & (1<<UDRE0)) == 0) {}  // vent til UDR er klar (bit 5)
    UDR0 = c;
}
char ReadChar(void)
{
    while ((UCSR0A & (1<<RXC0)) == 0) {}   // vent til tegn modtaget (bit 7)
    return UDR0;
}
```
**Slide-quiz (s. 475):** korrekt = `while ((UCSR0A & 0b00100000) == 0) {}` (AND med maske, vent *mens* bit = 0).
**Slide-quiz (s. 504):** modtagelse: slidens udgave er `while (UCSR0A & 0b10000000 == 0)`.
> ⚠ I C binder `==` stærkere end `&`, så det er skrevet `UCSR0A & (0b10000000 == 0)` = `UCSR0A & 0` = altid 0. **Korrekt skrivemåde er med parentes:** `(UCSR0A & 0b10000000) == 0`. Princippet (vent mens RXC = 0) er den rigtige løsning.

**Samme venten i assembly [ny]:** `UCSR0A` ligger i extended I/O, så `SBIS` kan ikke bruges. Læs med `LDS` og test med `SBRS` (se L08 §4):
```
W:  LDS  R17,UCSR0A
    SBRS R17,5        ; UDRE0 (bit 5); RXC0 er bit 7
    RJMP W
    STS  UDR0,R16
```

## 8. Interrupt-styret modtagelse (lektion 18)
- Enable: `RXCIEn = 1` (UCSRnB bit 7) + `sei()`.
- ISR: `ISR(USART0_RX_vect) { c = UDR0; }`: tegnet **ligger allerede klar** i UDR (ingen venten).
- `UDRIEn`: interrupt, når UDR er tom (klar til næste send). `TXCIEn`: når send-skifteregister er tomt (sjældnere brugt).

## 9. Tekst, tal og pointere
- ASCII er blot en aftale: '0' = 48, 'A' = 65, '\n' = 10, '\r' = 13.
- **Tekststreng** = `char`-array afsluttet med **NUL (0)**: "Viggo" fylder **6** bytes.
- `itoa(val, str, 10)` (`<stdlib.h>`) laver tal om til tekst; `char s[7]` rummer 5 cifre + NUL (uint16_t max 65535).
- Pointere: `*` erklærer/dereferer, `&` giver adresse. **Array-navn = adresse på element 0.**
- `SendString(char *s)`: send tegn, indtil `*s == 0`.

## 10. Fælder
- Skrive til UDR uden at vente på UDRE.
- `&` vs `==` præcedens (afsnit 7).
- Baud-fejl ved forkert F_CPU.
- Forkert paritet/stopbit på den ene side.
- Glemme NUL-terminering eller for lille array.
- Glemme at sætte RXEN/TXEN.
