"""REF questions (from the "Mega2560 Timers" note + student AVR cheat-sheets) and reference/timer-register-tables.json. Numbers asserted."""
import json, os
B = os.path.dirname(os.path.abspath(__file__))
LET = "ABCDEFG"; X = "Forkert, se forklaringen."; F = 16_000_000
def mcq(id, topic, diff, q, options, ans, expl, code=None):
    opts = []
    for i, o in enumerate(options):
        t, w = (o, None) if isinstance(o, str) else o
        opts.append({"id": LET[i], "text": t, "why": (X if w == "X" else w) or ("Rigtigt." if i == ans else X)})
    return {"id": id, "lesson": "REF", "type": "mcq", "source": "new", "slide": None, "topic": topic, "difficulty": diff,
            "question": q, "code": code, "options": opts, "answer": LET[ans], "explanation": expl}

# ---- asserts
assert 3 * 15625 == 46875 and 65536 - 46875 == 18661 and F / 1024 == 15625
assert 65536 * 1024 / F == 4.194304 and 256 * 1024 / F == 0.016384
assert round(1 / (2 * 4.194304), 4) == 0.1192
assert round(F / (64 * 2 * 255), 1) == 490.2 and round(F / (64 * 2 * 256), 2) == 488.28
assert F / (8 * 1024) == 1953.125
assert round((1 - 64 / 255) * 100, 1) == 74.9 and round(64 / 255 * 100, 1) == 25.1
assert 0b00011001 == 25 and (1 << 4 | 1 << 3) == 0b00011000
assert 0x4C == 76 and 0b01001100 == 76 and chr(76) == "L"
assert 0x37 & 0x0F == 7 and 5 | 0x30 == 0x35 == ord("5") and ord("a") & ~0x20 == ord("A") and ord("A") | 0x20 == ord("a")
assert 100 == 0b01100100 and 1.0 / 0.010 == 100
assert F / 8 == 2e6 and 1 / 2e6 == 5e-7 and 1 / (F / 256) == 16e-6 and 1 / (F / 1024) == 64e-6

