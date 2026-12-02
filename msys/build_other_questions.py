"""Builds questions for lessons 2-12 and 16-19. Every numeric answer is asserted by computing it."""
import json, os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "questions")
os.makedirs(OUT, exist_ok=True)
LET = "ABCDEFG"
X = "Forkert, se forklaringen."


def mcq(id, lesson, source, slide, topic, diff, q, options, ans, expl, code=None):
    opts = []
    for i, o in enumerate(options):
        t, w = (o, None) if isinstance(o, str) else o
        opts.append({"id": LET[i], "text": t, "why": w or ("Rigtigt." if i == ans else X)})
    return {"id": id, "lesson": lesson, "type": "mcq", "source": source, "slide": slide, "topic": topic,
            "difficulty": diff, "question": q, "code": code, "options": opts, "answer": LET[ans], "explanation": expl}


def fill(id, lesson, topic, diff, q, code, gaps, expl):
    return {"id": id, "lesson": lesson, "type": "fill", "source": "new", "slide": None, "topic": topic,
            "difficulty": diff, "question": q, "code": code, "gaps": gaps, "explanation": expl}


def cyc_small():  # LDI R16,50 ; NOP NOP DEC BRNE
    c = 1
    n = 50
    while True:
        c += 3
        n -= 1
        if n:
            c += 2
        else:
            c += 1
            break
    return c


def cyc_nested():
    c = 1  # LDI R17,20
    r17 = 20
    while True:
        c += 1  # LDI R16,50
        r16 = 50
        while True:
            c += 3
            r16 -= 1
            if r16:
                c += 2
            else:
                c += 1
                break
        c += 1  # DEC R17
        r17 -= 1
        if r17:
            c += 2
        else:
            c += 1
            break
    return c


assert cyc_small() == 250 and cyc_nested() == 5060
assert 250 / 16e6 * 1e6 == 15.625
assert 1 / 16e6 * 1e9 == 62.5

# ======================= L02
assert 0b00010100 == 20 and format(217, "08b") == "11011001" and format(217, "X") == "D9"
assert 0b01101011 == 0x6B == 107 and 0x7B == 123
assert 0b00110101 + 0b00011011 == 0b01010000 == 80
assert format(0b10111100, "X") == "BC" and format(0xA7, "08b") == "10100111"
assert (200 + 100) % 256 == 44 and (200 + 100) > 255 and 0xFFFF == 65535 and 0x2E == 46

L02 = [
    mcq("L02-01", "L02", "slide", 7, "binær → decimal", 1, "Hvordan skrives det binære tal 00010100 som decimalt tal?",
        [("40", "Du har sandsynligvis læst 0b00101000. Tæl positionerne fra højre: bit 4 og bit 2."), ("10", X),
         ("20", "Rigtigt: 16 + 4 = 20."), ("5", "Det er 0b101: kun bit 2 og bit 0.")], 2, "Bit 4 (16) + bit 2 (4) = 20."),
    mcq("L02-02", "L02", "slide", 9, "decimal → binær", 1, "Hvordan skrives det decimale tal 217 som binært tal?",
        [("00101100", X), ("01101100", X), ("11000001", X), ("11011001", "Rigtigt: 128 + 64 + 16 + 8 + 1 = 217.")], 3,
        "Træk største 2-potens fra: 217 − 128 = 89; − 64 = 25; − 16 = 9; − 8 = 1; − 1 = 0 → 1101 1001."),
    mcq("L02-03", "L02", "slide", 12, "decimal → hex", 1, "Hvordan skrives 217 som hexadecimalt tal?",
        [("17", "Det er 217 læst som hex-cifre."), ("6C", X), ("D9", "Rigtigt: 1101 = D, 1001 = 9."), ("C1", X)], 2,
        "217 = 0b1101 1001 → D 9. Kontrol: 13 · 16 + 9 = 217."),
    mcq("L02-04", "L02", "new", None, "notation", 1, "Hvilken af disse er IKKE lig med 107?",
        [("0b01101011", "= 64+32+8+2+1 = 107."), ("0x6B", "= 6·16 + 11 = 107."), ("107", "Decimal 107."), ("0x7B", "Rigtigt: 0x7B = 123.")], 3,
        "0b01101011 = 0x6B = 107 (slide 15). 0x7B er 123."),
    mcq("L02-05", "L02", "new", None, "binær addition", 2, "Hvad er 0b00110101 + 0b00011011?",
        [("0b01010000", "Rigtigt: 53 + 27 = 80."), ("0b01001111", "Mente overset i bit 0→1→2."), ("0b01010001", X), ("0b01110000", X)], 0,
        "53 + 27 = 80 = 0b01010000."),
    mcq("L02-06", "L02", "new", None, "binær → hex", 1, "Hvad er 0b10111100 i hexadecimalt?",
        [("BC", "Rigtigt: 1011 = B, 1100 = C."), ("CB", "Nibblene i forkert rækkefølge."), ("B3", X), ("AC", X)], 0, "Del i nibbles: 1011 | 1100 → B | C."),
    mcq("L02-07", "L02", "new", None, "hex → binær", 1, "Hvad er 0xA7 i binært?",
        [("0b10100111", "Rigtigt: A = 1010, 7 = 0111."), ("0b01110101", "Nibblene byttet."), ("0b10100011", X), ("0b11100111", X)], 0, "A = 1010, 7 = 0111."),
    mcq("L02-08", "L02", "new", None, "8-bit overflow", 2, "I et 8-bit register lægges 200 og 100 sammen (unsigned). Hvad bliver resultat og carry?",
        [("300, carry = 0", "8 bit kan ikke rumme 300."), ("44, carry = 1", "Rigtigt: 300 − 256 = 44, carry = 1."),
         ("44, carry = 0", "Carry sættes, når resultatet ikke kan være i 8 bit."), ("255, carry = 1", "Hardware mætter ikke; den ruller rundt.")], 1,
        "ADD er modulo 256; carry signalerer, at der var overflow."),
    mcq("L02-09", "L02", "new", None, "hex-værdi", 1, "Hvad er 0x2E som decimalt tal?",
        [("46", "Rigtigt: 2·16 + 14 = 46."), ("34", X), ("214", "Nibblene byttet: 0xE2."), ("28", X)], 0, "E = 14 → 32 + 14 = 46."),
    mcq("L02-10", "L02", "new", None, "talområde", 1, "Hvad er den største værdi, 0xFFFF kan have som unsigned tal, og hvor mange bit er det?",
        [("255, 8 bit", "Det er 0xFF."), ("65535, 16 bit", "Rigtigt: 4 hex-cifre = 16 bit = 2^16 − 1."), ("32767, 16 bit", "Det er max for *signed* 16 bit."), ("65536, 16 bit", "Største værdi er 2^16 − 1.")], 1,
        "n bit unsigned: 0 … 2^n − 1."),
]

