<p align="center"><img src="img/logo.png" alt="MSYS Trainer" width="160"></p>

# MSYS Trainer

En offline øve-app til eksamen i **MSYS**: AVR assembly og C på **ATmega2560**. Appen samler noter, quizzer, opgaver med nye tal hver gang, lommeregnere og simulatorer, der viser, hvad der sker i registrene trin for trin.

Alt kører i browseren. Der er ingen server, ingen login og ingen internetforbindelse, når den først er hentet.

> ⚠ **Der kan være fejl.** Appen er lavet af en studerende som et hjælpemiddel og er ikke officielt kursusmateriale. Noter, svar, formler og simulatorer kan indeholde fejl. Tjek altid med slides, hvis noget ser forkert ud, og **giv besked om fejl**, så programmet kan rettes (se [Fundet en fejl?](#fundet-en-fejl)).

> 💻 **Vil du hellere have et program?** MSYS Trainer findes også som Windows-program, der kører helt offline i sit eget vindue uden browser: [**hent MSYS PROGRAM**](https://github.com/chr-asdfgh/MSYS-PROGRAM/releases/latest). Det er en selvstændig udgave, så nye ændringer her kommer ikke automatisk med.
>
> **Til eksamen:** At programmet kører offline, betyder ikke, at det automatisk er tilladt. Det gælder både browserudgaven og Windows-programmet. Tjek kursuskataloget, og kontakt din vejleder eller den kursusansvarlige først.

## Kom i gang

**Uden installation**

1. Klik på **Code → Download ZIP**, og pak filen ud.
2. Åbn `index.html` i Chrome, Edge eller Firefox.

**Med Node.js** (valgfrit)

```bash
git clone https://github.com/chr-asdfgh/MSYS-TRAINER.git
cd MSYS-TRAINER
npm start            # åbn http://localhost:8080
```

Dit fremskridt gemmes i browseren. Brug **Eksportér** og **Importér** i topmenuen for at tage det med til en anden computer eller browser.

## Hvad er der i?

### Lektioner
- **Noter** til L02–L19 og to opslagsnoter (timere og ekstra noter).
- **249 quizspørgsmål** med forklaring til hvert svar.
- Forkerte svar kommer på **fejllisten**, så du kan øve dem igen.

### Træning
Nye, tilfældige opgaver hver gang. Bagefter vises hele mellemregningen.

- Assembly: tæl cyklusser, løkker, indlejrede løkker og delay-tid
- AVR C: læs timerkode, find ud af hvor mange gange en løkke kører, typer og overløb
- Timere med metoden "antal trin først": Normal, CTC, mindste prescaler og PWM
- Stack: PUSH, POP, CALL, RET og returadresser
- Talsystemer: binær, hex, 2-komplement, carry- og overflow-flag, BCD og bitoperationer

### Prøveeksamen
22 multiple choice-spørgsmål med samme emner og point som eksamen F23 (214 point) eller testeksamen 2026 (216 point), men med nye tal hver gang. Efter aflevering ser du point, rigtige svar og løsningen til hvert spørgsmål. Spørgsmålene er skrevet til appen og er ikke kopier af det rigtige eksamenssæt.

Der er også et sæt **Genererede spørgsmål**: 22 nye spørgsmålstyper om emner, som eksamenssættene ikke dækker (fx UBRR og baud-fejl, ADMUX, EICRB, SP efter CALL og interrupt-cyklusser). De er lavet af AI ud fra noterne. **Genererede spørgsmål 2** har 22 typer mere (fx hex og 2-komplement, mellemresultater i C, OUT eller STS, SBI/CBI, CLKPR, 16-bit registre, Fast PWM med ICR1, WGM-bits, ISR i assembly, UCSRnB og MUX5). **Genererede spørgsmål 3** har 22 typer, hvor man mest skal læse kode (fx ADC-kanal fra ADMUX og ADCSRB, WGM på Timer 1, blinkfrekvens, find fejlen, SBRS, bits på UART-linjen og forkert F_CPU). Du kan blande sættene: enten kun F23 + 2026 eller alle sæt.

Ligger der en mappe `lokal/` med tidligere eksamensopgaver på computeren, kommer de som egne sæt på siden. Mappen er ikke med i repoet.

Afleverede sæt gemmes med dine svar. Knappen **Se svar på tidligere forsøg** viser, hvad du svarede, hvad det rigtige svar var, og hvorfor.

### Simulering
Gå koden igennem trin for trin, og se registrene ændre sig.

| Simulator | Viser |
|---|---|
| Stack | SP og stacken i RAM ved PUSH, POP, CALL, RET og interrupts |
| Timer: Normal mode | TCNT tæller op, overflow, TOV-flaget og delay-metoden i 5 trin |
| Timer: CTC mode | Match, ISR og firkantsignal på OC-benet |
| PWM | Fast og Phase Correct PWM med en skyder til OCR |
| UART | Et tegn sendt bit for bit, UDRE/TXC, baud-fejl og en modtager med forkert baud |
| ADC | Successiv approksimation bit for bit, ADC-clock og konverteringstid |
| Interrupt | INT0 i C eller assembly: PC på stacken, vektoren, ISR og RETI |

Hver simulator har eksempler fra noterne og quizzerne, inklusive typiske fejl som "flaget blev ikke nulstillet" eller "sei() glemt".

### Lommeregnere
- **Formler**: skriv tal direkte ind i formlen og find den variabel, du mangler. Prescaler vælges automatisk.
- **Cyklustæller** til assembly-delays.
- **Register-hjælper** til TCCRnA/B.
- **Aflæs register:** klik på bittene i et kontrolregister (timer, ADC, UART, eksterne interrupts) og se, hvad de betyder.
- **Læs timerkode**: indsæt C-kode og få tid, frekvens eller duty.
- **Programmør-lommeregner**: bin, hex, dec, oct, BCD og Gray, med flag.

Der er også en lommeregner-knap på opgavesiderne.

### Opslag og manual
Opslag har registertabeller, prescalere og formler. Manualen i sidemenuen forklarer kort, hvordan hver del bruges.

## Godt at vide

- Noterne er en studerendes egne noter ud fra forelæsningerne. De er **ikke officielt kursusmateriale**.
- Afsnit markeret **[ny]** er tilføjelser, der ikke står på slides.
- Formlerne følger **slides**. Hvor databogen eller lærebogen siger noget andet, står det ved formlen og under **Forbehold** i topmenuen.

## Fundet en fejl?

Der kan forekomme fejl i noter, quizsvar, formler, opgaver og simulatorer. Hvis du finder en, så sig det gerne, så den kan blive rettet:

1. Gå til fanen **Issues** her på GitHub, og klik **New issue**.
2. Skriv **hvor** fejlen er (fx "L14 noter §2", "quiz-spørgsmål om OCR0A" eller "Simulering → PWM").
3. Skriv **hvad** der er forkert, og hvad der burde stå. Henvis gerne til slide-nummeret.

Et skærmbillede hjælper også. Selv små fejl og stavefejl er velkomne.

## For udviklere

Appen er ren HTML, CSS og JavaScript uden afhængigheder.

```bash
npm test             # unit-tests
npm run test:e2e     # browsertest (kræver Chrome eller Edge)
npm run sync         # byg content/ efter ændringer i msys/
```

| Mappe | Indhold |
|---|---|
| `msys/` | Kilden til noter og quizspørgsmål |
| `content/` | Genereres fra `msys/` med `npm run sync` |
| `src/calc/` | Beregninger |
| `src/train/` | Opgavegeneratorer og simulatorer |
| `src/views/` | Sider |
| `tests/` | Tests |