Q = [
 mcq("REF-01","timer-delay",3,"Timer 1, Normal mode, N = 1024, f_cpu = 16 MHz. Hvilken startværdi i TCNT1 giver 3 sekunder til overflow?",
  [("18661","Rigtigt: 15625 ticks/s · 3 s = 46875; 65536 − 46875 = 18661."),("46875","Det er antal ticks, ikke startværdien."),("15625","Det er ticks pr. sekund."),("65536 − 15625 = 49911","Det giver 1 sekund.")],0,
  "x = (MAX+1) − T·f_cpu/N. Samme eksempel står i timer-notens T1Delay-funktion: `TCNT1 = 65536-(3*15625);`."),
 mcq("REF-02","timer-delay",2,"Hvad er den længste forsinkelse Timer 1 kan give i Normal mode ved 16 MHz?",
  [("4,194 s (TCNT1 = 0, N = 1024)","Rigtigt: 65536 · 1024 / 16 MHz."),("16,384 ms","Det er Timer 0 med N = 1024."),("262 ms","Det er N = 64."),("65,5 ms","Det ville kræve en tick på 1 µs (N = 16), som ikke findes.")],0,
  "Længste delay: TCNT = 0 og største prescaler (1024)."),
 mcq("REF-03","timer-delay",2,"Hvad er den længste forsinkelse Timer 0 (8 bit) kan give i Normal mode ved 16 MHz?",
  [("16,384 ms","Rigtigt: 256 · 1024 / 16 MHz."),("4,19 s","Det er Timer 1."),("1 ms","Kan ikke være, 8 bit og N = 1024 giver længere."),("256 µs","Det er N = 1.")],0,"8 bit: 256 ticks; tick = 64 µs ved N = 1024."),
 mcq("REF-04","timer-delay",3,"Hvad er den laveste frekvens, et firkantsignal kan have, hvis det laves med Timer 1 i Normal mode (16 MHz)?",
  [("ca. 0,12 Hz","Rigtigt: 1 / (2 · 4,194 s)."),("ca. 0,24 Hz","Glemt faktor 2: signalet skal toggle to gange pr. periode."),("ca. 15 Hz","X"),("ca. 1 Hz","X")],0,"F_sqw = 1 / (2 · delay) (timer-noten)."),
 mcq("REF-05","timer-tick",1,"Hvor lang er én timer-tick ved f_cpu = 16 MHz og prescaler 256?",
  [("16 µs","Rigtigt: 1 / 62,5 kHz."),("4 µs","Det er N = 64."),("64 µs","Det er N = 1024."),("62,5 ns","Det er N = 1.")],0,"Tabel: N = 8 → 0,5 µs · 64 → 4 µs · 256 → 16 µs · 1024 → 64 µs."),
 mcq("REF-06","timer-hardware",2,"Hvilken port-pin er tælleindgangen T0 (ekstern clock) på Mega2560?",
  [("PD7","Rigtigt (T1 = PD6, T3 = PE6, T4 = PH7, T5 = PL2)."),("PB7","Det er OC0A."),("PD0","Det er INT0."),("PA0","Det er en knap på PORTA.")],0,
  "På shieldet er T0 = PD7 koblet til en trykknap (lav når trykket) som den slides kalder SW0 til tælling. Pas på: SW0–SW7 på PORTA er en anden række knapper."),
 mcq("REF-07","timer-hardware",2,"Hvilken timer har IKKE en ekstern tælleindgang (T-pin)?",
  [("Timer 2","Rigtigt: Timer 2 kan i stedet køre asynkront fra et 32,768 kHz-ur-krystal (TOSC1/TOSC2)."),("Timer 0","Har T0 = PD7."),("Timer 1","Har T1 = PD6."),("Timer 5","Har T5 = PL2.")],0,"Timer 2 + AS2-bit i ASSR giver en real-time counter."),
 mcq("REF-08","timer-hardware",2,"Hvilke timere har prescaler-valgene 32 og 128?",
  [("Kun Timer 2","Rigtigt: Timer 2 har 1, 8, 32, 64, 128, 256, 1024."),("Alle timere","Timer 0/1/3/4/5 har kun 1, 8, 64, 256, 1024."),("Kun Timer 0","X"),("Kun 16-bit timere","X")],0,"Se CS22:0 i TCCR2B. (Et af de uofficielle notedokumenter lister 32 og 128 for alle timere; det er forkert.)"),
 mcq("REF-09","timer-hardware",2,"CSn2:0 = 110 i TCCRnB. Hvad betyder det?",
  [("Ekstern clock på Tn-benet, tæl på faldende kant","Rigtigt. 111 = stigende kant."),("Prescaler 256","Det er 100."),("Timeren er stoppet","Det er 000."),("Prescaler 1024","Det er 101.")],0,"CS 000 stop, 001 /1, 010 /8, 011 /64, 100 /256, 101 /1024, 110 ext falling, 111 ext rising."),
 mcq("REF-10","timer-hardware",2,"Hvilke ben er OC-benene for Timer 3 (A, B, C)?",
  [("PE3, PE4, PE5","Rigtigt. (Timer 4: PH3–PH5, Timer 5: PL3–PL5, Timer 1: PB5–PB7.)"),("PE5, PE6, PE7","Forkert: det står i et uofficielt notedokument, men databogen siger PE3–PE5."),("PB5, PB6, PB7","Det er Timer 1."),("PH3, PH4, PH5","Det er Timer 4.")],0,"Timer-noten s. 11 og datablad. Husk at sætte DDR til udgang."),
 mcq("REF-11","pwm",3,"Timer 0 Fast PWM, TOP = 255, OCR0A = 64, COM0A1:0 = 11 (inverterende). Hvad er duty cycle (høj-tid)?",
  [("ca. 74,9 %","Rigtigt: 1 − 64/255. Inverterende: sæt ved match, nulstil ved BOTTOM."),("ca. 25,1 %","Det er ikke-inverterende (COM = 10): clear ved match."),("50 %","X"),("100 %","X")],0,"Timer-noten: Duty = 1 − OCRn/TOP (figuren viser et signal der sættes ved match). Slides: OCR/TOP ved COM = 10."),
 mcq("REF-12","pwm",3,"Fast PWM, 10 bit (Timer 1, mode 7), N = 8, f_cpu = 16 MHz. Hvad er PWM-frekvensen?",
  [("1953,125 Hz","Rigtigt: 16 MHz / (8 · 1024)."),("1953,125 kHz","Forkert enhed."),("1,95 Hz","Kommatal-/enhedsfejl: 1953 Hz, ikke 1,95 Hz."),("15,6 kHz","X")],0,"Fast PWM: f = f_cpu / (N · (1 + TOP)), TOP = 1023."),
 mcq("REF-13","pwm",3,"Phase Correct PWM 8 bit (TOP = 255), N = 64, 16 MHz. Hvad er frekvensen efter timer-notens formel `f = f_cpu / (N · 2 · TOP)`?",
  [("ca. 490,2 Hz","Rigtigt: 16 MHz / (64 · 2 · 255)."),("ca. 488,3 Hz","Det giver slidens variant (N · 2 · (TOP+1))."),("ca. 976,6 Hz","Det er Fast PWM."),("ca. 245 Hz","X")],0,
  "Databogen og timer-noten bruger N·2·TOP; slides bruger N·2·(TOP+1). Forskellen er 0,4 %. Svar efter den formel opgaven angiver."),
 mcq("REF-14","pwm",3,"Hvilken konfiguration giver Timer 1 i mode 14 (Fast PWM, TOP = ICR1) uden prescaler?",
  [("TCCR1A = 0b00000010; TCCR1B = 0b00011001","Rigtigt: WGM13:0 = 1110 → WGM11 = 1 (TCCR1A), WGM13 + WGM12 = 1 (TCCR1B bit 4,3), CS10 = 1."),("TCCR1A = 0b00000011; TCCR1B = 0b00001001","Det giver WGM = 0111: mode 7 (Fast PWM 10-bit)."),("TCCR1A = 0b00000000; TCCR1B = 0b00001001","Det giver WGM = 0100: mode 4 (CTC)."),("TCCR1A = 0b00000010; TCCR1B = 0b00000001","Det giver WGM = 0010: mode 2 (Phase Correct 9-bit).")],0,
  "WGM-bits er delt: WGM11:10 i TCCR1A bit 1:0 og WGM13:12 i TCCR1B bit 4:3."),
 mcq("REF-15","pwm",3,"Timer 1 mode 12 (CTC med TOP = ICR1). Hvilken TCCR1B-værdi (uden prescaler, CS10 = 1) og TCCR1A?",
  [("TCCR1B = 0b00011001, TCCR1A = 0b00000000","Rigtigt: WGM13:0 = 1100 → WGM13 = WGM12 = 1."),("TCCR1B = 0b00001001, TCCR1A = 0b00000000","WGM = 0100: mode 4 (CTC, TOP = OCR1A)."),("TCCR1B = 0b00011001, TCCR1A = 0b00000011","Det giver WGM = 1111: mode 15 (Fast PWM, TOP = OCR1A)."),("TCCR1B = 0b00010001, TCCR1A = 0b00000000","Kun WGM13 sat: mode 8 (PFC, TOP = ICR1).")],0,"Mode 12 bruger ICR1 som TOP, så OCR1A er fri til andre formål."),
 mcq("REF-16","pwm",2,"Hvor mange PWM-signaler kan Timer 1 lave samtidigt, med forskellig duty cycle?",
  [("3 (OC1A, OC1B, OC1C)","Rigtigt: systemerne A, B og C har hver sit OCR og waveform generator."),("1","X"),("2","Det er Timer 0 og 2."),("6","X")],0,"Timer 0/2: to systemer (A, B). Timer 1/3/4/5: tre systemer (A, B, C). De deler dog samme TOP og frekvens."),
 mcq("REF-17","pwm",3,"I hvilken Fast PWM-mode kan OC1A IKKE bruges til PWM, fordi OCR1A er TOP?",
  [("Mode 15 (Fast PWM, TOP = OCR1A)","Rigtigt: her kan OC1A kun toggle (COM1A = 01); brug OC1B/OC1C til PWM."),("Mode 14","TOP = ICR1, så OCR1A er fri."),("Mode 5","TOP = 0x00FF."),("Mode 4","CTC.")],0,"Timer-notens COM-tabel: WGM13:0 = 14 eller 15 + COM = 01 → toggle OC1A."),
 mcq("REF-18","tid-fra-cyklusser",1,"Hvad skal du sikre dig, før en OC-pin (fx OC1A) kan vise CTC-/PWM-signalet?",
  [("At pinden er sat som udgang (DDRB bit 5 = 1)","Rigtigt: ellers kommer signalet ikke ud på benet."),("At interrupts er aktiveret","Ikke nødvendigt."),("At timeren er 8 bit","X"),("At PORTB bit 5 er 0","X")],0,"Timer-noten: 'Det er vigtigt at huske at sætte det anvendte OC-ben op til at være en udgang.'"),
 mcq("REF-19","ascii",2,"Hvordan laver man ASCII-tegnet '7' (0x37) om til tallet 7, og tallet 5 om til '5'?",
  [("AND 0x0F og OR 0x30","Rigtigt: maskér øvre nibble væk / sæt '3' i øvre nibble."),("OR 0x0F og AND 0x30","Omvendt."),("Træk 0x30 fra begge veje","Virker kun den ene vej."),("EOR 0xFF","X")],0,"ASCII '0'–'9' = 0x30–0x39."),
 mcq("REF-20","ascii",2,"Hvilken bit skifter et bogstav mellem stort og lille i ASCII?",
  [("Bit 5 (0x20)","Rigtigt: 'a' = 0x61, 'A' = 0x41."),("Bit 7","X"),("Bit 0","X"),("Bit 3","X")],0,"Stort → lille: OR 0x20. Lille → stort: AND ~0x20 = 0xDF."),
 mcq("REF-21","ascii",1,"Hvad står der i binær 0b01001100 som hex, decimal og ASCII?",
  [("0x4C, 76, 'L'","Rigtigt."),("0x3C, 60, '<'","X"),("0xC4, 196, ingen","Nibblene byttet."),("0x4C, 76, 'l'","'l' er 0x6C.")],0,"0100 = 4, 1100 = C → 0x4C = 76 = 'L'."),
 mcq("REF-22","adc",3,"Succesiv approximation: V_in = 1 V, trinstørrelse 10 mV, 8 bit. Hvad bliver D_out?",
  [("0b01100100 (100)","Rigtigt: 1 V / 10 mV = 100."),("0b10000000 (128)","Første gæt, ikke slutresultatet."),("0b01100110 (102)","X"),("0b11001000 (200)","X")],0,"Bit 7: 1,28 V > 1 V → 0. Bit 6: 640 mV < 1 V → 1. Bit 5: 960 mV → 1. Bit 4: 1,12 V → 0. Bit 3: 1,08 V → 0. Bit 2: 1,00 V → 1. Bit 1: 1,02 V → 0. Bit 0: 1,01 V → 0."),
 mcq("REF-23","hex-fil",2,"I en Intel-hex-fil (.hex): hvad betyder record type 00 og 01?",
  [("00 = datalinje, 01 = sidste linje (end of file)","Rigtigt."),("00 = sidste linje, 01 = data","Omvendt."),("00 = checksum, 01 = adresse","X"),("De har ingen betydning","X")],0,"Hex-filen gemmer data little-endian (lav byte først)."),
 mcq("REF-24","arkitektur",2,"Hvilken opgave løser ALU'en i en CPU?",
  [("Aritmetik og logik (ADD, AND, sammenligning m.m.)","Rigtigt."),("Den gemmer programmet","Det er Flash."),("Den vælger næste instruktion (if/else)","Det klarer programtæller + instruktionsdekoder; ALU leverer kun flagene."),("Den styrer timere","X")],0,"Beslutninger i programmet bliver til hop (BRNE, BREQ …), som aflæser flag fra ALU'en."),
]
ids=[q["id"] for q in Q]; assert len(ids)==len(set(ids))
for q in Q: assert q["answer"] in [o["id"] for o in q["options"]], q["id"]
json.dump(Q, open(os.path.join(B,"questions","REF.json"),"w",encoding="utf-8"), ensure_ascii=False, indent=1)
print("REF", len(Q))