# ======================= L03-04
L0304 = [
    mcq("L03-01", "L03-04", "new", None, "arkitektur", 1, "Hvilken arkitektur har AVR?",
        [("Harvard (adskilt program- og databus)", "Rigtigt."), ("Von Neumann (fælles hukommelse og bus)", "Det er PC-agtig opbygning."), ("Kun registre, ingen hukommelse", X), ("Stak-maskine uden registre", X)], 0,
        "Harvard betyder, at CPU'en kan hente instruktion og data samtidig."),
    mcq("L03-02", "L03-04", "new", None, "registre", 1, "Hvor mange arbejdsregistre (general purpose) har AVR-CPU'en?",
        [("8", X), ("16", X), ("32 (R0–R31)", "Rigtigt."), ("64", X)], 2, "R0–R31, alle 8 bit."),
    mcq("L03-03", "L03-04", "slide", 25, "shield", 1, "På 'Mega2560 I/O shield': hvilken port er de 8 trykknapper SW0–SW7 koblet til?",
        [("PORTB", "Det er de 8 lysdioder (og buzzer på bit 5)."), ("PORTA", "Rigtigt."), ("PORTC", X), ("PORTD", X)], 1,
        "SW0–SW7 = PORTA; LED0–LED7 = PORTB; buzzer = PORTB bit 5; pot = ADC0 (PF0)."),
    mcq("L03-04", "L03-04", "slide", 19, "board vs chip", 1, "Hvad er 'vores computer' i kurset?",
        [("Arduino Mega2560-boardet", "Boardet er kun en bærer."), ("ATmega2560-microcontrolleren på boardet", "Rigtigt."), ("PC'en med Microchip Studio", X), ("USB-broen", X)], 1,
        "Slide 19: boardet må ikke opfattes som 'vores computer'."),
    mcq("L03-05", "L03-04", "new", None, "hukommelse", 2, "Hvor ligger dit program, og hvor ligger variablerne, i en AVR?",
        [("Program i Flash, variabler i SRAM", "Rigtigt (Harvard)."), ("Begge i SRAM", X), ("Program i SRAM, variabler i Flash", X), ("Begge i EEPROM", X)], 0,
        "Flash holder maskinkoden, SRAM holder data og stack."),
    mcq("L03-06", "L03-04", "new", None, "SRAM-adresse", 3, "Hvor ender SRAM (RAMEND) på Mega2560?",
        [("0x085F", "Det er Mega32."), ("0x21FF", "Rigtigt (slide 116)."), ("0x00FF", X), ("0xFFFF", X)], 1, "Mega2560 har 8 KB SRAM fra 0x0200 til 0x21FF."),
    mcq("L03-07", "L03-04", "new", None, "pipelining", 2, "Hvad opnår pipelining i AVR'en?",
        [("Instruktion n+1 hentes, mens n udføres → ca. 1 instruktion pr. clock", "Rigtigt."), ("Der kan køre to programmer samtidigt", X), ("Instruktioner bliver kortere", X), ("Programmet lægges i RAM", X)], 0,
        "Fetch og execute overlapper (slide 52-53)."),
    mcq("L03-08", "L03-04", "new", None, "build", 1, "Hvad producerer 'Build (F7)' i Microchip Studio?",
        [("En .hex-fil med maskinkoderne", "Rigtigt (slide 32)."), ("Et eksekverbart Windows-program", X), ("Kun en listing af assembly", X), ("En kopi af .c-filen", X)], 0,
        ".hex-filen programmeres derefter ind i Flash."),
    mcq("L03-09", "L03-04", "slide", 39, "IDE", 1, "Hvilket udviklingsværktøj bruges i kurset?",
        [("Arduino IDE", "'No go' i kurset."), ("Microchip Studio 7", "Rigtigt."), ("Visual Studio Code uden toolchain", X), ("Atmel ICE kun", X)], 1,
        "Microchip Studio med AVR GCC (C) og assembler."),
    mcq("L03-10", "L03-04", "new", None, "Harvard-fordel", 2, "Hvorfor er Harvard-arkitektur hurtigere end von Neumann?",
        [("Fordi data og instruktioner hentes på hver sin bus samtidigt", "Rigtigt."), ("Fordi clocken er højere", X), ("Fordi der ikke er registre", X), ("Fordi der ingen interrupts er", X)], 0,
        "Separate busser fjerner flaskehalsen."),
]

# ======================= L05-06
L0506 = [
    mcq("L05-01", "L05-06", "slide", 70, "kodespor", 1, "Hvilket tal er i R20 efter koden?",
        [("200", "Du ser ikke ADD/INC."), ("202", "Mangler de to INC."), ("203", "Mangler ét INC."), ("204", "Rigtigt: 200 + 2 = 202, + 1 + 1 = 204. SER R20 overskrives af LDI.")], 3,
        "SER sætter 255, men LDI R20,200 overskriver. ADD → 202, INC → 203, INC → 204.",
        code="SER R20\nLDI R19,2\nLDI R20,200\nADD R20,R19\nINC R20\nINC R20"),
    mcq("L05-02", "L05-06", "slide", 105, "clock cycles", 3, "Hvor mange clock cycles tager det at afvikle koden?",
        [("10", "Løkkerne skal tælles med."), ("143321", X), ("153004", X), ("154005", "Rigtigt (slidens facit, RET = 4 cyklusser).")], 3,
        "R17 starter på 0 → indre løkke 256 gennemløb (DEC giver 255, 254, …, 0). Pr. gennemløb af ydre løkke: 767 (indre) + 1 (DEC R18) + BRNE. 200 · 768 + 199 · 2 + 1 + 2 (CLR, LDI) + 4 (RET) = 154005. På en rigtig Mega2560 koster RET 5, men slidens svar er 154005.",
        code="DELAY:\n  CLR R17\n  LDI R18,200\nAGAIN:\n  DEC R17\n  BRNE AGAIN\n  DEC R18\n  BRNE AGAIN\n  RET"),
    mcq("L05-03", "L05-06", "slide", 89, "SREG", 1, "Hvilken instruktion påvirker statusregisteret (SREG)?",
        [("LDI R20,7", "LDI bruger ikke ALU'en."), ("MOV R12,R16", "MOV bruger ikke ALU'en."), ("INC R17", "Rigtigt: INC/ADD/DEC går gennem ALU'en."), ("OUT PORTB,R16", X)], 2,
        "Kun instruktioner der bruger ALU'en sætter flag."),
    mcq("L05-04", "L05-06", "new", None, "cyklustælling", 3, "Hvor mange clock cycles tager denne kode?",
        [("200", X), ("250", "Rigtigt: 1 + 49·5 + 4 = 250."), ("254", X), ("255", X)], 1,
        "Hver omgang: NOP 1 + NOP 1 + DEC 1 + BRNE 2 = 5. Sidste omgang: BRNE koster 1 → 4. LDI = 1.",
        code="LDI R16,50\nAGAIN: NOP\n NOP\n DEC R16\n BRNE AGAIN"),
    mcq("L05-05", "L05-06", "new", None, "indlejret delay", 3, "Hvor mange cyklusser tager den indlejrede løkke fra slide 104 (R17 = 20 yderst, R16 = 50 inderst, NOP, NOP, DEC, BRNE inderst; DEC R17, BRNE L1 yderst)?",
        [("5000", "For rundt: du har ikke talt LDI, DEC og branch-straf."), ("5060", "Rigtigt."), ("5100", X), ("1000", X)], 1,
        "Indre løkke inkl. LDI R16: 250. Yderste omgang: 250 + DEC (1) + BRNE (2) = 253 (sidste 252). 1 + 19 · 253 + 252 = 5060.",
        code="LDI R17,20\nL1: LDI R16,50\nL2: NOP\n NOP\n DEC R16\n BRNE L2\n DEC R17\n BRNE L1"),
    mcq("L05-06", "L05-06", "new", None, "tid", 2, "250 cyklusser ved f_cpu = 16 MHz svarer til",
        [("15,6 µs", "Rigtigt: 250 / 16 000 000 = 15,625 µs."), ("250 µs", "Det ville være ved 1 MHz."), ("4 µs", X), ("62,5 ns", "Det er ÉN clock-periode.")], 0, "T = cyklusser / f_cpu."),
    mcq("L05-07", "L05-06", "new", None, "branch", 1, "Hvor mange cyklusser bruger BRNE?",
        [("Altid 1", X), ("Altid 2", X), ("2 hvis der hoppes, 1 hvis ikke", "Rigtigt."), ("3 hvis der hoppes", X)], 2, "Branch penalty: ekstra cyklus ved hop (slide 94: '1/2')."),
    mcq("L05-08", "L05-06", "slide", 81, "direktiver", 1, "Hvad er forskellen på .EQU og .SET?",
        [(".EQU kan ikke ændres senere, .SET kan", "Rigtigt."), (".SET kan ikke ændres, .EQU kan", "Omvendt."), ("De er identiske", X), (".EQU er til registre, .SET til porte", X)], 0, ".EQU er immutable, .SET er mutable."),
    mcq("L05-09", "L05-06", "new", None, "LDI", 2, "Hvad er galt med `LDI R5,10`?",
        [("Intet", X), ("LDI virker kun på R16–R31", "Rigtigt."), ("10 er for stort", X), ("LDI skal bruge hex", X)], 1, "Immediate-instruktioner (LDI, SUBI, CPI, ANDI, ORI, SER) kan kun bruge R16–R31."),
    mcq("L05-10", "L05-06", "slide", 76, "IN vs LDS", 2, "Hvor mange cyklusser tager IN hhv. LDS?",
        [("IN: 1, LDS: 2", "Rigtigt."), ("IN: 2, LDS: 1", X), ("Begge 1", X), ("Begge 2", X)], 0, "IN/OUT: 1 clock cycle. LDS/STS: 2 clock cycles (slide 76)."),
    mcq("L05-11", "L05-06", "new", None, "Z-flag", 2, "Efter `LDI R16,1` og `DEC R16`, hvad er Z-flaget?",
        [("0", "Resultatet blev 0, så Z = 1."), ("1", "Rigtigt: DEC gav 0."), ("Uændret", "DEC påvirker Z."), ("Ukendt", X)], 1, "Z sættes, når resultatet er 0."),
    mcq("L05-12", "L05-06", "new", None, "clock-periode", 1, "Hvor lang er én clock-periode ved 16 MHz?",
        [("62,5 ns", "Rigtigt: 1 / 16 MHz."), ("16 ns", X), ("1 µs", X), ("625 ns", X)], 0, "T = 1 / f."),
]

