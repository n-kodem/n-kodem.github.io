export type Locale = 'en' | 'pl';
export type WorkspaceView = 'graph' | 'vat' | 'life' | 'dossier';
export type EntityCategory = 'subject' | 'commercial' | 'project' | 'education' | 'dispatch';
export type CategoryLens = 'all' | 'commercial' | 'project' | 'education';

export interface GraphEntity {
  id: string;
  code: Record<Locale, string>;
  category: EntityCategory;
  weight: 1 | 2 | 3;
  yearStart: number;
  yearEnd: number;
  period: Record<Locale, string>;
  title: Record<Locale, string>;
  shortLabel: Record<Locale, string>;
  subtitle: Record<Locale, string>;
  summary: Record<Locale, string>;
  story: Record<Locale, string[]>;
  highlights: Record<Locale, string[]>;
  stack: string[];
  skills: string[];
  homeX: number;
  homeY: number;
  repoUrl?: string;
  externalUrl?: string;
  externalLabel?: Record<Locale, string>;
  launchView?: 'vat' | 'life' | 'dossier';
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  relation: Record<Locale, string>;
}

export interface ToolboxGroup {
  id: string;
  area: Record<Locale, string>;
  entries: Record<Locale, string>;
}

export const SKILL_FILTERS = [
  'React',
  'TypeScript',
  'Python / FastAPI',
  'SQL',
  'C# / WPF',
  'JavaScript',
  'Kotlin',
  'Azure DevOps',
] as const;