# ---------------- reference tables for the calculators
ref = {
 "_comment": "Kilde: timer-noten 'Mega2560 Timers' (2016) + noter L11-L19. Bruges af timer-lommeregnerne og register-hjælperen.",
 "f_cpu_default_hz": 16000000,
 "timers": {
  "0": {"bits": 8, "tccrA": "TCCR0A", "tccrB": "TCCR0B", "tcnt": "TCNT0", "tifr": "TIFR0", "timsk": "TIMSK0", "t_pin": "PD7",
        "prescalers": {"000": None, "001": 1, "010": 8, "011": 64, "100": 256, "101": 1024, "110": "ext falling T0", "111": "ext rising T0"},
        "oc": {"A": "PB7", "B": "PG5"}},
  "1": {"bits": 16, "tccrA": "TCCR1A", "tccrB": "TCCR1B", "tcnt": "TCNT1", "tifr": "TIFR1", "timsk": "TIMSK1", "t_pin": "PD6",
        "prescalers": {"000": None, "001": 1, "010": 8, "011": 64, "100": 256, "101": 1024, "110": "ext falling T1", "111": "ext rising T1"},
        "oc": {"A": "PB5", "B": "PB6", "C": "PB7"}},
  "2": {"bits": 8, "tccrA": "TCCR2A", "tccrB": "TCCR2B", "tcnt": "TCNT2", "tifr": "TIFR2", "timsk": "TIMSK2", "t_pin": None,
        "prescalers": {"000": None, "001": 1, "010": 8, "011": 32, "100": 64, "101": 128, "110": 256, "111": 1024},
        "oc": {"A": "PB4", "B": "PH6"}, "note": "Timer 2 kan køre asynkront fra 32,768 kHz-krystal på TOSC1/TOSC2 (ASSR.AS2)."},
  "3": {"bits": 16, "tccrA": "TCCR3A", "tccrB": "TCCR3B", "tcnt": "TCNT3", "tifr": "TIFR3", "timsk": "TIMSK3", "t_pin": "PE6",
        "prescalers": {"000": None, "001": 1, "010": 8, "011": 64, "100": 256, "101": 1024, "110": "ext falling T3", "111": "ext rising T3"},
        "oc": {"A": "PE3", "B": "PE4", "C": "PE5"}},
  "4": {"bits": 16, "tccrA": "TCCR4A", "tccrB": "TCCR4B", "tcnt": "TCNT4", "tifr": "TIFR4", "timsk": "TIMSK4", "t_pin": "PH7",
        "prescalers": {"000": None, "001": 1, "010": 8, "011": 64, "100": 256, "101": 1024, "110": "ext falling T4", "111": "ext rising T4"},
        "oc": {"A": "PH3", "B": "PH4", "C": "PH5"}},
  "5": {"bits": 16, "tccrA": "TCCR5A", "tccrB": "TCCR5B", "tcnt": "TCNT5", "tifr": "TIFR5", "timsk": "TIMSK5", "t_pin": "PL2",
        "prescalers": {"000": None, "001": 1, "010": 8, "011": 64, "100": 256, "101": 1024, "110": "ext falling T5", "111": "ext rising T5"},
        "oc": {"A": "PL3", "B": "PL4", "C": "PL5"}}
 },
 "wgm_8bit": {  # timer 0 og 2: WGM2:0 (WGM2 i TCCRnB bit 3, WGM1:0 i TCCRnA bit 1:0)
  "0": {"name": "Normal", "top": "0xFF"}, "1": {"name": "PWM Phase Correct", "top": "0xFF"},
  "2": {"name": "CTC", "top": "OCRnA"}, "3": {"name": "Fast PWM", "top": "0xFF"},
  "4": {"name": "Reserved"}, "5": {"name": "PWM Phase Correct", "top": "OCRnA"},
  "6": {"name": "Reserved"}, "7": {"name": "Fast PWM", "top": "OCRnA"}},
 "wgm_16bit": {  # WGM3:0 (WGM13:12 i TCCRnB bit 4:3, WGM11:10 i TCCRnA bit 1:0)
  "0": {"name": "Normal", "top": "0xFFFF"}, "1": {"name": "PWM Phase Correct 8-bit", "top": "0x00FF"},
  "2": {"name": "PWM Phase Correct 9-bit", "top": "0x01FF"}, "3": {"name": "PWM Phase Correct 10-bit", "top": "0x03FF"},
  "4": {"name": "CTC", "top": "OCRnA"}, "5": {"name": "Fast PWM 8-bit", "top": "0x00FF"},
  "6": {"name": "Fast PWM 9-bit", "top": "0x01FF"}, "7": {"name": "Fast PWM 10-bit", "top": "0x03FF"},
  "8": {"name": "PWM Phase and Frequency Correct", "top": "ICRn"}, "9": {"name": "PWM Phase and Frequency Correct", "top": "OCRnA"},
  "10": {"name": "PWM Phase Correct", "top": "ICRn"}, "11": {"name": "PWM Phase Correct", "top": "OCRnA"},
  "12": {"name": "CTC", "top": "ICRn"}, "13": {"name": "Reserved"},
  "14": {"name": "Fast PWM", "top": "ICRn"}, "15": {"name": "Fast PWM", "top": "OCRnA"}},
 "com": {
  "non_pwm": {"00": "OCn frakoblet (normal port)", "01": "Toggle OCn ved compare match", "10": "Clear OCn ved compare match", "11": "Set OCn ved compare match"},
  "fast_pwm": {"00": "OCn frakoblet", "01": "Toggle OCnA hvis WGM2 = 1 (8-bit) / mode 14 eller 15 (16-bit); ellers frakoblet. OCnB: reserveret (8-bit)",
               "10": "Ikke-inverterende: clear ved match, set ved BOTTOM", "11": "Inverterende: set ved match, clear ved BOTTOM"},
  "phase_correct": {"00": "OCn frakoblet", "01": "Toggle OCnA hvis WGM2 = 1 (8-bit) / mode 9 eller 11 (16-bit); ellers frakoblet",
                    "10": "Clear ved match op-tælling, set ved match ned-tælling", "11": "Set ved match op-tælling, clear ved match ned-tælling"}},
 "formulas": {
  "timer_clock": "f_cpu / N", "tick": "N / f_cpu",
  "normal_delay": "(MAX+1 - x) * N / f_cpu", "normal_start": "x = (MAX+1) - T * f_cpu / N", "max_8bit": 256, "max_16bit": 65536,
  "ctc_match_freq": "f_cpu / (N * (1 + OCR))", "ctc_pin_freq_toggle": "f_cpu / (2 * N * (1 + OCR))", "ctc_ocr": "f_cpu / (2 * N * f) - 1",
  "fast_pwm_freq": "f_cpu / (N * (1 + TOP))", "phase_correct_freq_slides": "f_cpu / (N * 2 * (1 + TOP))",
  "phase_correct_freq_datasheet": "f_cpu / (N * 2 * TOP)",
  "duty_non_inverting": "OCR / TOP", "duty_inverting": "1 - OCR / TOP",
  "square_wave_from_delay": "f = 1 / (2 * delay)",
  "ubrr": "f_cpu / (16 * baud) - 1", "baud": "f_cpu / (16 * (UBRR + 1))",
  "adc_step": "Vref / 2^n", "adc_clock": "f_cpu / prescaler (50-200 kHz)", "adc_conversion_time": "13 / f_adc"},
 "flags": {"overflow": "TOVn (bit 0 i TIFRn)", "compare_a": "OCFnA (bit 1)", "compare_b": "OCFnB (bit 2)", "compare_c": "OCFnC (bit 3, kun 16-bit timere)",
           "input_capture": "ICFn (bit 5, kun 16-bit timere)", "clear": "Skriv 1 til flaget: TIFRn = (1<<TOVn);"},
 "isr_vectors": {"external": ["INT0_vect", "INT1_vect", "INT2_vect", "INT3_vect", "INT4_vect", "INT5_vect", "INT6_vect", "INT7_vect"],
                 "pin_change": ["PCINT0_vect", "PCINT1_vect", "PCINT2_vect"],
                 "timer_8bit": ["TIMERn_COMPA_vect", "TIMERn_COMPB_vect", "TIMERn_OVF_vect  (n = 0, 2)"],
                 "timer_16bit": ["TIMERn_CAPT_vect", "TIMERn_COMPA_vect", "TIMERn_COMPB_vect", "TIMERn_COMPC_vect", "TIMERn_OVF_vect  (n = 1, 3, 4, 5)"],
                 "usart": ["USARTn_RX_vect", "USARTn_UDRE_vect", "USARTn_TX_vect  (n = 0..3)"], "adc": ["ADC_vect"]},
 "eicr_isc": {"00": "lavt niveau", "01": "enhver ændring", "10": "faldende kant", "11": "stigende kant"},
 "ascii": {"digit_to_value": "AND 0x0F", "value_to_digit": "OR 0x30", "upper_to_lower": "OR 0x20", "lower_to_upper": "AND 0xDF"},
}
json.dump(ref, open(os.path.join(B,"reference","timer-register-tables.json"),"w",encoding="utf-8"), ensure_ascii=False, indent=1)
print("ref json ok")
