"""Assembly-focused questions (asm<->C, timers from assembly, delays in time, UART/INT/ADC in asm). Numbers asserted."""
import json, os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "questions")
LET = "ABCDEFG"
X = "Forkert, se forklaringen."
F = 16_000_000


def mcq(id, topic, diff, q, options, ans, expl, code=None):
    opts = []
    for i, o in enumerate(options):
        t, w = (o, None) if isinstance(o, str) else o
        opts.append({"id": LET[i], "text": t, "why": w or ("Rigtigt." if i == ans else X)})
    return {"id": id, "lesson": "ASM", "type": "mcq", "source": "new", "slide": None, "topic": topic,
            "difficulty": diff, "question": q, "code": code, "options": opts, "answer": LET[ans], "explanation": expl}


def fill(id, topic, diff, q, code, gaps, expl):
    return {"id": id, "lesson": "ASM", "type": "fill", "source": "new", "slide": None, "topic": topic,
            "difficulty": diff, "question": q, "code": code, "gaps": gaps, "explanation": expl}


# ---------- numeric checks
assert F / 64 == 250_000 and 1 / 250_000 == 4e-6
assert 65536 * 4e-6 == 0.262144
assert 65536 - 25000 == 40536 == 0x9E58 and round(25000 * 4e-6, 9) == 0.1
assert F / (64 * (1 + 249)) == 1000 and F / (2 * 64 * 250) == 500
assert abs(F / (1024 * (1 + 155)) - 100.16) < 0.01
assert (256 - 6) * 256 / F == 0.004
assert F / 256 == 62500 and 62500 - 1 == 62499 == 0xF423 and 0xF4 == 244 and 0x23 == 35
assert F / 1024 == 15625 and 65536 - 15625 == 49911 == 0xC2F7
assert round(F / (64 * 256), 2) == 976.56 and round(64 / 255 * 100, 1) == 25.1
assert 0b00001011 == (1 << 3) | 0b011 and 0b00001101 == (1 << 3) | 0b101
c800 = 1 + 199 * 4 + 3
assert c800 == 800 and c800 / F * 1e6 == 50
assert 5060 / F * 1e6 == 316.25
assert 256 * 3 - 1 == 767 and round(767 / F * 1e6, 1) == 47.9
assert 4000 * 4 == 16000 and 16000 / F == 0.001
assert round(F / (16 * 104)) == 9615 and 16_000_000 // (16 * 9600) - 1 == 103
assert 0b10000111 & 0b111 == 7 and F / 128 == 125_000
assert 0b00110011 == 51 and 0x1234 >> 8 == 0x12 and 0x1234 & 0xFF == 0x34
cyc_loop10 = 1 + 9 * 3 + 2
assert cyc_loop10 == 30