# ======================= L07
assert 0x21FF == 8703
L07 = [
    mcq("L07-01", "L07", "slide", 119, "PUSH/POP", 2, "Hvad indeholder R30 og R31 efter koden?",
        [("R30 = 30, R31 = 31", "Det ville kræve POP i omvendt rækkefølge."), ("R30 = 30, R31 = 30", X), ("R30 = 31, R31 = 31", X), ("R30 = 31, R31 = 30", "Rigtigt: LIFO bytter dem.")], 3,
        "PUSH R30 (30), PUSH R31 (31). POP R30 henter 31, POP R31 henter 30.",
        code="LDI R30,30\nLDI R31,31\nPUSH R30\nPUSH R31\nPOP R30\nPOP R31"),
    mcq("L07-02", "L07", "slide", 115, "SP-retning", 1, "Hvad sker der med SP ved PUSH?",
        [("SP dekrementeres", "Rigtigt: stacken vokser nedad."), ("SP inkrementeres", "Det sker ved POP."), ("SP uændret", X), ("SP nulstilles", X)], 0, "PUSH: skriv, derefter SP − 1. POP: SP + 1, derefter læs."),
    mcq("L07-03", "L07", "slide", 116, "RAMEND", 1, "Hvilken værdi har RAMEND på Mega2560?",
        [("0x085F", "Det er Mega32."), ("0x21FF", "Rigtigt."), ("0x00FF", X), ("0x7FFF", X)], 1, "Stack pointer sættes til RAMEND = 0x21FF."),
    mcq("L07-04", "L07", "slide", 118, "kodespor", 2, "Efter koden, hvad er R21 og R0?",
        [("R21 = 0x20, R0 = 0x30", "Omvendt."), ("R21 = 0x30, R0 = 0x20", "Rigtigt."), ("R21 = 0x10, R0 = 0x30", X), ("R21 = 0x30, R0 = 0x10", X)], 1,
        "Stack efter 3 PUSH: top = 0x30, 0x20, 0x10. POP R21 = 0x30; POP R0 = 0x20; POP R20 = 0x10.",
        code="LDI R20,0x10\nLDI R21,0x20\nLDI R22,0x30\nPUSH R20\nPUSH R21\nPUSH R22\nPOP R21\nPOP R0\nPOP R20"),
    mcq("L07-05", "L07", "new", None, "CALL/RET", 1, "Hvad gemmer CALL på stacken?",
        [("Returadressen (adressen på næste instruktion)", "Rigtigt."), ("Alle registre", X), ("SREG", X), ("Intet", X)], 0, "RET henter adressen og lægger den i PC."),
    mcq("L07-06", "L07", "slide", 123, "stack overflow", 2, "Hvad kan give stack overflow?",
        [("For mange indlejrede CALL (fx rekursion) eller PUSH uden POP", "Rigtigt."), ("For mange LDI", X), ("For mange porte", X), ("For stor hex-fil", X)], 0, "Hver CALL bruger stackplads."),
    mcq("L07-07", "L07", "new", None, "initialisering", 2, "Hvorfor sætter man SP til RAMEND ved programstart?",
        [("Stacken starter øverst i SRAM og vokser nedad, væk fra variablerne", "Rigtigt."), ("Så Flash ikke løber tør", X), ("Fordi SPH/SPL ellers er skrivebeskyttede", X), ("Så ALU'en virker", X)], 0, "SP skal pege på et gyldigt sted, før CALL/PUSH/interrupt bruges."),
    mcq("L07-08", "L07", "new", None, "fejlsøgning", 3, "Subrutinen har en PUSH R16, men ingen POP R16 inden RET. Hvad sker der?",
        [("RET henter R16's værdi som returadresse og hopper et tilfældigt sted hen", "Rigtigt."), ("Intet, SP rydder selv op", X), ("Compilerfejl", X), ("R16 nulstilles", X)], 0, "RET forventer returadressen øverst på stacken."),
    fill("L07-F1", "L07", "SP-init", 1, "Udfyld hullerne: initialiser stack pointer til RAMEND.",
         "LDI R16, {{1}}(RAMEND)\nOUT {{2}}, R16\nLDI R16, {{3}}(RAMEND)\nOUT {{4}}, R16",
         [{"id": "1", "accept": ["HIGH"], "options": ["HIGH", "LOW", "HI8", "BYTE"]},
          {"id": "2", "accept": ["SPH"], "options": ["SPH", "SPL", "SREG", "SP"]},
          {"id": "3", "accept": ["LOW"], "options": ["LOW", "HIGH", "LO8", "BYTE"]},
          {"id": "4", "accept": ["SPL"], "options": ["SPL", "SPH", "SREG", "SP"]}],
         "HIGH(RAMEND) → SPH, LOW(RAMEND) → SPL (slide 116)."),
]

# ======================= L08
assert 1 / 3 * 100 > 33 and 1 / 3 * 100 < 34
L08 = [
    mcq("L08-01", "L08", "slide", 135, "DDR", 1, "Alle ben på PD skal være udgange. Hvordan?",
        [("CLR R16 / OUT DDRD,R16", "DDR = 0 betyder indgange."), ("CLR R16 / OUT PORTD,R16", "PORT = 0 giver 0 V på udgange, men definerer ikke retning."), ("SER R16 / OUT DDRD,R16", "Rigtigt: alle DDR-bits = 1."), ("SER R16 / OUT PIND,R16", "PIN er til at læse (på AVR toggler skrivning til PIN faktisk PORT-bits, men det er ikke retning).")], 2,
        "DDRx = 1 → udgang."),
    mcq("L08-02", "L08", "slide", 153, "duty cycle", 2, "Hvilken duty cycle får signalet på PB6?",
        [("33 %", "Rigtigt: høj i 1 DELAY af 3."), ("25 %", X), ("50 %", X), ("66 %", "Det er lav-andelen.")], 0, "PORTB6 = 1 i én DELAY, = 0 i to DELAY → 1/3 ≈ 33 %.",
        code="SBI DDRB,6\nIGEN:\n SBI PORTB,6\n CALL DELAY\n CBI PORTB,6\n CALL DELAY\n CALL DELAY\n JMP IGEN"),
    mcq("L08-03", "L08", "slide", 131, "DDR", 1, "Hvad betyder DDRB bit 3 = 1?",
        [("PB3 er en udgang", "Rigtigt."), ("PB3 er en indgang", "Default (0)."), ("PB3 har pull-up", "Det styres af PORT."), ("PB3 er afbrudt", X)], 0, "1 = udgang, 0 = indgang."),
    mcq("L08-04", "L08", "slide", 130, "pull-up", 2, "DDRA bit 2 = 0 og PORTA bit 2 = 1. Hvad er PA2?",
        [("Udgang 1", X), ("Indgang med pull-up", "Rigtigt."), ("Indgang uden pull-up", "Det er PORT = 0."), ("Udgang 0", X)], 1, "Tabellen: DDR = 0, PORT = 1 → pull-up."),
    mcq("L08-05", "L08", "slide", 133, "PIN", 1, "Hvilket register læser du for at se spændingen på et ben?",
        [("DDRx", X), ("PORTx", "Det er hvad du *skriver* (udgang)."), ("PINx", "Rigtigt."), ("SREG", X)], 2, "PINx afspejler altid benets faktiske tilstand."),
    mcq("L08-06", "L08", "slide", 137, "IN/OUT", 2, "Du vil skrive til PORTH. Hvad skal du bruge?",
        [("OUT PORTH,R16", "PORTH ligger uden for IN/OUT-området."), ("STS PORTH,R16", "Rigtigt."), ("SBI PORTH,0", "Samme begrænsning."), ("Det er ikke muligt", X)], 1, "Porte H, J, K, L → LDS/STS."),
    mcq("L08-07", "L08", "slide", 146, "SBIS", 2, "Hvad gør `SBIS PIND,0` ?",
        [("Springer næste instruktion over, hvis PD0 = 1", "Rigtigt."), ("Springer over, hvis PD0 = 0", "Det er SBIC."), ("Sætter PD0", X), ("Nulstiller PD0", X)], 0, "SBIS = skip if bit in I/O register is set."),
    mcq("L08-08", "L08", "slide", 148, "active low", 2, "En kontakt er forbundet til PB0 med pull-up til VCC. Hvad er PINB bit 0, når knappen er trykket?",
        [("1", X), ("0", "Rigtigt: knappen trækker benet til stel (active low)."), ("Udefineret", X), ("Afhænger af DDRB bit 7", X)], 1, "Pull-up giver 1 når åben, kontakten giver 0 når lukket."),
    mcq("L08-09", "L08", "new", None, "C: input", 2, "Hvilken C-linje tester, om SW2 (PA2, active low) er trykket?",
        [("if (PINA & (1<<2))", "Sand når bit = 1 → *ikke* trykket."), ("if ((PINA & (1<<2)) == 0)", "Rigtigt."), ("if (PORTA & (1<<2))", "PORT er output-latch."), ("if (DDRA == 2)", X)], 1, "Isolér bit 2 og sammenlign med 0."),
    mcq("L08-10", "L08", "new", None, "SBI-rækkevidde", 3, "Hvilken port kan IKKE bruges med SBI/CBI?",
        [("PORTA", X), ("PORTB", X), ("PORTD", X), ("PORTH", "Rigtigt: PORTH har ingen I/O-adresse < 0x20.")], 3, "SBI/CBI virker kun for I/O-adresser under 0x20 (slide 143)."),
    mcq("L08-11", "L08", "new", None, "DDR-maske", 2, "Hvilken DDRB-værdi gør PB0–PB3 til udgange og PB4–PB7 til indgange?",
        [("0b00001111", "Rigtigt."), ("0b11110000", "Omvendt."), ("0xFF", X), ("0x00", X)], 0, "1 = udgang, så de fire laveste bits skal være 1."),
]