export const GRAPH_ENTITIES: GraphEntity[] = [
  {
    id: 'subject',
    code: { en: 'Profile', pl: 'Profil' },
    category: 'subject',
    weight: 3,
    yearStart: 2021,
    yearEnd: 2026,
    period: { en: '2021 – Present', pl: '2021 – obecnie' },
    title: {
      en: 'Nikodem Reszka · Fullstack Developer',
      pl: 'Nikodem Reszka · Fullstack Developer',
    },
    shortLabel: { en: 'Nikodem Reszka', pl: 'Nikodem Reszka' },
    subtitle: {
      en: 'React · TypeScript · Python (FastAPI, SQLAlchemy) · Tri-City / Remote',
      pl: 'React · TypeScript · Python (FastAPI, SQLAlchemy) · Trójmiasto / Zdalnie',
    },
    summary: {
      en: 'For over a year and a half at Ambii sp. z o.o., I worked in a team building React UIs and Python (FastAPI, SQLAlchemy) backends for detecting VAT carousel loops and checking public registries. I am studying two CS degrees in Gdańsk and Sopot and looking for a summer internship or junior fullstack role.',
      pl: 'Przez ponad półtora roku pracowałem w zespole w Ambii sp. z o.o., tworząc frontend w React i backend w Pythonie (FastAPI, SQLAlchemy) do analizy karuzel VAT i weryfikacji podmiotów w rejestrach publicznych. Studiuję równolegle dwa kierunki w Gdańsku i Sopocie i szukam stażu wakacyjnego lub roli Junior Fullstack.',
    },
    story: {
      en: [
        'My commercial team work, studies, and projects are mapped here as an interactive graph. Select any item for details, or open the VAT simulator, Game of Life, or CV & Projects tab.',
      ],
      pl: [
        'Zebrałem tu swoje doświadczenie zespołowe, studia i projekty w formie grafu zależności. Kliknij dowolny element, żeby zobaczyć szczegóły, albo otwórz symulator VAT, Grę w Życie i listę projektów.',
      ],
    },
    highlights: {
      en: [
        '1.5+ years in commercial teams (Ambii sp. z o.o. and Sanders internship).',
        'Two concurrent degrees: WSB Merito B.Eng. Computer Science (4th sem.) and UG B.Sc. Informatics and Econometrics (3rd sem.).',
        'Programming Technician diploma (98%: INF.03 99%, INF.04 96%) · English C1 · Cat. B License.',
      ],
      pl: [
        'Ponad 1,5 roku doświadczenia komercyjnego w zespole (Ambii sp. z o.o. i staż w Sanders).',
        'Dwa równoległe kierunki: WSB Merito Informatyka inż. (4. sem.) i UG Informatyka i Ekonometria (3. sem.).',
        'Dyplom Technika Programisty (98%: INF.03 99%, INF.04 96%) · Angielski C1 · Prawo jazdy kat. B.',
      ],
    },
    stack: ['React', 'TypeScript', 'Python', 'FastAPI', 'Pydantic', 'SQLAlchemy', 'PostgreSQL', 'MSSQL', 'C#', 'WPF'],
    skills: ['React', 'TypeScript', 'Python / FastAPI', 'SQL', 'C# / WPF', 'JavaScript', 'Kotlin', 'Azure DevOps'],
    homeX: 0.5,
    homeY: 0.5,
  },
  {
    id: 'ambii-2024',
    code: { en: 'Work', pl: 'Praca' },
    category: 'commercial',
    weight: 3,
    yearStart: 2024,
    yearEnd: 2025,
    period: { en: 'Jul 2024 – Sep 2025', pl: '07.2024 – 09.2025' },
    title: {
      en: 'Ambii sp. z o.o. (Fullstack Developer)',
      pl: 'Ambii sp. z o.o. (Fullstack Developer)',
    },
    shortLabel: { en: 'Ambii · VAT & APIs', pl: 'Ambii · VAT i API' },
    subtitle: {
      en: 'Remote · 15 months · Financial turnover and VAT carousel analysis',
      pl: 'Praca zdalna · 15 miesięcy · Obroty finansowe i karuzele VAT',
    },
    summary: {
      en: 'Built web apps in a team to track financial turnover and spot VAT carousel loops with synchronized tables and graphs.',
      pl: 'Tworzyłem w zespole aplikacje webowe do analizy obrotów finansowych i wykrywania karuzel VAT z widokiem tabelarycznym oraz grafowym.',
    },
    story: {
      en: [
        'After finishing technical high school in May 2024, I returned to Ambii sp. z o.o. remotely for 15 months as a Fullstack Developer.',
        'Working with our development team and graphic designers, I built React UI components alongside Python (FastAPI, Pydantic, SQLAlchemy) REST APIs, database schemas, and architecture in Azure DevOps.',
      ],
      pl: [
        'Po ukończeniu technikum w maju 2024 r. wróciłem zdalnie do Ambii sp. z o.o. na 15 miesięcy jako Fullstack Developer.',
        'Razem z zespołem programistów i grafikiem tworzyliśmy systemy do śledzenia obrotów finansowych i karuzel VAT. Wdrażałem widoki w React, pisałem endpointy i logikę w Pythonie (FastAPI, Pydantic, SQLAlchemy) oraz projektowałem schematy baz i architekturę w Azure DevOps.',
      ],
    },
    highlights: {
      en: [
        'Tabular and graph views for inspecting financial turnover and VAT carousel loops.',
        'React UI components built from designs in collaboration with graphic designers.',
        'Python (FastAPI, Pydantic, SQLAlchemy) APIs, DB schemas, and task coordination in Azure DevOps.',
      ],
      pl: [
        'Widoki tabelaryczne i grafowe do analizy obrotów finansowych i wykrywania karuzel VAT.',
        'Komponenty UI w React tworzone we współpracy z grafikiem.',
        'Endpointy REST API w Pythonie (FastAPI, Pydantic, SQLAlchemy), schematy baz i architektura w Azure DevOps.',
      ],
    },
    stack: ['React', 'TypeScript', 'Python', 'FastAPI', 'Pydantic', 'SQLAlchemy', 'Azure DevOps', 'SQL'],
    skills: ['React', 'TypeScript', 'Python / FastAPI', 'SQL', 'Azure DevOps'],
    homeX: 0.87,
    homeY: 0.38,
    launchView: 'vat',
  },
  {
    id: 'ambii-2023-dev',
    code: { en: 'Work', pl: 'Praca' },
    category: 'commercial',
    weight: 2,
    yearStart: 2023,
    yearEnd: 2023,
    period: { en: 'Jul 2023 – Sep 2023', pl: '07.2023 – 09.2023' },
    title: {
      en: 'Ambii sp. z o.o. (Fullstack Developer)',
      pl: 'Ambii sp. z o.o. (Fullstack Developer)',
    },
    shortLabel: { en: 'Ambii · OSINT / URE', pl: 'Ambii · OSINT / URE' },
    subtitle: {
      en: 'Remote · 3-person team · Public registries (KRS, URE) & OSINT',
      pl: 'Praca zdalna · Zespół 3-os. · Rejestry publiczne (KRS, URE) i OSINT',
    },
    summary: {
      en: 'Developed background-check software for regulatory and law enforcement agencies in a 3-person team using KRS, URE, and OSINT sources.',
      pl: 'W 3-osobowym zespole rozwijałem oprogramowanie dla służb i instytucji regulacyjnych do weryfikacji podmiotów w rejestrach KRS, URE oraz źródłach OSINT.',
    },
    story: {
      en: [
        'After my spring internship, Ambii hired me in July 2023 as a Fullstack Developer.',
        'In a 3-person team using Azure DevOps, we built background-check software for regulatory and law enforcement agencies using KRS, URE, and OSINT sources, plus an app installer, data import/export utilities, and a company landing page.',
      ],
      pl: [
        'Po wiosennych praktykach wróciłem w lipcu 2023 r. do Ambii sp. z o.o. jako Fullstack Developer.',
        'W 3-osobowym zespole pracującym w Azure DevOps tworzyliśmy narzędzia dla służb i regulatorów korzystające z danych KRS, URE oraz OSINT, a także instalator aplikacji, import/eksport danych i stronę firmową.',
      ],
    },
    highlights: {
      en: [
        '3-person team coordinated via Azure DevOps building registry check tools (KRS, URE, OSINT).',
        'App installer, data import/export tools, and company landing page.',
      ],
      pl: [
        'Praca w 3-osobowym zespole (Azure DevOps) nad systemem weryfikacji z rejestrów KRS, URE i OSINT.',
        'Instalator aplikacji, narzędzia importu i eksportu danych oraz landing page firmy.',
      ],
    },
    stack: ['KRS / URE / OSINT', 'Data Import/Export', 'Installers', 'Landing Page', 'Azure DevOps'],
    skills: ['Azure DevOps'],
    homeX: 0.77,
    homeY: 0.2,
  },
  {
    id: 'ambii-2023-intern',
    code: { en: 'Intern', pl: 'Praktyki' },
    category: 'commercial',
    weight: 2,
    yearStart: 2023,
    yearEnd: 2023,
    period: { en: 'Feb 2023 – Mar 2023', pl: '02.2023 – 03.2023' },
    title: {
      en: 'Ambii sp. z o.o. (Software Dev Intern)',
      pl: 'Ambii sp. z o.o. (Praktyki zawodowe)',
    },
    shortLabel: { en: 'Ambii · KWP Gdańsk', pl: 'Ambii · KWP Gdańsk' },
    subtitle: {
      en: 'Remote · 3-person team · Police HQ camera viewer',
      pl: 'Praca zdalna · Zespół 3-os. · Aplikacja dla KWP w Gdańsku',
    },
    summary: {
      en: 'Worked in a 3-person team (Azure DevOps) on a sequential surveillance clip viewer for the Regional Police Headquarters in Gdańsk.',
      pl: 'W 3-osobowym zespole (Azure DevOps) tworzyłem aplikację do sekwencyjnego przeglądania nagrań z kamer dla KWP w Gdańsku.',
    },
    story: {
      en: [
        'I started at Ambii sp. z o.o. in February 2023 with a remote software development internship.',
        'In a 3-person team using Azure DevOps, we built a tool that played client-published surveillance footage sequentially ("clip after clip") to help officers at the Regional Police Headquarters in Gdańsk review recordings faster.',
      ],
      pl: [
        'W lutym 2023 r. zacząłem w Ambii sp. z o.o. zdalne praktyki programistyczne.',
        'W 3-osobowym zespole korzystającym z Azure DevOps pracowaliśmy nad aplikacją dla Komendy Wojewódzkiej Policji w Gdańsku, ułatwiającą sekwencyjne przeglądanie nagrań z kamer.',
      ],
    },
    highlights: {
      en: [
        'Clip-by-clip camera footage viewer for the Regional Police Headquarters in Gdańsk.',
        '3-person team coordinating tasks in Azure DevOps.',
      ],
      pl: [
        'Aplikacja dla KWP w Gdańsku do przeglądania nagrań z kamer w kolejności chronologicznej.',
        'Praca w 3-osobowym zespole z zadaniami w Azure DevOps.',
      ],
    },
    stack: ['Azure DevOps'],
    skills: ['Azure DevOps'],
    homeX: 0.6,
    homeY: 0.15,
  },
  {
    id: 'sanders-2021',
    code: { en: 'Intern', pl: 'Staż' },
    category: 'commercial',
    weight: 1,
    yearStart: 2021,
    yearEnd: 2021,
    period: { en: 'Aug 2021 – Sep 2021', pl: '08.2021 – 09.2021' },
    title: {
      en: 'Sanders Michał Szluga (Web Dev Intern)',
      pl: 'Sanders Michał Szluga (Staż zawodowy)',
    },
    shortLabel: { en: 'Sanders · Web', pl: 'Sanders · Web' },
    subtitle: {
      en: 'Wejherowo, Poland · 2-person team · WordPress & frontend',
      pl: 'Wejherowo · Zespół 2-os. · WordPress i frontend',
    },
    summary: {
      en: 'Built websites in a 2-person team using WordPress, HTML5, CSS3, and JavaScript, including a site for a hospitality company.',
      pl: 'Projektowanie i wdrażanie stron w 2-osobowym zespole (WordPress, HTML5, CSS3, JS), w tym strony dla firmy hotelarskiej.',
    },
    story: {
      en: [
        'During high school I completed a summer web development internship at Sanders Michał Szluga in Wejherowo.',
        'Working in a 2-person team, we built client websites with WordPress, HTML5, CSS3, and JavaScript, including a site for a hospitality business.',
      ],
      pl: [
        'W technikum odbyłem wakacyjny staż stacjonarny w firmie Sanders Michał Szluga w Wejherowie.',
        'W 2-osobowym zespole tworzyliśmy strony w WordPress, HTML5, CSS3 i JavaScripcie, m.in. witrynę dla branży hotelarskiej.',
      ],
    },
    highlights: {
      en: [
        'Websites built in a 2-person team using WordPress, HTML5, CSS3, and JavaScript.',
        'Client site delivered for a hospitality business.',
      ],
      pl: [
        'Strony w WordPress, HTML5, CSS3 i JavaScripcie tworzone w 2-osobowym zespole.',
        'Wdrożenie strony dla klienta z branży hotelarskiej.',
      ],
    },
    stack: ['WordPress', 'HTML5', 'CSS3', 'JavaScript'],
    skills: ['JavaScript'],
    homeX: 0.46,
    homeY: 0.25,
  },
  {
    id: 'proj-gol',
    code: { en: 'Project', pl: 'Projekt' },
    category: 'project',
    weight: 3,
    yearStart: 2026,
    yearEnd: 2026,
    period: { en: 'Apr 2026', pl: '04.2026' },
    title: {
      en: 'Multi-Topology Game of Life',
      pl: 'Wielotopologiczna Gra w Życie',
    },
    shortLabel: { en: 'Game of Life · WPF', pl: 'Gra w Życie · WPF' },
    subtitle: {
      en: 'University lab · C# / WPF MVVM + two-layer DrawingVisual (1000×1000+)',
      pl: 'Projekt ze studiów · C# / WPF MVVM i dwuwarstwowy DrawingVisual',
    },
    summary: {
      en: 'C# / WPF university simulator tested past 1000×1000 cells on Linux via VM, with Square/Hex/Triangle grids, Immigration/QuadLife rules, JSON save, and PNG export.',
      pl: 'Projekt laboratoryjny na studia w C# / WPF obsługujący siatki 1000×1000+ (Linux przez VM) z topologiami kwadratową, hex i trójkątną, trybami Immigration/QuadLife, zapisem JSON i eksportem PNG.',
    },
    story: {
      en: [
        'For a university lab assignment I built Conway’s Game of Life in C# / WPF with MVVM (Models, ViewModels, Views, Helpers).',
        'Standard WPF controls slowed down on large grids, so I separated static grid lines from live cells via two-layer DrawingVisual rendering to keep 1,000,000+ cells smooth. A browser port runs live in the Game of Life tab.',
      ],
      pl: [
        'Na laboratorium na studiach napisałem automat komórkowy Gra w Życie w C# / WPF z architekturą MVVM (Models, ViewModels, Views, Helpers).',
        'Zwykłe kontrolki zwalniały przy dużych planszach, więc rozdzieliłem warstwę siatki od aktywnych komórek przez dwuwarstwowy DrawingVisual. Siatki ponad 1000×1000 działają płynnie nawet na Linuksie przez VM, a wersję webową możesz przetestować w zakładce Gra w Życie.',
      ],
    },
    highlights: {
      en: [
        'MVVM layout across Models/, ViewModels/, Views/, and Helpers/.',
        'Two-layer DrawingVisual rendering tested beyond 1000×1000 cells on Linux via VM.',
        'Square, Hex, and Triangle grids, custom B/S rules, Immigration, QuadLife, JSON save, and PNG export.',
      ],
      pl: [
        'Podział MVVM między Models, ViewModels, Views i Helpers.',
        'Dwuwarstwowy DrawingVisual obsługujący siatki 1000×1000+ na Linuksie przez VM.',
        'Topologie kwadratowa, hex i trójkątna, własne reguły B/S, Immigration / QuadLife, zapis JSON i eksport PNG.',
      ],
    },
    stack: ['C#', '.NET', 'WPF', 'MVVM', 'DrawingVisual', 'JSON', 'PNG'],
    skills: ['C# / WPF'],
    homeX: 0.19,
    homeY: 0.5,
    repoUrl: 'https://github.com/n-kodem/GameOfLife',
    launchView: 'life',
  },
  {
    id: 'proj-melodia',
    code: { en: 'Project', pl: 'Projekt' },
    category: 'project',
    weight: 2,
    yearStart: 2023,
    yearEnd: 2024,
    period: { en: '2023 – 2024', pl: '2023 – 2024' },
    title: {
      en: 'Jaka to Melodia (Spotify Quiz Host)',
      pl: 'Jaka to Melodia (Spotify API)',
    },
    shortLabel: { en: 'Jaka to Melodia', pl: 'Jaka to Melodia' },
    subtitle: {
      en: 'Personal project · JavaScript + Spotify Web API & Web Playback SDK',
      pl: 'Projekt własny · JS + Spotify Web API i Web Playback SDK (3s / 6s / 9s)',
    },
    summary: {
      en: 'Web quiz host using Spotify OAuth, Web API, and Web Playback SDK to shuffle unplayed tracks from a configured playlist and play 3s, 6s, 9s, or full clips.',
      pl: 'Aplikacja webowa dla prowadzącego quiz muzyczny: przez OAuth, Spotify Web API i Web Playback SDK losuje utwory ze skonfigurowanej playlisty bez powtórek i odtwarza wycinki 3s, 6s, 9s lub całość.',
    },
    story: {
      en: [
        'I built Jaka to Melodia to automate quiz rounds from a configured Spotify playlist instead of timing tracks manually.',
        'It tracks already-played songs and cues 3s, 6s, 9s, or full playback through the Spotify Web Playback SDK.',
      ],
      pl: [
        'Jaka to Melodia napisałem jako własny projekt webowy, żeby zautomatyzować losowanie utworów ze skonfigurowanej playlisty Spotify i odtwarzanie dokładnych fragmentów.',
        'Aplikacja pilnuje historii wylosowanych piosenek i steruje odtwarzaczem przez Spotify Web Playback SDK (start, 3s, 6s, 9s, pauza i stop).',
      ],
    },
    highlights: {
      en: [
        'Spotify OAuth flow reading tracks from a configured playlist without repeats.',
        'Timed 3s, 6s, 9s, and full-track playback via Web Playback SDK.',
      ],
      pl: [
        'Autoryzacja OAuth, pobieranie utworów ze wskazanej playlisty Spotify i historia bez powtórek.',
        'Wycinki 3s, 6s, 9s i pełny odsłuch przez Spotify Web Playback SDK.',
      ],
    },
    stack: ['JavaScript', 'Spotify Web API', 'Web Playback SDK', 'HTML5', 'CSS3'],
    skills: ['JavaScript'],
    homeX: 0.17,
    homeY: 0.71,
    repoUrl: 'https://github.com/n-kodem/JakaToMelodia',
  },
  {
    id: 'proj-ure',
    code: { en: 'School', pl: 'Technikum' },
    category: 'project',
    weight: 2,
    yearStart: 2023,
    yearEnd: 2024,
    period: { en: '2023 – 2024', pl: '2023 – 2024' },
    title: {
      en: 'URE Energy Registry Database',
      pl: 'Baza danych URE i skrypt ETL',
    },
    shortLabel: { en: 'URE · School SQL', pl: 'URE · Baza SQL' },
    subtitle: {
      en: 'Technical school coursework · MySQL schema + Python JSON-to-CSV script',
      pl: 'Projekt z technikum · Schemat MySQL, ERD i skrypt Pythona',
    },
    summary: {
      en: 'Technical high school database project modeling api.ure.gov.pl feeds in MySQL (procedures, triggers, views, functions, events) with a Python requests + pandas CSV exporter.',
      pl: 'Projekt bazodanowy z technikum: schemat relacyjny w MySQL i dbdiagram.io (procedury, triggery, widoki, funkcje, eventy) oraz skrypt Pythona eksportujący JSON z api.ure.gov.pl do CSV.',
    },
    story: {
      en: [
        'Created as a database assignment in technical high school (2023–2024) to practice relational modeling and MySQL routines on public registry data.',
        'The Python script (ure.py) pulls JSON from api.ure.gov.pl using requests and pandas and exports pipe-delimited CSV files matching the SQL schema.',
      ],
      pl: [
        'Projekt na zajęcia z baz danych w technikum (2023–2024), służący do przećwiczenia relacyjnego modelowania oraz pisania procedur i triggerów na rejestrach publicznych.',
        'Skrypt ure.py pobiera pliki JSON z api.ure.gov.pl (requests + pandas) i zapisuje CSV pod tabele zdefiniowane w skryptach SQL oraz diagramie ERD.',
      ],
    },
    highlights: {
      en: [
        'School MySQL database modeling URE concession, withdrawn, promise, and proceeding tables.',
        'Server-side routines split into procedury.sql, triggery.sql, widoki.sql, funkcje.sql, and event.sql.',
        'Python script (ure.py) reading api.ure.gov.pl JSON via requests + pandas to pipe-delimited CSV.',
      ],
      pl: [
        'Szkolna baza MySQL dla koncesji paliwowych, promes, postępowań i decyzji cofniętych (ERD w dbdiagram.io).',
        'Logika serwerowa rozbita na procedury.sql, triggery.sql, widoki.sql, funkcje.sql i event.sql.',
        'Skrypt ure.py pobierający JSON z api.ure.gov.pl (requests + pandas) do CSV.',
      ],
    },
    stack: ['SQL', 'MySQL', 'Python', 'pandas', 'Stored Procedures', 'Triggers', 'ERD'],
    skills: ['SQL', 'Python / FastAPI'],
    homeX: 0.26,
    homeY: 0.81,
    repoUrl: 'https://github.com/n-kodem/ure-database-project',
    externalUrl: 'https://dbdiagram.io/d/Urzad_Regulacji_Energetyki-6563bca53be1495787c3de42',
    externalLabel: { en: 'ERD Schema', pl: 'Diagram ERD' },
  },
  {
    id: 'proj-edziennik',
    code: { en: 'Archive', pl: 'Archiwum' },
    category: 'project',
    weight: 1,
    yearStart: 2021,
    yearEnd: 2021,
    period: { en: '2021', pl: '2021' },
    title: {
      en: 'Gdynia E-Dziennik GPA Calculator',
      pl: 'Kalkulator średniej do starego e-dziennika w Gdyni',
    },
    shortLabel: { en: 'E-Dziennik (2021)', pl: 'E-Dziennik (2021)' },
    subtitle: {
      en: 'Archival 2021 extension · Pure Vanilla JS for the ~2019 portal layout',
      pl: 'Archiwalne rozszerzenie z 2021 r. · czysty JS pod stary e-dziennik (~2019)',
    },
    summary: {
      en: 'Archival Manifest V2 browser extension written in Vanilla JavaScript (content.js) calculating weighted grade averages in Gdynia’s old ~2019 gradebook.',
      pl: 'Archiwalny dodatek Chrome (Manifest V2) napisany w samym JavaScripcie (content.js), liczący średnią ważoną w starym gdyńskim e-dzienniku z ok. 2019 r.',
    },
    story: {
      en: [
        'One of my early 2021 high-school repositories written in Vanilla JavaScript (Manifest V2).',
        'It is now archival because it targeted the table DOM of the older Gdynia e-dziennik portal used around 2019.',
      ],
      pl: [
        'Jedno z moich wczesnych repozytoriów z 2021 r., napisane w samym JS (Manifest V2).',
        'Dziś ma status archiwalny, bo opierało się na strukturze tabel starego gdyńskiego e-dziennika z ok. 2019 r.',
      ],
    },
    highlights: {
      en: [
        'Plain Vanilla JavaScript parser (content.js) with Manifest V2 (manifest.json).',
        'Reads .dataRow cells, calculates weighted mean, and appends a summary row to #gridTable (~2019 UI).',
      ],
      pl: [
        'Skrypt w samym JS (content.js) podpinany przez Manifest V2 (manifest.json).',
        'Odczytywał oceny i wagi z komórek .dataRow i dopisywał średnią do tabeli #gridTable.',
      ],
    },
    stack: ['JavaScript (Vanilla)', 'Chrome Extensions (Manifest V2)', 'DOM'],
    skills: ['JavaScript'],
    homeX: 0.15,
    homeY: 0.35,
    repoUrl: 'https://github.com/n-kodem/Gdynski_edziennik-kalkulator-sredniej',
  },
  {
    id: 'proj-school-suite',
    code: { en: 'School', pl: 'Szkolne' },
    category: 'project',
    weight: 1,
    yearStart: 2021,
    yearEnd: 2023,
    period: { en: '2021 – 2023', pl: '2021 – 2023' },
    title: {
      en: 'CitiesTravelling, EnergyCollector & Biblioteka',
      pl: 'CitiesTravelling, EnergyCollector i Biblioteka',
    },
    shortLabel: { en: 'Kotlin & MSSQL', pl: 'Kotlin i MSSQL' },
    subtitle: {
      en: 'School & coursework apps · Kotlin (Android) and C# WPF + MSSQL',
      pl: 'Projekty szkolne i zaliczeniowe · Kotlin (Android) oraz C# WPF + MS SQL',
    },
    summary: {
      en: 'Three school repositories: 8-city shortest-path finder (Kotlin), a step-counting mini-game built for pedagogy students’ coursework (Kotlin), and a WPF + MSSQL library system.',
      pl: 'Trzy projekty z okresu technikum: najkrótsza trasa przez 8 miast (Kotlin), gra z krokomierzem zrobiona na zaliczenie dla studentów pedagogiki (Kotlin) i aplikacja biblioteczna WPF + MS SQL.',
    },
    story: {
      en: [
        'In technical high school I wrote both native Android apps in Kotlin and desktop tools in C# with SQL Server.',
        'These include graph routing across 8 editable cities (CitiesTravelling), a step-counting coursework game for pedagogy students (EnergyCollector), and the Biblioteka desktop manager.',
      ],
      pl: [
        'W technikum łączyłem pisanie na Androida w Kotlinie z aplikacjami desktopowymi w C# i bazą MS SQL Server.',
        'Powstały wtedy CitiesTravelling (wyznaczanie trasy przez 8 miast), EnergyCollector (gra z krokomierzem na projekt studentów pedagogiki) i aplikacja biblioteczna Biblioteka.',
      ],
    },
    highlights: {
      en: [
        'CitiesTravelling (Kotlin/Android): shortest-route calculation across 8 editable cities.',
        'EnergyCollector (Kotlin/Android): step counter unlocking mini-games for pedagogy students’ coursework.',
        'Biblioteka (C# WPF + MSSQL): Material Design school library manager.',
      ],
      pl: [
        'CitiesTravelling (Kotlin/Android): optymalna ścieżka przez 8 edytowalnych miast na grafie.',
        'EnergyCollector (Kotlin/Android): gra z krokomierzem wykonana na zaliczenie dla studentów pedagogiki.',
        'Biblioteka (C# WPF + MSSQL): szkolny system biblioteczny w Material Design.',
      ],
    },
    stack: ['Kotlin', 'Android', 'C#', 'WPF', 'MSSQL', 'Graph Algorithms'],
    skills: ['Kotlin', 'C# / WPF', 'SQL'],
    homeX: 0.44,
    homeY: 0.85,
    repoUrl: 'https://github.com/n-kodem/CitiesTravelling',
    externalUrl: 'https://github.com/n-kodem/Biblioteka',
    externalLabel: { en: 'Biblioteka Repo', pl: 'Repo Biblioteka' },
  },
  {
    id: 'edu-wsb',
    code: { en: 'Studies', pl: 'Studia' },
    category: 'education',
    weight: 2,
    yearStart: 2025,
    yearEnd: 2026,
    period: { en: '2025 – Present · 4th sem.', pl: '2025 – obecnie · 4. sem.' },
    title: {
      en: 'WSB Merito University in Gdańsk · B.Eng. Computer Science',
      pl: 'Uniwersytet WSB Merito w Gdańsku · Informatyka inż.',
    },
    shortLabel: { en: 'WSB Merito · 4th sem.', pl: 'WSB Merito · 4. sem.' },
    subtitle: {
      en: 'Gdańsk, Poland · Part-time B.Eng.',
      pl: 'Gdańsk · Studia inżynierskie zaoczne',
    },
    summary: {
      en: 'Part-time B.Eng. in Computer Science (4th semester), covering software engineering, desktop/OOP labs, databases, and Linux.',
      pl: 'Zaoczne studia inżynierskie na kierunku Informatyka (4. semestr): inżynieria oprogramowania, laboratoria OOP/.NET, bazy danych i Linux.',
    },
    story: {
      en: [
        'Studying part-time on weekends leaves weekdays open for full-time university courses and summer internships.',
      ],
      pl: [
        'Studia weekendowe pozwalają mi łączyć przedmioty inżynierskie z drugim kierunkiem i pełną dyspozycyjnością w tygodniu w wakacje.',
      ],
    },
    highlights: {
      en: ['Currently in the 4th semester of B.Eng. Computer Science.', 'Weekend schedule leaves weekdays free for internships or junior roles.'],
      pl: ['Obecnie 4. semestr studiów inżynierskich.', 'Zjazdy weekendowe dają dyspozycyjność w tygodniu pod staż lub pracę.'],
    },
    stack: ['C# / WPF', 'Java', 'SQL', 'Software Engineering', 'Linux'],
    skills: ['C# / WPF', 'SQL'],
    homeX: 0.74,
    homeY: 0.67,
  },
  {
    id: 'edu-ug',
    code: { en: 'Studies', pl: 'Studia' },
    category: 'education',
    weight: 2,
    yearStart: 2025,
    yearEnd: 2026,
    period: { en: '2025 – Present · 3rd sem.', pl: '2025 – obecnie · 3. sem.' },
    title: {
      en: 'University of Gdańsk · B.Sc. Informatics & Econometrics',
      pl: 'Uniwersytet Gdański · Informatyka i Ekonometria',
    },
    shortLabel: { en: 'UG · 3rd sem.', pl: 'UG · 3. sem.' },
    subtitle: {
      en: 'Sopot, Poland · Full-time B.Sc.',
      pl: 'Sopot · Studia licencjackie stacjonarne',
    },
    summary: {
      en: 'Full-time B.Sc. in Informatics and Econometrics (3rd semester) combining data analysis, quantitative modeling, databases, and web systems.',
      pl: 'Stacjonarne studia licencjackie z Informatyki i Ekonometrii (3. semestr): analiza danych, modelowanie ilościowe, bazy danych i technologie webowe.',
    },
    story: {
      en: [
        'Alongside B.Eng. Computer Science, this degree focuses on statistics, econometrics, and data analysis.',
      ],
      pl: [
        'Równolegle ze studiami inżynierskimi kierunek skupia się na statystyce, ekonometrii i analizie danych ekonomicznych.',
      ],
    },
    highlights: {
      en: ['Currently in the 3rd semester at the Faculty of Management in Sopot.', 'Connects statistical analysis and databases with web engineering.'],
      pl: ['Obecnie 3. semestr na Wydziale Zarządzania w Sopocie.', 'Połączenie analizy ilościowej, baz danych i technologii webowych.'],
    },
    stack: ['Econometrics', 'Data Analysis', 'SQL', 'Web Systems'],
    skills: ['SQL'],
    homeX: 0.88,
    homeY: 0.57,
  },
  {
    id: 'edu-tech',
    code: { en: 'High School', pl: 'Szkoła' },
    category: 'education',
    weight: 2,
    yearStart: 2019,
    yearEnd: 2024,
    period: { en: '2019 – 2024', pl: '2019 – 2024' },
    title: {
      en: 'Electronic Technical High School No. 1',
      pl: 'Technikum Elektroniczne Nr 1 w Gdyni',
    },
    shortLabel: { en: 'Gdynia Tech · 98%', pl: 'Technikum · 98%' },
    subtitle: {
      en: 'Gdynia, Poland · Programming Technician (98%) · INF.03: 99%, INF.04: 96%',
      pl: 'Gdynia · Technik Programista (98%) · INF.03: 99%, INF.04: 96%',
    },
    summary: {
      en: 'Graduated as Programming Technician (351406) with a 98% final exam score: INF.03 Web & Databases 99% (2022) and INF.04 App Design & Testing 96% (2023).',
      pl: 'Dyplom Technika Programisty (351406) z wynikiem 98%: INF.03 (Strony i bazy danych) 99% oraz INF.04 (Projektowanie i testowanie aplikacji) 96%.',
    },
    story: {
      en: [
        'Completed five years at Electronic Technical High School No. 1 in Gdynia, finishing with 98% overall across state programming qualifications.',
      ],
      pl: [
        'Ukończyłem 5-letnie Technikum Elektroniczne Nr 1 w Gdyni z wynikiem 98% na dyplomie zawodowym.',
      ],
    },
    highlights: {
      en: ['Programming Technician (351406), EQF Level 5, 98% overall (May 2024).', 'INF.03: 99% (Aug 2022) · INF.04: 96% (Aug 2023).'],
      pl: ['Technik Programista (351406), poziom PRK V, wynik 98% (maj 2024).', 'INF.03: 99% (08.2022) · INF.04: 96% (08.2023).'],
    },
    stack: ['HTML5', 'CSS3', 'JavaScript', 'PHP', 'C#', 'Kotlin', 'MySQL', 'MSSQL'],
    skills: ['JavaScript', 'SQL', 'C# / WPF', 'Kotlin'],
    homeX: 0.61,
    homeY: 0.85,
  },
  {
    id: 'cert-training',
    code: { en: 'Courses', pl: 'Kursy' },
    category: 'education',
    weight: 1,
    yearStart: 2021,
    yearEnd: 2026,
    period: { en: '2021 · 2022 · 2026', pl: '2021 · 2022 · 2026' },
    title: {
      en: 'Courses & HackNation 2026',
      pl: 'Szkolenia i HackNation 2026',
    },
    shortLabel: { en: 'MongoDB & HackNation', pl: 'MongoDB i HackNation' },
    subtitle: {
      en: 'NobleProg MongoDB (30h) · UMG CSS · HackNation 2026',
      pl: 'NobleProg MongoDB (30h) · UMG CSS · HackNation 2026',
    },
    summary: {
      en: 'NobleProg Non-relational Databases (MongoDB, 30h, 2022), Gdynia Maritime University CSS Animations (2021), and HackNation 2026 participant.',
      pl: 'Kurs NobleProg „Nierelacyjne bazy danych (Mongo)” (30h, 2022), kurs CSS na Uniwersytecie Morskim w Gdyni (2021) i udział w HackNation 2026.',
    },
    story: {
      en: [
        'Completed 30-hour MongoDB training at NobleProg, CSS Animations under Zdolni z Pomorza at UMG, and participated in HackNation 2026.',
      ],
      pl: [
        'Ukończyłem 30-godzinny kurs MongoDB w NobleProg, zajęcia z animacji CSS w programie Zdolni z Pomorza na UMG i wziąłem udział w HackNation 2026.',
      ],
    },
    highlights: {
      en: [
        'NobleProg Polska: Non-relational Databases (MongoDB), 30 hours / 5 days (Nov–Dec 2022).',
        'Gdynia Maritime University (Zdolni z Pomorza): CSS Animations and Transformations (Apr–May 2021).',
        'HackNation 2026 participant.',
      ],
      pl: [
        'NobleProg Polska: Nierelacyjne bazy danych (Mongo), 30 godz. / 5 dni (11–12.2022).',
        'Uniwersytet Morski w Gdyni (Zdolni z Pomorza): CSS od podstaw do animacji i transformacji (04–05.2021).',
        'HackNation 2026 (uczestnik).',
      ],
    },
    stack: ['MongoDB', 'CSS3', 'HackNation 2026'],
    skills: ['SQL'],
    homeX: 0.85,
    homeY: 0.76,
  },
  {
    id: 'contact-node',
    code: { en: 'Contact', pl: 'Kontakt' },
    category: 'dispatch',
    weight: 1,
    yearStart: 2026,
    yearEnd: 2026,
    period: { en: 'Summer 2026', pl: 'Lato 2026' },
    title: {
      en: 'Contact & CV',
      pl: 'Kontakt i CV',
    },
    shortLabel: { en: 'Email & CVs', pl: 'E-mail i CV' },
    subtitle: {
      en: 'Rumia, Poland (Tri-City / Remote)',
      pl: 'Rumia (Trójmiasto / Zdalnie)',
    },
    summary: {
      en: 'Email, GitHub, and one-page PDF resumes in English and Polish.',
      pl: 'E-mail, GitHub oraz jednostronicowe CV w PDF (PL i EN).',
    },
    story: {
      en: [
        'Based in Rumia (Tri-City), available on-site across Gdańsk, Gdynia, and Sopot or remotely.',
      ],
      pl: [
        'Mieszkam w Rumi, jestem dostępny stacjonarnie w Trójmieście lub zdalnie.',
      ],
    },
    highlights: {
      en: [
        'Email: n.reszkax@gmail.com',
        'GitHub: https://github.com/n-kodem · Site: https://n-kodem.github.io',
        'English C1 · Polish Native · Category B Driving License',
      ],
      pl: [
        'E-mail: n.reszkax@gmail.com',
        'GitHub: https://github.com/n-kodem · Strona: https://n-kodem.github.io',
        'Angielski C1 · Polski ojczysty · Prawo jazdy kat. B',
      ],
    },
    stack: ['React', 'TypeScript', 'Python', 'FastAPI', 'SQL', 'Git', 'Docker'],
    skills: ['React', 'TypeScript', 'Python / FastAPI'],
    homeX: 0.16,
    homeY: 0.19,
    repoUrl: 'https://github.com/n-kodem',
    launchView: 'dossier',
  },
];