Q = []
# ======= asm <-> C
Q += [
    mcq("ASM-01", "asm↔C", 1, "Hvilken C-linje svarer til assemblykoden?",
        [("DDRB = 0xFF;", "Rigtigt: alle ben på PB bliver udgange."), ("PORTB = 0xFF;", "Det ville være OUT PORTB,R16."), ("PINB = 0xFF;", X), ("DDRB = 0x00;", "Det er indgange.")], 0,
        "OUT DDRB skriver hele registeret = `DDRB = ...`.", code="LDI R16,0xFF\nOUT DDRB,R16"),
    mcq("ASM-02", "asm↔C", 1, "Hvilken C-linje svarer til `SBI PORTB,3`?",
        [("PORTB = (1<<3);", "Nulstiller de andre bits."), ("PORTB |= (1<<3);", "Rigtigt."), ("PORTB &= ~(1<<3);", "Det er CBI."), ("PORTB ^= (1<<3);", "Toggle.")], 1, "SBI = sæt én bit uden at røre resten."),
    mcq("ASM-03", "asm↔C", 1, "Hvilken C-linje svarer til `CBI PORTB,5`?",
        [("PORTB &= ~(1<<5);", "Rigtigt."), ("PORTB |= (1<<5);", "Det er SBI."), ("PORTB &= (1<<5);", "Beholder kun bit 5."), ("PORTB = ~(1<<5);", "Ændrer alle bits.")], 0, "AND med inverteret maske."),
    mcq("ASM-04", "asm↔C", 2, "Hvad svarer koden til i C? (hop til LABEL sker hvis Z = 1)",
        [("if ((PINA & (1<<2)) == 0) { ... }", "Rigtigt: ANDI giver 0 når bit 2 er 0 → Z = 1 → BREQ hopper."), ("if (PINA & (1<<2)) { ... }", "Omvendt: BREQ hopper når bit er 0."), ("if (PINA == 2) { ... }", X), ("if (DDRA & (1<<2)) { ... }", X)], 0,
        "ANDI maskerer bit 2; resultat 0 ⇒ Z = 1.", code="IN R16,PINA\nANDI R16,0b00000100\nBREQ LABEL"),
    mcq("ASM-05", "asm↔C", 2, "Hvad svarer koden til i C, og hvilke ben er indgange med pull-up?",
        [("DDRC = 0x0F; PORTC = 0xF0; — PC4–PC7 er indgange med pull-up", "Rigtigt."), ("DDRC = 0xF0; PORTC = 0x0F; — PC0–PC3 er indgange med pull-up", "Omvendt."), ("DDRC = 0x0F; PORTC = 0x0F; — alle er udgange", X), ("PINC = 0x0F; PORTC = 0xF0;", X)], 0,
        "DDR 0b00001111: PC0–3 udgange (værdi 0), PC4–7 indgange. PORT bit 1 på indgang = pull-up.",
        code="LDI R16,0b00001111\nOUT DDRC,R16\nLDI R16,0b11110000\nOUT PORTC,R16"),
    mcq("ASM-06", "asm↔C", 2, "Hvilken C-løkke svarer til assemblyløkken?",
        [("for (i = 10; i > 0; i--) { x++; }", "Rigtigt: R16 tæller ned fra 10 til 0; 10 gennemløb."), ("for (i = 0; i < 10; i++) { x--; }", "Forkert retning på x."), ("while (1) { x++; }", "Løkken stopper, når R16 = 0."), ("for (i = 10; i >= 0; i--) { x++; }", "Det ville være 11 gennemløb.")], 0,
        "DEC sætter Z når R16 = 0; BRNE hopper så længe R16 ≠ 0.", code="  LDI R16,10\nL: INC R17\n  DEC R16\n  BRNE L"),
    mcq("ASM-07", "asm↔C", 2, "Hvad gør denne kode, og hvilket C-udtryk svarer det til?",
        [("Venter til PA0 = 1: `while ((PINA & (1<<0)) == 0) {}`", "Rigtigt: SBIS springer RJMP over, når bit = 1."), ("Venter til PA0 = 0: `while (PINA & (1<<0)) {}`", "Omvendt."), ("Springer altid til L", X), ("Sætter PA0", X)], 0,
        "Er bit = 0, udføres RJMP L (vent videre); er den 1, skippes RJMP, og programmet fortsætter.", code="L: SBIS PINA,0\n   RJMP L"),
    mcq("ASM-08", "asm↔C", 2, "Hvilken assembly svarer til `PORTB ^= (1<<2);`?",
        [("IN R16,PORTB / LDI R17,0b100 / EOR R16,R17 / OUT PORTB,R16", "Rigtigt: EOR inverterer bit 2."), ("IN R16,PORTB / LDI R17,0b100 / OR R16,R17 / OUT PORTB,R16", "OR sætter kun."), ("IN R16,PORTB / LDI R17,0b100 / AND R16,R17 / OUT PORTB,R16", "AND nulstiller/isolerer."), ("LDI R16,0b100 / OUT PORTB,R16", "Overskriver hele porten.")], 0, "XOR med 1 toggler."),
    mcq("ASM-09", "asm↔C", 3, "`unsigned int x = 0x1234;` ligger i R25:R24 (avr-gcc). Hvilke registre indeholder hvad?",
        [("R24 = 0x34, R25 = 0x12", "Rigtigt: lav byte i det laveste register (little endian)."), ("R24 = 0x12, R25 = 0x34", "Omvendt."), ("R24 = 0x1234", "Et register er kun 8 bit."), ("R25 = 0x1234", X)], 0, "Samme som ADD/ADC: lav byte først.", code=None),
    mcq("ASM-10", "asm↔C", 2, "Du vil skrive til PORTH i assembly. Hvilken instruktion?",
        [("OUT PORTH,R16", "PORTH ligger uden for IN/OUT-området."), ("STS PORTH,R16", "Rigtigt (compileren genererer også STS)."), ("SBI PORTH,0", "SBI/CBI kun for I/O-adresse < 0x20."), ("MOV PORTH,R16", X)], 1, "Porte H, J, K, L har adresser > 0x5F."),
    mcq("ASM-11", "asm↔C", 3, "Hvilken C-løkke svarer til dette stykke assembly?",
        [("do { x++; } while (x < 10);", "Rigtigt: CPI sammenligner, BRLO hopper tilbage når x < 10 (unsigned)."), ("while (x < 10) { x++; }", "Testen sker før første gennemløb."), ("do { x++; } while (x > 10);", X), ("for (;;) { x++; }", X)], 0, "Testen står til sidst → do-while.", code="L: INC R16\n   CPI R16,10\n   BRLO L"),
    mcq("ASM-12", "asm↔C", 1, "Hvilken C-linje svarer til `SER R16 / OUT PORTB,R16`?",
        [("PORTB = 0xFF;", "Rigtigt: SER sætter alle bits."), ("PORTB = 0x00;", "Det er CLR."), ("DDRB = 0xFF;", "Ville være OUT DDRB."), ("PORTB = 0x01;", X)], 0, "SER = sæt alle bits (kun R16–R31)."),
    fill("ASM-F1", "asm↔C", 2, "Oversæt C til assembly: sæt PB7 til udgang og nulstil PB2 uden at ændre andre bits.",
         "{{1}} DDRB,7\n{{2}} PORTB,2",
         [{"id": "1", "accept": ["SBI"], "options": ["SBI", "CBI", "OUT", "SBIS"]}, {"id": "2", "accept": ["CBI"], "options": ["CBI", "SBI", "IN", "SBIC"]}],
         "SBI sætter, CBI nulstiller; begge virker kun på I/O-adresser < 0x20 (PORTB/DDRB er OK)."),
]