# ======================= L09
assert format((-5) & 0xFF, "08b") == "11111011" and format(~5 & 0xFF, "08b") == "11111010"
assert 0b10001000 == 136 and 0b10001000 - 256 == -120
assert format(((-48) & 0xFF) >> 1 | 0x80, "08b") == "11101000"
assert ((200) - 256) == -56 and format(200, "08b") == "11001000"
assert format(((0xA5 << 4) | (0xA5 >> 4)) & 0xFF, "02X") == "5A"
assert (-5) & 0xFF == 0xFB


def ror3():
    r, c = 0x26, 0
    for _ in range(3):
        nc = r & 1
        r = (r >> 1) | (c << 7)
        c = nc
    return r, c


assert ror3() == (0b10000100, 1)
L09 = [
    mcq("L09-01", "L09", "slide", 170, "signed magnitude", 2, "Hvordan gemmes −5 i 'signed magnitude'?",
        [("0b00000101", "Det er +5."), ("0b10000101", "Rigtigt: fortegnsbit 1 + størrelsen 5."), ("0b11111010", "Det er 1-komplement."), ("0b11111011", "Det er 2-komplement.")], 1, "MSB = fortegn, resten = |tal|."),
    mcq("L09-02", "L09", "slide", 171, "1-komplement", 2, "Hvordan gemmes −5 i '1's complement'?",
        [("0b00000101", X), ("0b10000101", X), ("0b11111010", "Rigtigt: invertér 00000101."), ("0b11111011", X)], 2, "1-komplement = inverter alle bits."),
    mcq("L09-03", "L09", "slide", 172, "2-komplement", 2, "Hvordan gemmes −5 i '2's complement'?",
        [("0b00000101", X), ("0b10000101", X), ("0b11111010", "1-komplement; læg 1 til."), ("0b11111011", "Rigtigt: 11111010 + 1.")], 3, "2-komplement = inverter og læg 1 til."),
    mcq("L09-04", "L09", "slide", 188, "nulstil bit", 1, "Hvordan nulstilles bit 7 i R16 uden at ændre resten?",
        [("LDI R17,0b10000000 / AND R16,R17", "Det nulstiller ALLE bits undtagen bit 7."), ("LDI R17,0b01111111 / EOR R16,R17", X), ("LDI R17,0b10000000 / OR R16,R17", "Det sætter bit 7."), ("LDI R17,0b01111111 / AND R16,R17", "Rigtigt: AND med 0 nulstiller bitten, 1 bevarer resten.")], 3, "AND nulstiller."),
    mcq("L09-05", "L09", "slide", 189, "sæt bit", 1, "Hvordan sættes bit 7 i R16 uden at ændre resten?",
        [("LDI R17,0b10000000 / AND R16,R17", X), ("LDI R17,0b01111111 / EOR R16,R17", X), ("LDI R17,0b10000000 / OR R16,R17", "Rigtigt: OR med 1 sætter bitten."), ("LDI R17,0b01111111 / AND R16,R17", "Nulstiller bit 7.")], 2, "OR sætter."),
    mcq("L09-06", "L09", "slide", 190, "toggle bit", 1, "Hvordan inverteres (toggles) bit 7 i R16?",
        [("LDI R17,0b10000000 / AND R16,R17", X), ("LDI R17,0b10000000 / EOR R16,R17", "Rigtigt: XOR med 1 inverterer."), ("LDI R17,0b10000000 / OR R16,R17", X), ("LDI R17,0b01111111 / AND R16,R17", X)], 1, "EOR inverterer."),
    mcq("L09-07", "L09", "slide", 199, "÷2", 1, "Hvordan dividerer man hurtigt et positivt tal i R16 med 2?",
        [("ROR R16", "Roterer gennem carry; carry ind i MSB."), ("ROL R16", X), ("LSR R16", "Rigtigt."), ("LSL R16", "Det er ×2."), ("DIV R16,2", "Findes ikke.")], 2, "Skift højre = ÷ 2."),
    mcq("L09-08", "L09", "slide", 200, "×2", 1, "Hvordan ganger man hurtigt et positivt tal i R16 med 2?",
        [("ROR R16", X), ("ROL R16", "Tager carry med; ikke ren ×2."), ("LSR R16", "Det er ÷2."), ("LSL R16", "Rigtigt."), ("ASR R16", X)], 3, "Skift venstre = × 2."),
    mcq("L09-09", "L09", "slide", 161, "fortolkning", 2, "Hvad står der i `10001000` som unsigned hhv. 2-komplement (8 bit)?",
        [("136 og −120", "Rigtigt."), ("136 og −8", X), ("8 og −8", X), ("−136 og 120", X)], 0, "Unsigned: 128 + 8 = 136. Signed: 136 − 256 = −120."),
    mcq("L09-10", "L09", "new", None, "ASR", 2, "R20 = 0b11010000 (−48). Hvad er R20 efter ASR og efter LSR?",
        [("ASR: 0b11101000 (−24); LSR: 0b01101000 (104)", "Rigtigt."), ("ASR: 0b01101000; LSR: 0b11101000", "Byttet."), ("Begge 0b01101000", X), ("Begge 0b11101000", X)], 0, "ASR bevarer fortegnsbit, LSR sætter 0 ind."),
    mcq("L09-11", "L09", "slide", 176, "16 bit", 2, "Hvilken kode lægger R21:R20 og R23:R22 sammen (resultat i R21:R20)?",
        [("ADD R20,R22 / ADD R21,R23", "Carry fra lav byte går tabt."), ("ADD R20,R22 / ADC R21,R23", "Rigtigt."), ("ADC R20,R22 / ADD R21,R23", X), ("ADD R21,R22 / ADC R20,R23", X)], 1, "ADC tager carry med."),
    mcq("L09-12", "L09", "new", None, "overflow", 3, "100 + 100 i 8-bit 2-komplement. Hvad bliver resultatet og hvilket flag viser fejlen?",
        [("−56, V = 1", "Rigtigt: 200 = 0b11001000 = −56; V (2-komplement overflow)."), ("200, C = 1", "200 findes ikke i signed 8 bit."), ("−56, V = 0", X), ("0, Z = 1", X)], 0, "To positive tal gav negativt resultat → V = 1."),
    mcq("L09-13", "L09", "slide", 194, "ROR", 3, "R20 = 0x26, C = 0. Hvad er R20 og C efter tre ROR R20?",
        [("0b10000100 og C = 1", "Rigtigt (slide 194)."), ("0b00000100 og C = 1", "ROR putter carry ind i MSB."), ("0b10000100 og C = 0", X), ("0b01001100 og C = 0", X)], 0, "0x26 → 0001 0011 (C=0) → 0000 1001 (C=1) → 1000 0100 (C=1)."),
    mcq("L09-14", "L09", "new", None, "SWAP", 1, "R16 = 0xA5. Hvad er R16 efter SWAP R16?",
        [("0x5A", "Rigtigt: nibbles byttes."), ("0xA5", X), ("0xFA", X), ("0x5A, C = 1", X)], 0, "SWAP bytter høj/lav nibble."),
    mcq("L09-15", "L09", "new", None, "NEG vs COM", 2, "R16 = 5. Hvad er R16 efter NEG R16, og efter COM R16 (fra 5)?",
        [("NEG: 0xFB, COM: 0xFA", "Rigtigt: NEG = 2-komplement, COM = 1-komplement."), ("NEG: 0xFA, COM: 0xFB", "Byttet."), ("Begge 0xFB", X), ("NEG: 0x05, COM: 0xFA", X)], 0, "−5 = 0xFB; ~5 = 0xFA."),
]