export const GRAPH_EDGES: GraphEdge[] = [
  { id: 'e-subj-ambii24', from: 'subject', to: 'ambii-2024', relation: { en: 'React + FastAPI', pl: 'React + FastAPI' } },
  { id: 'e-subj-ambii23d', from: 'subject', to: 'ambii-2023-dev', relation: { en: '3-person team', pl: 'Zespół 3-os.' } },
  { id: 'e-subj-gol', from: 'subject', to: 'proj-gol', relation: { en: 'WPF / DrawingVisual', pl: 'WPF / DrawingVisual' } },
  { id: 'e-subj-wsb', from: 'subject', to: 'edu-wsb', relation: { en: '4th semester', pl: '4. semestr' } },
  { id: 'e-subj-ug', from: 'subject', to: 'edu-ug', relation: { en: '3rd semester', pl: '3. semestr' } },
  { id: 'e-subj-tech', from: 'subject', to: 'edu-tech', relation: { en: '98% Diploma', pl: 'Dyplom 98%' } },
  { id: 'e-subj-contact', from: 'subject', to: 'contact-node', relation: { en: 'Contact / CV', pl: 'Kontakt / CV' } },
  { id: 'e-sanders-intern', from: 'sanders-2021', to: 'ambii-2023-intern', relation: { en: 'Next role', pl: 'Kolejny krok' } },
  { id: 'e-intern-dev', from: 'ambii-2023-intern', to: 'ambii-2023-dev', relation: { en: 'Rehired', pl: 'Powrót do firmy' } },
  { id: 'e-dev-24', from: 'ambii-2023-dev', to: 'ambii-2024', relation: { en: 'Expanded scope', pl: 'Rozwój w zespole' } },
  { id: 'e-tech-ure', from: 'edu-tech', to: 'proj-ure', relation: { en: 'Coursework', pl: 'Projekt szkolny' } },
  { id: 'e-tech-edz', from: 'edu-tech', to: 'proj-edziennik', relation: { en: '2021 archive', pl: 'Archiwum 2021' } },
  { id: 'e-tech-suite', from: 'edu-tech', to: 'proj-school-suite', relation: { en: 'School builds', pl: 'Projekty szkolne' } },
  { id: 'e-tech-certs', from: 'edu-tech', to: 'cert-training', relation: { en: 'Courses', pl: 'Szkolenia' } },
  { id: 'e-wsb-gol', from: 'edu-wsb', to: 'proj-gol', relation: { en: 'Uni lab', pl: 'Laboratorium' } },
  { id: 'e-ug-ambii24', from: 'edu-ug', to: 'ambii-2024', relation: { en: 'Data analysis', pl: 'Analiza danych' } },
  { id: 'e-subj-melodia', from: 'subject', to: 'proj-melodia', relation: { en: 'Personal project', pl: 'Projekt własny' } },
];