# ======= timers from assembly
Q += [
    mcq("ASM-13", "timer fra assembly", 2, "f_cpu = 16 MHz, Timer 1. Hvilken prescaler er valgt, og hvor lang er en tick?",
        [("N = 64, tick = 4 µs", "Rigtigt: CS12:0 = 011 → 64; 64/16 MHz = 4 µs."), ("N = 8, tick = 0,5 µs", "CS = 010 er 8."), ("N = 256, tick = 16 µs", "CS = 100 er 256."), ("Timeren er stoppet", "CS = 000 ville stoppe den.")], 0,
        "CS-koder: 001 = 1, 010 = 8, 011 = 64, 100 = 256, 101 = 1024. TCCR1B = 0x03.", code="LDI R16,0x00\nSTS TCCR1A,R16\nLDI R16,0x03\nSTS TCCR1B,R16"),
    mcq("ASM-14", "timer fra assembly", 3, "Timer 1 kører i Normal mode med N = 64 (f_cpu = 16 MHz) og TCNT1 = 0 ved start. Hvor lang tid går der til overflow?",
        [("65,5 ms", X), ("262,1 ms", "Rigtigt: 65536 · 4 µs = 262,144 ms."), ("4 µs", "Det er én tick."), ("1,05 s", X)], 1, "Overflow efter 65536 ticks (16 bit).", code="LDI R16,0x03\nSTS TCCR1B,R16\n; TCNT1 = 0"),
    mcq("ASM-15", "timer fra assembly", 3, "Timer 1, N = 64, f_cpu = 16 MHz. Hvilken tid giver overflow, når koden har sat TCNT1 = 0x9E58?",
        [("100 ms", "Rigtigt: 0x9E58 = 40536; 65536 − 40536 = 25000 ticks · 4 µs = 100 ms."), ("40,5 ms", X), ("262 ms", "Det er fra 0."), ("25 ms", X)], 0, "Husk HIGH først: TCNT1H = 0x9E, TCNT1L = 0x58.",
        code="LDI R16,0x9E\nSTS TCNT1H,R16\nLDI R16,0x58\nSTS TCNT1L,R16"),
    mcq("ASM-16", "timer fra assembly", 3, "Timer 1 i CTC-mode. Hvad er match-frekvensen (f_cpu = 16 MHz)? WGM12 = bit 3, CS = 011.",
        [("1000 Hz", "Rigtigt: 16 MHz / (64 · 250) = 1000 Hz."), ("250 Hz", X), ("4 kHz", X), ("500 Hz", "Det er pinnens frekvens, hvis COM1A0 toggler.")], 0,
        "TCCR1B = 0b00001011 = CTC (mode 4) + N = 64. OCR1A = 249 → 250 ticks.", code="LDI R16,0b00001011\nSTS TCCR1B,R16\nLDI R16,0\nSTS OCR1AH,R16\nLDI R16,249\nSTS OCR1AL,R16"),
    mcq("ASM-17", "timer fra assembly", 3, "Samme som før, men TCCR1A = 0b01000000 (COM1A0 = 1) og OC1A (PB5) er udgang. Hvilken frekvens har signalet på PB5?",
        [("1000 Hz", "Det er match-frekvensen."), ("500 Hz", "Rigtigt: pinnen toggler ved hvert match → f/2."), ("2000 Hz", X), ("250 Hz", X)], 1, "f_pin = f_cpu / (2 · N · (1 + OCR))."),
    mcq("ASM-18", "timer fra assembly", 3, "Timer 0 CTC: TCCR0A = 0b00000010, TCCR0B = 0b00000101, OCR0A = 155, f_cpu = 16 MHz. Hvad er match-frekvensen?",
        [("ca. 100 Hz", "Rigtigt: N = 1024; 16 MHz / (1024 · 156) ≈ 100,16 Hz."), ("ca. 1 kHz", X), ("ca. 10 Hz", X), ("ca. 400 Hz", "Det ville være N = 256.")], 0, "CS02:0 = 101 → 1024."),
    mcq("ASM-19", "timer fra assembly", 3, "Timer 0 Normal mode, N = 256 (TCCR0B = 0b00000100), TCNT0 sættes til 6. Hvor lang tid til overflow ved 16 MHz?",
        [("4 ms", "Rigtigt: (256 − 6) · 256 / 16 MHz = 4 ms."), ("4,1 ms", "Det ville være 256 ticks."), ("16 µs", X), ("1 ms", X)], 0, "250 ticks · 16 µs = 4 ms."),
    mcq("ASM-20", "timer fra assembly", 3, "Du vil have 1 s mellem overflow med Timer 1 (Normal), N = 1024, 16 MHz. Hvilken startværdi i TCNT1?",
        [("0xC2F7 (49911)", "Rigtigt: 16 MHz / 1024 = 15625 ticks/s; 65536 − 15625 = 49911."), ("0x3D09 (15625)", "Det er antal ticks, ikke startværdien."), ("0xF423 (62499)", "Det er OCR i CTC med N = 256."), ("0x0000", X)], 0, "x = (MAX+1) − T · f_cpu / N."),
    mcq("ASM-21", "timer fra assembly", 3, "Du vil have 1 Hz match-frekvens med Timer 1 CTC, N = 256, 16 MHz. Hvad skal OCR1AH og OCR1AL være?",
        [("OCR1AH = 244, OCR1AL = 35", "Rigtigt: OCR = 62500 − 1 = 62499 = 0xF423."), ("OCR1AH = 244, OCR1AL = 36", "Glemt '−1'."), ("OCR1AH = 35, OCR1AL = 244", "Bytes byttet om."), ("OCR1AH = 0, OCR1AL = 255", X)], 0, "16 MHz / 256 = 62500 Hz; OCR = 62500 − 1."),
    mcq("ASM-22", "timer fra assembly", 3, "Timer 0 Fast PWM: TCCR0A = 0b10000011, TCCR0B = 0b00000011, OCR0A = 64, 16 MHz. Hvad er PWM-frekvens og duty cycle?",
        [("ca. 977 Hz, ca. 25 %", "Rigtigt: 16 MHz / (64 · 256) = 976,6 Hz; 64/255 ≈ 25 %."), ("ca. 977 Hz, ca. 75 %", "COM0A1:0 = 10 er ikke-inverterende."), ("ca. 31 kHz, ca. 25 %", "Det er N = 1."), ("ca. 490 Hz, ca. 50 %", X)], 0, "WGM01:00 = 11 → Fast PWM, TOP = 255."),
    mcq("ASM-23", "timer fra assembly", 2, "Hvilken instruktion skal bruges til at skrive til TCCR1B (data-adresse 0x81)?",
        [("OUT", "OUT når kun I/O-adresser 0x00–0x3F."), ("STS", "Rigtigt: udvidet I/O."), ("SBI", "Kun I/O-adresser < 0x20."), ("MOV", X)], 1, "TCCR1A/B, TIMSK0..5, UBRRn, ADCSRA m.fl. ligger i udvidet I/O → STS/LDS."),
    mcq("ASM-24", "timer fra assembly", 3, "Hvilken rækkefølge er rigtig for 16-bit registre som OCR1A i assembly?",
        [("Skriv: HIGH først, derefter LOW. Læs: LOW først, derefter HIGH", "Rigtigt: den fælles TEMP-byte sikrer atomisk adgang."), ("Skriv: LOW først, derefter HIGH", "Forkert for skrivning."), ("Rækkefølge er ligegyldig", X), ("Kun LOW skrives", X)], 0, "I C klarer compileren det med `OCR1A = 249;`."),
    mcq("ASM-25", "timer fra assembly", 3, "Overflow-flaget TOV1 skal nulstilles. Hvilken kode er rigtig?",
        [("LDI R16,0b00000001 / OUT TIFR1,R16", "Rigtigt: skriv 1 til TOV1, og 0 til de andre flag."), ("SBI TIFR1,0", "SBI er read-modify-write og kan nulstille andre ventende flag ved et uheld."), ("CBI TIFR1,0", "Skrivning af 0 nulstiller ikke flaget."), ("LDI R16,0 / OUT TIFR1,R16", "Skriver 0: gør ingenting.")], 0, "Flag nulstilles ved at skrive 1."),
    fill("ASM-F2", "timer fra assembly", 3, "Udfyld koden: Timer 1 CTC (WGM12), prescaler 256, OCR1A = 62499.",
         "LDI R16,{{1}}\nSTS TCCR1B,R16\nLDI R16,{{2}}\nSTS OCR1AH,R16\nLDI R16,{{3}}\nSTS OCR1AL,R16",
         [{"id": "1", "accept": ["0b00001100", "0x0C", "12"], "options": ["0b00001100", "0b00001011", "0b00001101", "0b00000100"]},
          {"id": "2", "accept": ["0xF4", "244", "0b11110100"], "options": ["0xF4", "0x23", "0xFF", "0x62"]},
          {"id": "3", "accept": ["0x23", "35", "0b00100011"], "options": ["0x23", "0xF4", "0x24", "0x00"]}],
         "WGM12 = bit 3 (8) + CS = 100 (4) = 0b1100 = 12. OCR = 0xF423 → H = 0xF4, L = 0x23."),
]
assert 0b00001100 == 12