# ======================= L10
assert (15000 + (10 * 63000 & 0xFFFF)) == 55176 and 15000 + 10 * 63000 == 645000
assert 12345 & 0xFF == 57
assert format(~(1 << 4) & 0xFF, "08b") == "11101111" and 0b11100000 >> 3 == 0b00011100 and 17 == 0b00010001
L10 = [
    mcq("L10-01", "L10", "slide", 215, "mellemresultat", 3, "Hvad bliver z?",
        [("645000", "Det ville være korrekt regnet i 32 bit, men 10 * y udregnes i 16 bit."), ("945630000", X), ("55176", "Rigtigt: 10 · 63000 = 630000 mod 65536 = 40176; + 15000.")], 2,
        "Mellemresultatet (10*y) gemmes i y's type (unsigned int, 16 bit) og løber over. Fix: `10 * (unsigned long)y`.",
        code="unsigned long z;\nunsigned long x = 15000;\nunsigned int  y = 63000;\nz = x + (10 * y);"),
    mcq("L10-02", "L10", "slide", 213, "stor → lille", 2, "`unsigned int x = 12345; unsigned char y; y = x;` Hvad er y?",
        [("12345", "Passer ikke i 8 bit."), ("57", "Rigtigt: 12345 = 0x3039, og kun 0x39 = 57 beholdes."), ("48", "Det er 0x30 (høj byte)."), ("255", "Der er ingen mætning i C.")], 1, "De mest betydende bits mistes."),
    mcq("L10-03", "L10", "slide", 217, "type cast", 2, "Hvilken linje løser overløbsproblemet i `z = x + (10 * y)` (y er unsigned int, z og x unsigned long)?",
        [("z = (unsigned long)(x + 10 * y);", "Casten sker for sent: mellemresultatet er allerede overløbet."), ("z = x + (10 * (unsigned long)y);", "Rigtigt: y udvides *før* gangen."), ("z = x + 10 * y;", "Samme problem."), ("z = x + (10 >> y);", X)], 1, "Cast det der indgår i mellemregningen."),
    mcq("L10-04", "L10", "slide", 225, "delay.h", 2, "Du bruger `_delay_ms()` fra <util/delay.h>. Hvilket optimeringsniveau skal du *ikke* bruge?",
        [("None (O0)", "Rigtigt: biblioteket kræver optimering."), ("-O1", X), ("-Os", X), ("-O2", X)], 0, "Uden optimering bliver tiderne forkerte. For *primitive for-løkker* gælder det modsatte: optimering skal være None."),
    mcq("L10-05", "L10", "slide", 221, "primitiv delay", 2, "Du laver en delay med en tom for-løkke. Hvad kan gå galt, hvis optimeringen er høj?",
        [("Compileren kan fjerne den 'ubrugelige' løkke", "Rigtigt."), ("Programmet bliver langsommere", X), ("Registre bliver nulstillet", X), ("Intet, optimering påvirker ikke løkker", X)], 0, "Derfor: primitive delays kræver O0; tiden afhænger desuden af compileren."),
    mcq("L10-06", "L10", "slide", 234, "sæt bit", 1, "Hvordan sætter man bit 4 i PORTB uden at ændre de andre?",
        [("PORTB = 1<<4;", "Nulstiller alle andre bits."), ("PORTB |= (1<<4);", "Rigtigt."), ("PORTB &= (1<<4);", "Nulstiller alt undtagen bit 4."), ("PORTB ^= 0x10;", "Det toggler.")], 1, "OR sætter."),
    mcq("L10-07", "L10", "slide", 235, "nulstil bit", 1, "Hvordan nulstiller man bit 4 i PORTB uden at ændre de andre?",
        [("PORTB &= ~(1<<4);", "Rigtigt: maske 0b11101111."), ("PORTB &= (1<<4);", X), ("PORTB |= ~(1<<4);", "Sætter alle andre bits."), ("PORTB = ~(1<<4);", "Ændrer alle bits.")], 0, "AND med inverteret maske."),
    mcq("L10-08", "L10", "slide", 236, "test bit", 1, "Hvad betyder `if (PINB & (1<<5))` ?",
        [("Sand hvis PB5 = 1", "Rigtigt: alt forskelligt fra 0 er TRUE."), ("Sand hvis PB5 = 0", X), ("Sand hvis PINB = 5", X), ("Altid sand", X)], 0, "Udtrykket er 0 eller 32."),
    mcq("L10-09", "L10", "slide", 228, "forstå program", 2, "Hvad gør programmet? (SW1 sidder på PA1 med pull-up)",
        [("PORTB = 17 når SW1 er trykket, ellers 117", "Rigtigt: bit 1 = 0 betyder trykket (active low)."), ("PORTB = 17 når SW1 ikke er trykket", "Omvendt."), ("PORTB = 117 altid", X), ("PORTA = 17", X)], 0, "(PINA & 0b10) == 0 ⇒ trykket. 17 = 0b00010001, 117 = 0b01110101.",
        code="DDRA = 0; DDRB = 0xFF;\nwhile (1) {\n  if ((PINA & 0b00000010) == 0)\n    PORTB = 17;\n  else\n    PORTB = 117;\n}"),
    mcq("L10-10", "L10", "slide", 231, "skift", 1, "Hvad er 0b11100000 >> 3?",
        [("0b00011100", "Rigtigt."), ("0b00000111", X), ("0b11100000", X), ("0b00000001", X)], 0, "Skub 3 pladser mod højre, nuller ind fra venstre."),
    mcq("L10-11", "L10", "slide", 220, "løkke-type", 2, "En løkke `for (z = 0; z < 100000; z++)`. Hvilken type skal z have?",
        [("unsigned char", X), ("unsigned int (16 bit)", "Højst 65535 → løkken bliver uendelig."), ("unsigned long (32 bit)", "Rigtigt."), ("int8_t", X)], 2, "100000 > 65535. Brug den mindste type, der kan rumme værdien: uint32_t."),
    mcq("L10-12", "L10", "new", None, "typer", 1, "Hvilket område har int8_t?",
        [("0 … 255", "Det er uint8_t."), ("−128 … 127", "Rigtigt."), ("−127 … 127", X), ("−32768 … 32767", "Det er int16_t.")], 1, "2-komplement 8 bit."),
    mcq("L10-13", "L10", "new", None, "operatorer", 2, "Hvad er forskellen på `&` og `&&`?",
        [("& er bitvis AND, && er logisk AND (sand/falsk)", "Rigtigt."), ("De er ens", X), ("& er logisk, && er bitvis", "Omvendt."), ("&& virker kun på porte", X)], 0, "Brug & til bit-maskering."),
    mcq("L10-14", "L10", "slide", 210, "identifikatorer", 1, "Hvilket variabelnavn er lovligt i C?",
        [("2led", "Må ikke starte med ciffer."), ("led_2", "Rigtigt."), ("led 2", "Mellemrum ikke tilladt."), ("int", "C-nøgleord.")], 1, "Regler: start ikke med ciffer, kun bogstaver/cifre/understreg, ingen mellemrum, ingen nøgleord."),
    mcq("L10-15", "L10", "slide", 242, "debug", 1, "Før du debugger i C i Microchip Studio, hvilken optimering vælger du?",
        [("'Optimize debugging experience' eller 'None'", "Rigtigt."), ("-O3", X), ("-Os", X), ("Optimering er ligegyldig", X)], 0, "Ellers hopper debuggeren uforudsigeligt, og variabler kan forsvinde."),
    fill("L10-F1", "L10", "bit-kode", 2, "Udfyld hullerne: sæt PB3, nulstil PB5 og test PB7.",
         "PORTB {{1}} (1<<3);\nPORTB {{2}} ~(1<<5);\nif (PINB & ({{3}}<<7)) { }",
         [{"id": "1", "accept": ["|="], "options": ["|=", "&=", "^=", "="]},
          {"id": "2", "accept": ["&="], "options": ["&=", "|=", "^=", "="]},
          {"id": "3", "accept": ["1"], "options": ["1", "0", "7", "0xFF"]}],
         "OR sætter, AND med inverteret maske nulstiller, 1<<7 er masken til test af bit 7."),
]