export const TOOLBOX_GROUPS: ToolboxGroup[] = [
  {
    id: 'backend',
    area: { en: 'Backend & APIs', pl: 'Backend i API' },
    entries: {
      en: 'Python · FastAPI · Pydantic · SQLAlchemy · REST API design · C# (.NET) · Node.js · PHP',
      pl: 'Python · FastAPI · Pydantic · SQLAlchemy · projektowanie REST API · C# (.NET) · Node.js · PHP',
    },
  },
  {
    id: 'frontend',
    area: { en: 'Frontend & Web', pl: 'Frontend i Web' },
    entries: {
      en: 'React · TypeScript · JavaScript (ES6+) · HTML5 · CSS3 · Bootstrap · Chrome Extensions API',
      pl: 'React · TypeScript · JavaScript (ES6+) · HTML5 · CSS3 · Bootstrap · rozszerzenia Chrome',
    },
  },
  {
    id: 'data',
    area: { en: 'Databases & Modeling', pl: 'Bazy danych i modelowanie' },
    entries: {
      en: 'PostgreSQL · MySQL · Microsoft SQL Server · SQLite · MongoDB · Schema Design · Procedures & Triggers',
      pl: 'PostgreSQL · MySQL · Microsoft SQL Server · SQLite · MongoDB · schematy · procedury i triggery',
    },
  },
  {
    id: 'systems',
    area: { en: 'Desktop, Mobile & DevOps', pl: 'Desktop, Mobile i DevOps' },
    entries: {
      en: 'WPF (MVVM / DrawingVisual) · Kotlin (Android) · Java · C++ · Git · Azure DevOps · Docker · Linux · Windows Server',
      pl: 'WPF (MVVM / DrawingVisual) · Kotlin (Android) · Java · C++ · Git · Azure DevOps · Docker · Linux · Windows Server',
    },
  },
  {
    id: 'human',
    area: { en: 'Languages & Workflow', pl: 'Języki i narzędzia' },
    entries: {
      en: 'Polish (Native) · English (C1) · AI-assisted development tools · Driving License (Cat. B)',
      pl: 'Polski (ojczysty) · Angielski (C1) · Narzędzia AI w pracy deweloperskiej · Prawo jazdy kat. B',
    },
  },
];