# ======= delays in time
Q += [
    mcq("ASM-26", "delay i tid", 3, "Hvor lang tid tager koden ved f_cpu = 16 MHz?",
        [("12,5 µs", "Det ville være 200 cyklusser."), ("50 µs", "Rigtigt: 1 + 199 · 4 + 3 = 800 cyklusser; 800 / 16 MHz."), ("200 µs", X), ("800 µs", "Det er 800 cyklusser, ikke µs.")], 1,
        "Pr. omgang NOP 1 + DEC 1 + BRNE 2 = 4; sidste omgang BRNE 1 → 3; plus LDI 1.", code="LDI R16,200\nL: NOP\n DEC R16\n BRNE L"),
    mcq("ASM-27", "delay i tid", 3, "Den indlejrede løkke fra lektion 5–6 tager 5060 cyklusser. Hvor lang tid er det ved 16 MHz?",
        [("316,25 µs", "Rigtigt: 5060 / 16 MHz."), ("5,06 ms", "Det ville være 1 MHz."), ("31,6 µs", X), ("63 ns", X)], 0, "T = cyklusser / f_cpu."),
    mcq("ASM-28", "delay i tid", 2, "Hvad er den længste forsinkelse én 8-bit løkke (DEC + BRNE, start R16 = 0) kan give ved 16 MHz?",
        [("ca. 47,9 µs", "Rigtigt: 256 gennemløb: 256 · 3 − 1 = 767 cyklusser."), ("ca. 1 ms", "Kræver flere løkker."), ("ca. 16 µs", X), ("ca. 256 µs", X)], 0, "Derfor bruger man indlejrede løkker eller 16-bit tællere til ms-delays."),
    mcq("ASM-29", "delay i tid", 3, "En 16-bit løkke: `L: SBIW R24,1` (2 cyklusser) og `BRNE L` (2/1). Ca. hvilken startværdi i R25:R24 giver ca. 1 ms ved 16 MHz?",
        [("ca. 4000", "Rigtigt: 1 ms = 16000 cyklusser; 4 cyklusser pr. omgang → 4000."), ("ca. 16000", "Det er antal cyklusser."), ("ca. 1000", X), ("ca. 64000", X)], 0, "Antal omgange = cyklusser / cyklusser pr. omgang."),
]