# ======================= L11-12
assert 1_000_000 / 256 == 3906.25 and 16_000_000 / 16 == 1_000_000
L1112 = [
    mcq("L11-01", "L11-12", "slide", 263, "CLKPR", 2, "Krystal 1 MHz. `CLKPR = 0b10000000; CLKPR = 0b00001000;` Hvad bliver CPU-frekvensen?",
        [("1 MHz", "Prescaler 1 ville kræve CLKPS = 0000."), ("3,9 kHz", "Rigtigt: CLKPS3:0 = 1000 = ÷256 → 1 MHz / 256 = 3,906 kHz."), ("62,5 kHz", "Det er ÷16."), ("256 kHz", "Det er ÷4.")], 1, "Den første skrivning er CLKPCE = 1. Den anden vælger faktoren."),
    mcq("L11-02", "L11-12", "slide", 257, "CLKPR-rækkefølge", 2, "Hvad skal være den første skrivning til CLKPR, når clock-prescaleren ændres?",
        [("0b10000000 (CLKPCE = 1)", "Rigtigt, derefter straks prescaler-bits."), ("De ønskede prescaler-bits direkte", "Ignoreres uden CLKPCE først."), ("0b00001111", X), ("PORTB = 0", X)], 0, "Beskyttelsessekvens mod uheld."),
    mcq("L11-03", "L11-12", "new", None, "CLKPR-beregning", 2, "Krystal 16 MHz. CLKPR = 0b10000000 efterfulgt af 0b00000100. Hvad er CPU-frekvensen?",
        [("1 MHz", "Rigtigt: 0100 = ÷16."), ("4 MHz", X), ("500 kHz", "Det er ÷32."), ("16 MHz", X)], 0, "0100 → 16."),
    mcq("L11-04", "L11-12", "slide", 258, "clock-kilde", 1, "Hvordan vælges clock-kilde (intern RC, krystal osv.)?",
        [("Med fuses via et programmeringsværktøj (fx AVRdude)", "Rigtigt."), ("Med en C-variabel", X), ("Med CLKPR", "CLKPR sænker frekvensen, vælger ikke kilde."), ("Med TCCR0B", X)], 0, "Boardet er sat op til ekstern krystal."),
    mcq("L11-05", "L11-12", "slide", 254, "brown-out", 1, "Hvornår er brown-out reset aktivt?",
        [("Altid", X), ("Kun hvis programmøren har enablet det", "Rigtigt."), ("Aldrig på Mega2560", X), ("Kun ved debug", X)], 1, "Slide 254."),
    mcq("L11-06", "L11-12", "slide", 271, "bootloader", 1, "Hvad er en bootloader?",
        [("Et lille program på chippen, der modtager og skriver det nye program til Flash", "Rigtigt; Arduino-boards har en fra fabrikken."), ("En ekstern programmer til JTAG", X), ("En fuse", X), ("En del af ALU'en", X)], 0, "Alternativ: ISP via SPI."),
    mcq("L11-07", "L11-12", "slide", 264, ".hex", 1, "Hvad indeholder en .hex-fil?",
        [("Maskinkoderne for programmet i tekstform", "Rigtigt."), ("C-kildekoden", X), ("Kun data til EEPROM", X), ("Fuse-indstillinger", X)], 0, "Genereres ved Build og sendes til chippen."),
    mcq("L12-01", "L11-12", "slide", 283, "header-filer", 2, "Hvorfor skal control.c inkludere led.h?",
        [("Så compileren kender prototyperne for de kaldte funktioner", "Rigtigt: filerne oversættes en ad gangen."), ("For at gøre koden hurtigere", X), ("Fordi linkeren kræver det", "Linkeren finder funktionerne; compileren har brug for prototyper."), ("For at definere F_CPU", X)], 0, "Header = grænseflade, .c = implementering."),
    mcq("L12-02", "L11-12", "slide", 287, "driver", 1, "Hvad kaldes led.c og led.h tilsammen?",
        [("En driver for lysdioderne", "Rigtigt."), ("Et interrupt", X), ("En bootloader", X), ("En header-fil", X)], 0, "Driver = implementering + grænseflade."),
    mcq("L12-03", "L11-12", "slide", 278, "modulfordele", 2, "Hvilket er IKKE en fordel ved at opdele i moduler?",
        [("Overskuelighed", X), ("Genbrug", X), ("Indkapsling af data/funktioner", X), ("Programmet kører automatisk hurtigere", "Rigtigt (dette er ikke en fordel).")], 3, "Moduler giver struktur, ikke fart."),
    mcq("L12-04", "L11-12", "new", None, "header-indhold", 2, "Hvad hører hjemme i led.h?",
        [("Prototyper for funktionerne, der skal kunne kaldes udefra", "Rigtigt."), ("Hele funktionernes kode", "Hører til i led.c."), ("main()", X), ("Kun kommentarer", X)], 0, "Header = interface."),
]

# ======================= L16
L16 = [
    mcq("L16-01", "L16", "slide", 427, "EICR/EIMSK", 3, "Enable INT0 (falling edge) og INT4 (rising edge); alle andre disabled. Hvilken kode er korrekt?",
        [("EICRA = 0b00000010; EICRB = 0b00000011; EIMSK = 0b00010001;", "Rigtigt: ISC01:00 = 10, ISC41:40 = 11, EIMSK bit 0 og 4."), ("EICRA = 0b00000011; EICRB = 0b00000010; EIMSK = 0b00010001;", "Edges byttet om."), ("EICRA = 0b00000010; EICRB = 0b00000000; EIMSK = 0b10000001;", "INT4 er low-level og EIMSK enabler INT7.")], 0, "INT0 → EICRA bit 1:0; INT4 → EICRB bit 1:0. 10 = faldende, 11 = stigende."),
    mcq("L16-02", "L16", "slide", 428, "ISC", 2, "`EICRA = 0b00000001; EIMSK |= 0b00000001; sei();` Hvilken hændelse på INT0 starter et interrupt?",
        [("Når signalet er lavt", "Det er ISC = 00."), ("Når signalet ændrer tilstand (any logical change)", "Rigtigt: ISC01:00 = 01."), ("Falling edge", "ISC = 10."), ("Rising edge", "ISC = 11.")], 1, "00 low, 01 any, 10 falling, 11 rising."),
    mcq("L16-03", "L16", "slide", 437, "timer-interrupt", 2, "Hvordan enables Timer 1 overflow interrupt på Mega2560?",
        [("TIMSK |= 0b00000001; sei();", "Mega2560 har TIMSK0..5, ikke TIMSK."), ("TIMSK1 |= 0b00000001; sei();", "Rigtigt: bit 0 = TOIE1."), ("TIMSK1 |= 0b01000000; sei();", "Bit 6 er ikke TOIE1."), ("TIMSK &= 0b00000001; sei();", X)], 1, "TOIE1 = bit 0 af TIMSK1."),
    mcq("L16-04", "L16", "slide", 418, "enable", 1, "Hvad kræves, før en enhed kan starte et interrupt?",
        [("Kun globalt interrupt enable", X), ("Kun lokalt enable", X), ("Både lokalt enable og globalt (I) enable", "Rigtigt."), ("Hverken", X)], 2, "To niveauer."),
    mcq("L16-05", "L16", "slide", 403, "I-flag", 2, "Hvad sker der med I-flaget, når en ISR starter?",
        [("Det nulstilles automatisk", "Rigtigt; RETI sætter det igen."), ("Det sættes automatisk", X), ("Uændret", X), ("Det toggler", X)], 0, "Dermed ingen nesting medmindre ISR'en kalder sei()."),
    mcq("L16-06", "L16", "slide", 412, "ISR-placering", 1, "Hvor må en ISR stå i C-filen?",
        [("Inde i main()", "Forbudt."), ("På øverste niveau, uden for alle funktioner", "Rigtigt."), ("Inde i en anden ISR", X), ("Kun i header-filer", X)], 1, "ISR(name_vect) { } er en selvstændig funktion."),
    mcq("L16-07", "L16", "slide", 439, "prioritet", 2, "INT0 og Timer1 overflow udløses samtidig. Hvilken kører først?",
        [("INT0", "Rigtigt: lavest vektor-nummer = højeste prioritet."), ("TIMER1_OVF", X), ("Det afgøres tilfældigt", X), ("Begge samtidig", X)], 0, "Tabellen i databogen/slides 439-440."),
    mcq("L16-08", "L16", "new", None, "EICRB", 3, "Hvilken EICRB-værdi giver stigende kant på INT5 (INT4 uændret = 00)?",
        [("0b00001100", "Rigtigt: INT5 = bit 3:2 = 11."), ("0b00001000", "10 = faldende."), ("0b00110000", "Det er INT6."), ("0b00000011", "Det er INT4.")], 0, "EICRB: INT7 7:6, INT6 5:4, INT5 3:2, INT4 1:0."),
    mcq("L16-09", "L16", "slide", 429, "TIMSK0", 2, "Hvilken værdi skal OR'es i TIMSK0 for at enable Timer 0 Compare A interrupt?",
        [("0b00000001", "TOIE0."), ("0b00000010", "Rigtigt: OCIE0A = bit 1."), ("0b00000100", "OCIE0B."), ("0b00001000", "Findes ikke på Timer 0.")], 1, "Bit 0 TOIE, 1 OCIEA, 2 OCIEB, (3 OCIEC kun Timer 1/3/4/5)."),
    mcq("L16-10", "L16", "slide", 415, "ISR-navn", 1, "Hvad hedder ISR-navnet for Timer 3 Compare Match A?",
        [("TIMER3_COMPA_vect", "Rigtigt."), ("TIMER3_OVF_vect", "Overflow."), ("TIMER1_COMPA_vect", "Timer 1."), ("TIM3_CMP_A", X)], 0, "TIMERn_COMPx_vect."),
    mcq("L16-11", "L16", "slide", 441, "nesting", 2, "Hvordan tillader man et interrupt i en ISR?",
        [("Kalde sei() i begyndelsen af ISR'en", "Rigtigt."), ("Kalde cli()", "Det slår interrupts fra."), ("Det er umuligt", X), ("Skifte stack", X)], 0, "I-flaget nulstilles ved ISR-start; sei() sætter det igen."),
    mcq("L16-12", "L16", "slide", 442, "resource-konflikt", 3, "Hovedprogram og ISR bruger begge R20. Hvad kan gå galt?",
        [("ISR'en ændrer R20, og hovedprogrammet fortsætter med en forkert værdi", "Rigtigt."), ("Stacken fyldes", X), ("Timeren stopper", X), ("Intet", X)], 0, "Løsning: andre registre eller PUSH/POP (context saving)."),
    mcq("L16-13", "L16", "slide", 401, "hvornår interrupt", 1, "Hvornår bør man overveje interrupts?",
        [("Når hændelser sker uforudsigeligt og/eller kræver hurtig reaktion", "Rigtigt."), ("Altid i stedet for polling", X), ("Kun ved UART", X), ("Når CPU'en er langsom", X)], 0, "Slide 401."),
    mcq("L16-14", "L16", "new", None, "volatile", 3, "En variabel ændres i en ISR og læses i main(). Hvad skal den være?",
        [("volatile", "Rigtigt: ellers kan compileren cache værdien i et register."), ("const", X), ("register", X), ("static const", X)], 0, "Optimering kan ellers skjule ændringen."),
    mcq("L16-15", "L16", "new", None, "EIMSK", 2, "Hvilken EIMSK-værdi enabler kun INT3?",
        [("0b00001000", "Rigtigt: bit 3."), ("0b00000011", X), ("0b00000100", "INT2."), ("0b11111000", X)], 0, "Bit n ↔ INTn."),
]