export const PORTFOLIO_RECORDS = GRAPH_ENTITIES.filter(
  (e) => e.id !== 'subject' && e.id !== 'contact-node'
);

export function countCategoryRecords(cat: CategoryLens): number {
  if (cat === 'all') return PORTFOLIO_RECORDS.length;
  return PORTFOLIO_RECORDS.filter((e) => e.category === cat).length;
}

export interface WorkbenchCopy {
  bar: {
    availability: string;
    tabs: Array<{ id: WorkspaceView; label: string; shortcut: string }>;
    tabsAriaLabel: string;
    paletteBtn: string;
    themeToDark: string;
    themeToLight: string;
    langLabel: string;
    cvShort: string;
    cvHref: string;
    cvFilename: string;
    altCvHref: string;
    altCvFilename: string;
    altCvLabel: string;
    githubLabel: string;
  };
  hero: {
    displayTitle: string;
    thesis: string;
    proofLine: string;
    profileBtn: string;
    interactHint: string;
  };
  lenses: {
    ariaLabel: string;
    categories: Record<CategoryLens, string>;
    legendWork: string;
    legendProject: string;
    legendStudy: string;
    resetLabel: string;
    announcedPrefix: string;
  };
  graphHud: {
    canvasAria: string;
    keyboardHint: string;
    scatter: string;
    fit: string;
    zoomInAria: string;
    zoomOutAria: string;
  };
  inspector: {
    connectedHeading: string;
    highlightsHeading: string;
    openVatLab: string;
    openLifeLab: string;
    openRepo: string;
    heroCtaPrimary: string;
    heroCtaSecondary: string;
    heroCopyEmail: string;
    facts: Array<{ label: string; value: string }>;
    backToSubject: string;
    closeDrawerAria: string;
    labContextBtn: string;
  };
  table: {
    title: string;
    caption: string;
    summaryLead: string;
    skillsLabel: string;
    cols: {
      code: string;
      name: string;
      period: string;
      stack: string;
    };
    toolboxHeading: string;
    contactHeading: string;
    cvEnLabel: string;
    cvPlLabel: string;
    emptyNotice: string;
    footerSignature: string;
  };
  palette: {
    title: string;
    placeholder: string;
    empty: string;
    viewsGroup: string;
    actionsGroup: string;
    entitiesGroup: string;
    closeAria: string;
  };
  contact: {
    emailLabel: string;
    emailValue: string;
    githubLabel: string;
    githubHandle: string;
    githubUrl: string;
    locationLabel: string;
    locationValue: string;
    copySuccess: string;
    copyFailure: string;
    copyEmailAria: string;
  };
}