# ======= UART / INT / ADC in assembly
Q += [
    mcq("ASM-30", "UART i asm", 2, "Hvilken baud rate giver koden ved 16 MHz? Og hvorfor STS?",
        [("9600 baud; UBRR0L/H ligger i udvidet I/O", "Rigtigt: 16 MHz / (16 · 104) ≈ 9600."), ("115200 baud; STS er hurtigere end OUT", X), ("9600 baud; OUT virker ikke på registre", X), ("19200 baud; UBRR0 = 103", "19200 kræver UBRR = 51.")], 0, "UBRR = f_cpu / (16 · baud) − 1 = 103.",
        code="LDI R16,103\nSTS UBRR0L,R16\nCLR R16\nSTS UBRR0H,R16"),
    mcq("ASM-31", "UART i asm", 2, "Hvilken værdi enabler modtager og sender på USART0 (UCSR0B)?",
        [("0b00011000", "Rigtigt: RXEN0 = bit 4, TXEN0 = bit 3."), ("0b10011000", "Aktiverer også RX-interrupt."), ("0b00000110", "UCSZ-bits i UCSR0C."), ("0b11000000", X)], 0, "RXEN + TXEN."),
    mcq("ASM-32", "UART i asm", 3, "Hvad gør denne venteløkke?",
        [("Venter til UDR0 er klar til at sende (UDRE0 = 1)", "Rigtigt: SBRS skipper RJMP, når bit 5 = 1."), ("Venter til et tegn er modtaget", "Det ville teste bit 7 (RXC0)."), ("Sender et tegn", X), ("Er en uendelig løkke", X)], 0, "SBRS = skip if bit in register is set.", code="W: LDS R17,UCSR0A\n   SBRS R17,5\n   RJMP W"),
    mcq("ASM-33", "ADC i asm", 2, "Hvad betyder `LDI R16,0b10000111 / STS ADCSRA,R16` ved 16 MHz?",
        [("ADC enabled, prescaler 128 → ADC-clock 125 kHz", "Rigtigt: ADEN = bit 7, ADPS2:0 = 111 → 128."), ("ADC startet, prescaler 128", "ADSC (bit 6) er 0."), ("ADC enabled, prescaler 2", X), ("Interrupt enabled", "ADIE er bit 3.")], 0, "16 MHz / 128 = 125 kHz (inden for 50–200 kHz)."),
    mcq("ASM-34", "ADC i asm", 3, "Hvad gør venteløkken efter ADSC er sat?",
        [("Venter til ADSC = 0 (konvertering færdig)", "Rigtigt: SBRC skipper RJMP, når bit 6 = 0."), ("Venter til ADSC = 1", "Omvendt."), ("Venter til ADIE = 1", X), ("Nulstiller ADC'en", X)], 0, "SBRC = skip if bit in register is cleared.", code="W: LDS R16,ADCSRA\n   SBRC R16,6\n   RJMP W"),
    mcq("ASM-35", "ADC i asm", 3, "I hvilken rækkefølge læser man ADC-resultatet i assembly?",
        [("ADCL først, derefter ADCH", "Rigtigt: aflæsning af ADCL låser ADCH, så de to bytes hører til samme måling."), ("ADCH først, derefter ADCL", "Så kan resultatet blive blandet."), ("Kun ADCH", "Kun ved ADLAR = 1 og 8 bit."), ("Rækkefølgen er ligegyldig", X)], 0, "I C: `ADCW`."),
    mcq("ASM-36", "interrupt i asm", 2, "Hvad er forskellen på RET og RETI?",
        [("RETI sætter I-flaget igen (genaktiverer interrupts)", "Rigtigt."), ("RETI er hurtigere", X), ("RETI gemmer SREG", X), ("Ingen forskel", X)], 0, "Ved ISR-start nulstilles I; RETI sætter den og returnerer."),
    mcq("ASM-37", "interrupt i asm", 3, "Hvorfor gemmer en assembly-ISR ofte SREG (IN R16,SREG / PUSH R16 … POP R16 / OUT SREG,R16)?",
        [("ALU-instruktioner i ISR'en ændrer flagene, og hovedprogrammet ville se forkerte flag", "Rigtigt."), ("Fordi SREG nulstilles ved reset", X), ("Fordi RETI ikke virker ellers", X), ("Fordi stacken ellers fyldes", X)], 0, "Context saving: gem alt, ISR'en ændrer (registre + SREG)."),
    mcq("ASM-38", "interrupt i asm", 3, "På ATmega2560 starter vektortabellen ved adresse 0. Hvilken kode står typisk på 0x0000 og 0x0002?",
        [("JMP RESET på 0x0000 og JMP INT0_ISR på 0x0002", "Rigtigt: reset-vektor først, derefter INT0 (hver vektor er 2 ord på Mega2560)."), ("JMP INT0_ISR på 0x0000 og RESET på 0x0002", "Omvendt."), ("Selve ISR-koden direkte på 0x0002", "Der er kun plads til ét JMP."), ("Der er ingen vektortabel", X)], 0, "Vektor nr. 1 = RESET, nr. 2 = INT0 (databog). I C klarer `ISR(INT0_vect)` det."),
    mcq("ASM-39", "interrupt i asm", 2, "Hvilken instruktion kan IKKE bruges til at skrive EICRA (data-adresse 0x69, udvidet I/O)?",
        [("OUT EICRA,R16", "Rigtigt (kan ikke): OUT når kun I/O-adresser 0x00–0x3F."), ("STS EICRA,R16", "Det er den rigtige instruktion."), ("LDI + STS i sekvens", "Det er standardmåden: LDI R16,... / STS EICRA,R16."), ("ST X,R16 med X = 0x69", "Virker, men er besværligt.")], 0, "EICRA/EICRB, TIMSKn, TCCR1x, UBRRn, ADCSRA ligger i udvidet I/O → STS/LDS. EIMSK (I/O 0x1D) kan skrives med OUT."),
    mcq("ASM-40", "interrupt i asm", 2, "Hvilken instruktion enabler globale interrupts?",
        [("SEI", "Rigtigt: sætter I-flaget."), ("CLI", "Slår interrupts fra."), ("SEC", "Sætter carry."), ("SET", "Sætter T-flaget.")], 0, "I C: sei()."),
]

ids = [q["id"] for q in Q]
assert len(ids) == len(set(ids))
for q in Q:
    if q["type"] == "mcq":
        assert q["answer"] in [o["id"] for o in q["options"]], q["id"]
    else:
        for g in q["gaps"]:
            assert any(a in g["options"] for a in g["accept"]), q["id"]
json.dump(Q, open(os.path.join(OUT, "ASM.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("ASM", len(Q), "questions")