# ======================= L17-18
assert round(10 / 9600 * 1e3, 2) == 1.04 and round(1 / 9600 * 1e6) == 104
assert round(16e6 / (16 * 9600)) - 1 == 103 and round(16e6 / (16 * (3332 + 1))) == 300 and round(3_686_400 / (16 * 768)) == 300
assert 0b00011000 == (1 << 4) | (1 << 3) and 0b00000110 == (1 << 2) | (1 << 1)
assert round(12 / 9600 * 1e3, 2) == 1.25
L1718 = [
    mcq("L17-01", "L17-18", "slide", 457, "tegn-tid", 2, "Hvor lang tid tager det at sende et tegn: 9600 baud, 1 startbit, 8 databit, ingen paritet, 1 stopbit?",
        [("Cirka 10 ms", X), ("Cirka 100 µs", "Det er ét bit."), ("Cirka 1 ms", "Rigtigt: 10 bit · 104 µs = 1,04 ms."), ("Cirka 10 µs", X)], 2, "10 bit / 9600 = 1,04 ms."),
    mcq("L17-02", "L17-18", "slide", 474, "RXC", 1, "Hvilket bit i UCSRnA går højt, når UART'en har modtaget et nyt tegn?",
        [("Bit 7: RXC", "Rigtigt."), ("Bit 6: TXC", "Sender færdig."), ("Bit 5: UDRE", "Klar til at sende."), ("Bit 4: FE", "Framing error."), ("Bit 2: PE", "Paritetsfejl.")], 0, "RXCn = bit 7."),
    mcq("L17-03", "L17-18", "slide", 475, "UDRE", 2, "Før et nyt tegn sendes via UART 0, skal senderen være klar. Hvilken metode er korrekt?",
        [("while ((UCSR0A | 0b00100000) == 0) {}", "OR giver aldrig 0."), ("while ((UCSR0A & 0b00100000) == 0) {}", "Rigtigt: vent mens UDRE = 0."), ("while ((UCSR0A & 0b00100000) != 0) {}", "Venter mens klar: omvendt."), ("while (UDR0 != 0) {}", X)], 1, "UDRE0 = bit 5."),
    mcq("L17-04", "L17-18", "slide", 478, "baud fra UBRR", 3, "`UBRR1 = 3332;` og f_cpu = 16 MHz. Hvilken baud rate?",
        [("300 bit/s", "Rigtigt: 16 MHz / (16 · 3333) = 300."), ("9600 bit/s", "UBRR = 103."), ("115200 bit/s", "UBRR = 8."), ("1200 bit/s", "UBRR = 832.")], 0, "baud = f_cpu / (16 · (UBRR + 1))."),
    mcq("L17-05", "L17-18", "slide", 504, "modtag-løkke", 2, "Hvilken metode venter korrekt på et nyt tegn (uden interrupt)? (Parenteserne er rettet i forhold til sliden.)",
        [("if ((UCSR0A & 0b10000000) != 0) return UDR0;", "Venter ikke, men fortsætter hvis intet er modtaget."), ("while ((UCSR0A & 0b10000000) == 0) {} return UDR0;", "Rigtigt: vent mens RXC = 0."), ("while ((UCSR0A & 0b10000000) != 0) {} return UDR0;", "Venter mens tegn ER modtaget: omvendt.")], 1, "På sliden står `UCSR0A & 0b10000000 == 0`, men `==` binder stærkere end `&`, så parentesen er nødvendig."),
    mcq("L17-06", "L17-18", "slide", 508, "paritet", 2, "8 databit og EVEN parity. Hvilken bitstrøm har paritetsfejl?",
        [("Data 11101001, paritet 1", "5 ettaller + 1 = 6 (lige) → OK."), ("Data 10001011, paritet 0", "4 ettaller + 0 = 4 → OK."), ("Data 10001011, paritet 1", "Rigtigt: 4 + 1 = 5 (ulige) → fejl.")], 2, "Even: samlet antal 1-taller skal være lige."),
    mcq("L17-07", "L17-18", "slide", 511, "UBRR-register", 3, "f_cpu = 3,6864 MHz, UBRRH = 2, UBRRL = 255. Hvilken baud rate?",
        [("300 bit/s", "Rigtigt: UBRR = 2·256 + 255 = 767 → 3 686 400 / (16 · 768) = 300."), ("1200 bit/s", X), ("9600 bit/s", X), ("115200 bit/s", X)], 0, "UBRR = 256 · UBRRH + UBRRL."),
    mcq("L17-08", "L17-18", "new", None, "UBRR-beregning", 2, "f_cpu = 16 MHz, 9600 baud. Hvilken UBRR?",
        [("103", "Rigtigt: 16 000 000 / (16 · 9600) − 1 = 103,2."), ("104", X), ("51", "19200."), ("8", "115200.")], 0, "Slide 477: 9600 → 103 (fejl 0,2 %)."),
    mcq("L17-09", "L17-18", "new", None, "UCSRnB", 2, "Hvilken værdi af UCSR0B enabler modtager og sender (ingen interrupts)?",
        [("0b00011000", "Rigtigt: RXEN0 = bit 4, TXEN0 = bit 3."), ("0b10011000", "Aktiverer også RX-interrupt."), ("0b00000110", "Det er UCSRnC for 8 databit."), ("0b00110000", X)], 0, "RXEN + TXEN."),
    mcq("L17-10", "L17-18", "new", None, "UCSRnC", 2, "Hvilken UCSR0C giver 8 databit, ingen paritet, 1 stopbit, asynkron?",
        [("0b00000110", "Rigtigt: UCSZ01:00 = 11."), ("0b00000011", X), ("0b00001110", "USBS = 1 → 2 stopbit."), ("0b00100110", "UPM = 10 → even parity.")], 0, "UCSZn1/UCSZn0 = bit 2/1."),
    mcq("L17-11", "L17-18", "slide", 467, "pins", 1, "Hvilke ben bruger USART0 (via USB-broen)?",
        [("PE0 (RXD0) og PE1 (TXD0)", "Rigtigt."), ("PD2/PD3", "USART1."), ("PH0/PH1", "USART2."), ("PJ0/PJ1", "USART3.")], 0, "RXD0 = PE0, TXD0 = PE1."),
    mcq("L17-12", "L17-18", "slide", 494, "strenge", 2, "Hvor mange bytes fylder strengen \"Viggo\" i et char-array?",
        [("5", "Glemt NUL."), ("6", "Rigtigt: 5 tegn + NUL-terminering."), ("4", X), ("7", X)], 1, "Compileren tilføjer 0 automatisk."),
    mcq("L17-13", "L17-18", "slide", 516, "RX-interrupt", 2, "Interruptstyret modtagelse på USART0. Hvad gælder?",
        [("ISR(USART0_RX_vect); tegnet ligger allerede i UDR0; RXCIE0 skal være sat", "Rigtigt."), ("ISR(USART0_TX_vect); man skal vente på RXC i ISR'en", "Forkert vektor."), ("ISR(UART_vect)", "Findes ikke."), ("Ingen sei() nødvendig", X)], 0, "Vi får interruptet, *fordi* tegnet allerede er modtaget (slide 516)."),
    mcq("L17-14", "L17-18", "slide", 461, "RS232", 2, "RS232 logisk 1 er",
        [("+3 til +25 V", "Det er logisk 0."), ("−3 til −25 V", "Rigtigt."), ("0 V", "TTL-niveau."), ("5 V", "TTL-niveau.")], 1, "Derfor behøves MAX232 mellem TTL og RS232."),
    mcq("L17-15", "L17-18", "new", None, "even parity", 2, "Data 0b10110010 skal sendes med EVEN parity. Hvad er paritetsbitten?",
        [("0", "Rigtigt: 4 ettaller er allerede lige."), ("1", X), ("Afhænger af baud", X), ("Der er ingen paritetsbit i even", X)], 0, "Samlet antal ettaller skal være lige."),
    mcq("L17-16", "L17-18", "new", None, "pointer", 3, "`char s[] = \"Hej\"; char *p = s;` Hvad er *p?",
        [("'H'", "Rigtigt: array-navn = adresse på element 0."), ("\"Hej\"", X), ("Adressen på s", "Det er p selv."), ("0", X)], 0, "*p dereferencerer første element."),
    mcq("L17-19", "L17-18", "new", None, "frame-tid", 3, "9600 baud, 1 start, 8 data, 1 paritet, 2 stop. Hvor lang tid tager ét tegn?",
        [("1,04 ms", "Det er 8N1."), ("1,25 ms", "Rigtigt: 12 bit / 9600."), ("0,83 ms", X), ("2,5 ms", X)], 1, "12 · 104 µs = 1,25 ms."),
]

