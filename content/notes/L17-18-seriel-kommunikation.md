# Lektion 17–18 – Seriel kommunikation (UART/USART)

> Kilde: slides s. 447–534. **[ny]** = min uddybning.

## 1. Idé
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

**Bittabeller [ny]** (som i databogen og på slide 470–472). Bit 7 står til venstre, ligesom første ciffer efter `0b`. "–" er en ubrugt bit.

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| UCSRnA | RXCn | TXCn | UDREn | FEn | DORn | UPEn | U2Xn | MPCMn |
| Efter reset | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| UCSRnB | RXCIEn | TXCIEn | UDRIEn | RXENn | TXENn | UCSZn2 | RXB8n | TXB8n |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

| Bit | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| UCSRnC | UMSELn1 | UMSELn0 | UPMn1 | UPMn0 | USBSn | UCSZn1 | UCSZn0 | UCPOLn |
| Efter reset | 0 | 0 | 0 | 0 | 0 | 1 | 1 | 0 |

**UCSZ er delt over to registre [ny]:** UCSZn1:0 ligger i **UCSRnC bit 2:1**, men UCSZn2 ligger i **UCSRnB bit 2**. Ved 5–8 databit er UCSZn2 = 0 (som efter reset), så kun UCSRnC skal sættes. Kun 9 databit kræver UCSZn2 = 1.

**Sådan læses et register med tabellen [ny]:**
- `UCSR0C = 0b00000110`: bit 7:6 UMSEL = 00 (asynkron) · bit 5:4 UPM = 00 (ingen paritet) · bit 3 USBS = 0 (1 stopbit) · bit 2:1 UCSZ = 11 (8 databit) · bit 0 UCPOL = 0. Altså **8N1**, og det er også værdien efter reset.
- `UCSR0B = (1<<RXEN0) | (1<<TXEN0)` = `0b00011000`: bit 4 (RXEN0) og bit 3 (TXEN0).
- `UDRE0` er bit 5 i UCSR0A, så `(1<<UDRE0)` = `0b00100000` (som i slide-quizzen s. 475). UDREn er 1 efter reset, fordi UDR er tom.

- **UDRn**: data (fysisk to registre: skriv = send, læs = modtaget tegn)
- **UCSRnA** (status): **RXCn (bit 7)** nyt tegn modtaget · **TXCn (6)** send færdig · **UDREn (5)** klar til at skrive nyt tegn · FEn (4) framing error · DORn (3) data overrun · PEn (2) paritetsfejl
- **UCSRnB**: RXENn (bit 4) enable modtager · TXENn (bit 3) enable sender · **RXCIEn (7)** RX-interrupt · TXCIEn (6) · UDRIEn (5)
- **UCSRnC**: UMSELn1:0 = 00 asynkron · UPMn1:0 paritet (00 ingen, 10 even, 11 odd) · USBSn (0 = 1 stopbit, 1 = 2) · UCSZn1:0 databit
- UCSZn2:0: 000 = 5-bit, 001 = 6, 010 = 7, **011 = 8-bit**, 111 = 9-bit
- **UBRRn** (UBRRHn:UBRRLn): baud rate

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