export const WORKBENCH_COPY: Record<Locale, WorkbenchCopy> = {
  en: {
    bar: {
      availability: 'Summer Internship · Junior',
      tabs: [
        { id: 'graph', label: 'About Me', shortcut: 'Alt+1' },
        { id: 'vat', label: 'VAT Sim', shortcut: 'Alt+2' },
        { id: 'life', label: 'Game of Life', shortcut: 'Alt+3' },
        { id: 'dossier', label: 'CV & Projects', shortcut: 'Alt+4' },
      ],
      tabsAriaLabel: 'Site sections',
      paletteBtn: 'Search',
      themeToDark: 'Switch to dark theme',
      themeToLight: 'Switch to light theme',
      langLabel: 'Switch language',
      cvShort: 'CV (EN)',
      cvHref: './cv/Nikodem_Reszka_CV_EN.pdf',
      cvFilename: 'Nikodem_Reszka_CV_EN.pdf',
      altCvHref: './cv/Nikodem_Reszka_CV_PL.pdf',
      altCvFilename: 'Nikodem_Reszka_CV_PL.pdf',
      altCvLabel: 'CV (PL)',
      githubLabel: 'GitHub',
    },
    hero: {
      displayTitle: 'Nikodem Reszka',
      thesis:
        'Fullstack engineer building financial graph systems, FastAPI backends & spatial simulations.',
      proofLine: '1.5+ yrs in commercial teams (Ambii) · WSB Merito & UG · Tri-City / Remote',
      profileBtn: 'Profile & Bio',
      interactHint: 'Select a node to inspect · Drag or pinch to explore',
    },
    lenses: {
      ariaLabel: 'Filter topology by category',
      categories: {
        all: 'All',
        commercial: 'Work',
        project: 'Projects',
        education: 'Studies',
      },
      legendWork: 'Orb: Work',
      legendProject: 'Hex: Projects',
      legendStudy: 'Diamond: Studies',
      resetLabel: 'Reset filters',
      announcedPrefix: 'Visible items:',
    },
    graphHud: {
      canvasAria: 'Interactive topology of experience, studies, and projects',
      keyboardHint: 'Nodes reachable by Tab or arrow keys',
      scatter: 'Rearrange',
      fit: 'Reset view',
      zoomInAria: 'Zoom in',
      zoomOutAria: 'Zoom out',
    },
    inspector: {
      connectedHeading: 'Related',
      highlightsHeading: 'Key points',
      openVatLab: 'Open VAT simulator',
      openLifeLab: 'Open Game of Life',
      openRepo: 'GitHub Repo',
      heroCtaPrimary: 'Download CV (EN)',
      heroCtaSecondary: 'CV (PL)',
      heroCopyEmail: 'Copy Email',
      facts: [
        { label: 'Team experience', value: '1.5+ yrs @ Ambii sp. z o.o.' },
        { label: 'Degrees in progress', value: 'WSB Merito 4th · UG 3rd sem.' },
        { label: 'Vocational exam', value: '98% (INF.03: 99%, INF.04: 96%)' },
        { label: 'Languages & license', value: 'English C1 · Cat. B' },
      ],
      backToSubject: 'Profile overview',
      closeDrawerAria: 'Close details',
      labContextBtn: 'Project notes',
    },
    table: {
      title: 'CV & Projects',
      caption: 'Experience, projects, education, and courses',
      summaryLead:
        'Verified timeline of commercial teams, university coursework, and repositories. Select a row to expand full notes.',
      skillsLabel: 'Technology filter',
      cols: {
        code: 'Type',
        name: 'Role / Project',
        period: 'Period',
        stack: 'Technologies',
      },
      toolboxHeading: 'Technical stack',
      contactHeading: 'Contact & CV',
      cvEnLabel: 'CV (English PDF)',
      cvPlLabel: 'CV (Polish PDF)',
      emptyNotice: 'No items match these filters.',
      footerSignature: 'Nikodem Reszka · Rumia, Poland',
    },
    palette: {
      title: 'Search',
      placeholder: 'Search Ambii, FastAPI, Game of Life, WSB...',
      empty: 'No results.',
      viewsGroup: 'Views',
      actionsGroup: 'Actions',
      entitiesGroup: 'Experience & Projects',
      closeAria: 'Close search',
    },
    contact: {
      emailLabel: 'Email',
      emailValue: 'n.reszkax@gmail.com',
      githubLabel: 'GitHub',
      githubHandle: 'github.com/n-kodem',
      githubUrl: 'https://github.com/n-kodem',
      locationLabel: 'Location',
      locationValue: 'Rumia, Poland (Tri-City / Remote)',
      copySuccess: 'Copied',
      copyFailure: 'Copy failed',
      copyEmailAria: 'Copy email n.reszkax@gmail.com',
    },
  },
  pl: {
    bar: {
      availability: 'Staż wakacyjny · Junior',
      tabs: [
        { id: 'graph', label: 'O mnie', shortcut: 'Alt+1' },
        { id: 'vat', label: 'Symulator VAT', shortcut: 'Alt+2' },
        { id: 'life', label: 'Gra w Życie', shortcut: 'Alt+3' },
        { id: 'dossier', label: 'CV i projekty', shortcut: 'Alt+4' },
      ],
      tabsAriaLabel: 'Sekcje strony',
      paletteBtn: 'Szukaj',
      themeToDark: 'Włącz ciemny motyw',
      themeToLight: 'Włącz jasny motyw',
      langLabel: 'Zmień język',
      cvShort: 'CV (PL)',
      cvHref: './cv/Nikodem_Reszka_CV_PL.pdf',
      cvFilename: 'Nikodem_Reszka_CV_PL.pdf',
      altCvHref: './cv/Nikodem_Reszka_CV_EN.pdf',
      altCvFilename: 'Nikodem_Reszka_CV_EN.pdf',
      altCvLabel: 'CV (EN)',
      githubLabel: 'GitHub',
    },
    hero: {
      displayTitle: 'Nikodem Reszka',
      thesis:
        'Fullstack developer — systemy grafów finansowych, backendy FastAPI i symulacje w czasie rzeczywistym.',
      proofLine: '1,5+ roku w zespołach komercyjnych (Ambii) · WSB Merito i UG · Trójmiasto / Zdalnie',
      profileBtn: 'Profil i bio',
      interactHint: 'Wybierz węzeł, aby zobaczyć szczegóły · Przeciągaj lub powiększaj',
    },
    lenses: {
      ariaLabel: 'Filtruj topologię po kategorii',
      categories: {
        all: 'Wszystko',
        commercial: 'Praca',
        project: 'Projekty',
        education: 'Edukacja',
      },
      legendWork: 'Okrąg: Praca',
      legendProject: 'Hex: Projekty',
      legendStudy: 'Romb: Edukacja',
      resetLabel: 'Resetuj filtry',
      announcedPrefix: 'Widoczne pozycje:',
    },
    graphHud: {
      canvasAria: 'Interaktywna topologia doświadczenia, studiów i projektów',
      keyboardHint: 'Węzły dostępne klawiszami Tab oraz strzałkami',
      scatter: 'Przelosuj',
      fit: 'Resetuj widok',
      zoomInAria: 'Przybliż',
      zoomOutAria: 'Oddal',
    },
    inspector: {
      connectedHeading: 'Powiązane',
      highlightsHeading: 'W skrócie',
      openVatLab: 'Otwórz symulator VAT',
      openLifeLab: 'Uruchom Grę w Życie',
      openRepo: 'Repo GitHub',
      heroCtaPrimary: 'Pobierz CV (PL)',
      heroCtaSecondary: 'CV (EN)',
      heroCopyEmail: 'Kopiuj e-mail',
      facts: [
        { label: 'Praca w zespole', value: '1,5+ roku w Ambii sp. z o.o.' },
        { label: 'Studia w toku', value: 'WSB Merito 4. sem. · UG 3. sem.' },
        { label: 'Dyplom zawodowy', value: '98% (INF.03: 99%, INF.04: 96%)' },
        { label: 'Języki i uprawnienia', value: 'Angielski C1 · Kat. B' },
      ],
      backToSubject: 'Profil ogólny',
      closeDrawerAria: 'Zamknij szczegóły',
      labContextBtn: 'O projekcie',
    },
    table: {
      title: 'CV i projekty',
      caption: 'Doświadczenie, projekty, edukacja i szkolenia',
      summaryLead:
        'Pełne zestawienie pracy zespołowej, studiów i repozytoriów. Kliknij wiersz, aby rozwinąć szczegóły.',
      skillsLabel: 'Filtr technologii',
      cols: {
        code: 'Typ',
        name: 'Pozycja',
        period: 'Okres',
        stack: 'Technologie',
      },
      toolboxHeading: 'Technologie',
      contactHeading: 'Kontakt i CV',
      cvEnLabel: 'CV po angielsku (PDF)',
      cvPlLabel: 'CV po polsku (PDF)',
      emptyNotice: 'Brak wyników dla wybranych filtrów.',
      footerSignature: 'Nikodem Reszka · Rumia, Polska',
    },
    palette: {
      title: 'Szukaj',
      placeholder: 'Szukaj: Ambii, FastAPI, Gra w Życie, WSB...',
      empty: 'Brak wyników.',
      viewsGroup: 'Widoki',
      actionsGroup: 'Akcje',
      entitiesGroup: 'Doświadczenie i projekty',
      closeAria: 'Zamknij wyszukiwanie',
    },
    contact: {
      emailLabel: 'E-mail',
      emailValue: 'n.reszkax@gmail.com',
      githubLabel: 'GitHub',
      githubHandle: 'github.com/n-kodem',
      githubUrl: 'https://github.com/n-kodem',
      locationLabel: 'Lokalizacja',
      locationValue: 'Rumia, Polska (Trójmiasto / Zdalnie)',
      copySuccess: 'Skopiowano',
      copyFailure: 'Błąd kopiowania',
      copyEmailAria: 'Kopiuj adres e-mail n.reszkax@gmail.com',
    },
  },
};

export function isEntityVisibleByFilters(
  entity: GraphEntity,
  category: CategoryLens,
  selectedSkill: string | null
): boolean {
  if (entity.id === 'subject') return true;
  if (category !== 'all') {
    if (entity.category !== category) return false;
  }
  if (selectedSkill && !entity.skills.includes(selectedSkill)) return false;
  return true;
}