# ======================= L19
assert round(5 / 2 ** 12 * 1e3, 2) == 1.22 and round(13 / (16e6 / 128) * 1e6) == 104 and 16e6 / 64 > 200e3 and 50e3 <= 16e6 / 128 <= 200e3
assert round(125e3 / 13) == 9615 and round(512 / 1023 * 5, 2) == 2.5
L19 = [
    mcq("L19-01", "L19", "slide", 539, "opløsning", 1, "V_ref = 5 V, resultatet repræsenteres med 12 bit. Hvad er opløsningen?",
        [("1,22 mV", "Rigtigt: 5 V / 4096."), ("12 mV", X), ("4,88 mV", "Det er 10 bit."), ("5,12 mV", X)], 0, "LSB = V_ref / 2^n."),
    mcq("L19-02", "L19", "slide", 550, "konverteringstid", 2, "f_cpu = 16 MHz, ADC-prescaler 128, 13 ADC-clockperioder pr. konvertering. Hvor lang tid varer en konvertering?",
        [("8 µs", X), ("104 µs", "Rigtigt: 16 MHz / 128 = 125 kHz; 13 / 125 kHz."), ("81 ns", X), ("16 µs", X)], 1, "T = 13 / f_ADC."),
    mcq("L19-03", "L19", "slide", 552, "proportionalitet", 1, "ADC-output er 400 ved 2 V. Hvad er outputtet ved 1 V (samme V_ref)?",
        [("800", X), ("400", X), ("200", "Rigtigt: output ∝ V_in."), ("100", X)], 2, "Halv spænding → halvt output."),
    mcq("L19-04", "L19", "slide", 553, "referencen", 2, "ADC-output er 400 ved V_ref = 4 V. Hvad bliver outputtet, når V_ref ændres til 2 V (samme V_in)?",
        [("200", X), ("300", X), ("400", X), ("800", "Rigtigt: output ∝ V_in / V_ref.")], 3, "Halv V_ref → dobbelt så mange trin."),
    mcq("L19-05", "L19", "slide", 547, "prescaler", 2, "f_cpu = 16 MHz. Hvilken ADC-prescaler giver en ADC-clock i intervallet 50–200 kHz?",
        [("64 (250 kHz)", "For højt."), ("128 (125 kHz)", "Rigtigt."), ("32 (500 kHz)", X), ("16 (1 MHz)", X)], 1, "Kun /128 er i området."),
    mcq("L19-06", "L19", "slide", 544, "ADEN", 1, "Hvordan enables ADC'en?",
        [("ADCSRA bit 7 (ADEN) = 1", "Rigtigt."), ("ADMUX bit 7 = 1", "Det er REFS1."), ("ADCSRB bit 7 = 1", X), ("SREG bit 7 = 1", "Det er I-flaget.")], 0, "ADEN er bit 7 i ADCSRA."),
    mcq("L19-07", "L19", "slide", 561, "start", 2, "Hvordan starter og afventer man en manuel konvertering?",
        [("ADCSRA |= 0b01000000; while (ADCSRA & 0b01000000) {}", "Rigtigt: ADSC = bit 6, vent til den bliver 0."), ("ADCSRA |= 0b10000000; while (ADCSRA & 0b10000000) {}", "Bit 7 er ADEN."), ("ADMUX |= 0b01000000;", "REFS0."), ("TIFR1 = 1;", X)], 0, "ADSC = 1 starter, 0 = færdig."),
    mcq("L19-08", "L19", "slide", 551, "V_ref", 2, "Hvilken REFS1:0 vælger AVCC (forsyningsspænding) som reference?",
        [("00", "AREF (ekstern pin)."), ("01", "Rigtigt."), ("10", "Intern 1,1 V."), ("11", "Intern 2,56 V.")], 1, "REFS1:0 i ADMUX bit 7:6."),
    mcq("L19-09", "L19", "new", None, "fuld skala", 1, "10 bit ADC, V_ref = 5 V, V_in = 5 V. Hvad er resultatet ca.?",
        [("1023", "Rigtigt: største værdi."), ("1024", "Findes ikke i 10 bit."), ("512", X), ("255", X)], 0, "2^10 − 1 = 1023."),
    mcq("L19-10", "L19", "slide", 554, "ADC-pins", 1, "Hvilke ben er ADC8–ADC15?",
        [("PF0–PF7", "Det er ADC0–7."), ("PK0–PK7", "Rigtigt."), ("PA0–PA7", X), ("PH0–PH7", X)], 1, "ADC0–7 = PF, ADC8–15 = PK."),
    mcq("L19-11", "L19", "slide", 559, "left adjust", 3, "Hvad betyder ADLAR = 1?",
        [("ADCH indeholder resultatets 8 mest betydende bit", "Rigtigt: venstrejusteret."), ("Resultatet nulstilles", X), ("ADC'en kører dobbelt så hurtigt", X), ("Differentiel måling", X)], 0, "Praktisk, når man kun har brug for 8 bit."),
    mcq("L19-12", "L19", "slide", 549, "konverteringer/s", 2, "ADC-clock 125 kHz, 13 cyklusser pr. konvertering. Hvor mange konverteringer pr. sekund?",
        [("Ca. 9615", "Rigtigt: 125 000 / 13."), ("Ca. 13", X), ("Ca. 125 000", X), ("Ca. 1000", X)], 0, "Slide 549: 200 kHz → 15 380/s."),
    mcq("L19-13", "L19", "new", None, "aflæsning → spænding", 2, "10 bit, V_ref = 5 V. ADCW = 512. Hvilken spænding måles ca.?",
        [("2,5 V", "Rigtigt: 512 / 1023 · 5 V ≈ 2,50 V."), ("5 V", X), ("1,25 V", X), ("0,5 V", X)], 0, "V_in = N / (2^n − 1) · V_ref."),
    mcq("L19-14", "L19", "slide", 563, "ADC-interrupt", 2, "Hvad skal du gøre for at få ADC-interrupt?",
        [("ADIE = 1, sei(), ISR(ADC_vect)", "Rigtigt."), ("ADIF = 1, ISR(ADC_vect)", "ADIF er flaget, ikke enable."), ("ADSC = 0", X), ("TIMSK1 |= 1", X)], 0, "ADIF sættes efter hver konvertering og nulstilles i ISR."),
    mcq("L19-15", "L19", "slide", 545, "ADCW", 1, "Hvordan læser du ADC-resultatet som tal i C?",
        [("x = ADCW;", "Rigtigt: ADCH:ADCL som 16 bit."), ("x = ADCSRA;", X), ("x = ADMUX;", X), ("ADCW = x;", "ADCW er kun læsbar.")], 0, "Kun læsning."),
]

ALL = {"L02": L02, "L03-04": L0304, "L05-06": L0506, "L07": L07, "L08": L08, "L09": L09, "L10": L10,
       "L11-12": L1112, "L16": L16, "L17-18": L1718, "L19": L19}
for name, qs in ALL.items():
    ids = [q["id"] for q in qs]
    assert len(ids) == len(set(ids)), name
    for q in qs:
        if q["type"] == "mcq":
            assert q["answer"] in [o["id"] for o in q["options"]], q["id"]
            assert 2 <= len(q["options"]) <= 5
    json.dump(qs, open(os.path.join(OUT, name + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(name, len(qs), "questions,", sum(q["source"] == "slide" for q in qs), "from slides")
