/* Catálogo de graphx-icons.js: qué iconos entran, en qué área y con qué nombres.
 *
 * Una línea por icono:  nombre  Fuente  español, sinónimos / inglés, sinónimos
 *   nombre   el que se escribe en `icon`; estable, en inglés y con guiones
 *   Fuente   el icono de @hugeicons/core-free-icons, sin el sufijo Icon
 *            La silueta sale sola; si no cierra bien: «+» rellena todos los tramos abiertos, «-» ninguno, «!» la omite, «@2» salta
 *            huecos de hasta 4 unidades y «[x,y;x,y;…]» añade un polígono. Los que empiezan por Gx son dibujos propios (DRAWN)
 *   sinónimos  valen también como nombre y para buscar; el primero es la etiqueta visible
 * Sin logotipos de marcas. Tras editarlo: npm run icons (regenera graphx-icons.js). */
/* Dibujos propios, en trazo sobre la misma rejilla de 24 */
export const DRAWN = {
  GxDna: 'M7 2c0 5 10 5 10 10s-10 5-10 10M17 2c0 5-10 5-10 10s10 5 10 10M8 4h8M7.5 10.5h9M7.5 13.5h9M8 20h8',
  GxCrane: 'M4 22h10M7 22V7M11 22V7M7 12.5L11 9.5M7 17.5L11 14.5M2 7h20M9 2L3.5 7M9 2L20 7M9 2v5M18.5 7v6M16.5 13h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z',
  GxConveyor: 'M4.5 16h15a2.5 2.5 0 0 1 0 5h-15a2.5 2.5 0 0 1 0-5zM6 18.5h.01M12 18.5h.01M18 18.5h.01M5 8h4.5a1 1 0 0 1 1 1v7H4V9a1 1 0 0 1 1-1zM7.2 8v2.5M14.5 4H19a1 1 0 0 1 1 1v11h-6.5V5a1 1 0 0 1 1-1zM16.7 4v3',
  GxNode: 'M3.5 8h11a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM3 8.2L7.2 3.5A1.5 1.5 0 0 1 8.3 3H20.5a1 1 0 0 1 1 1v11.2a1.5 1.5 0 0 1-.4 1L15.5 20.5M15.3 8.2L21.2 3.3',
  GxRecord: 'M7 2h7l6 6v11a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zM14 2v4a2 2 0 0 0 2 2h4M11.5 9.5v5M9 12h5M8 18h8',
  GxFlowchart: 'M9 2h6a1 1 0 0 1 1 1v2.5a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM12 6.5v2M12 8.5l3.5 3.5L12 15.5 8.5 12zM8.5 12H5.5v5M15.5 12h3v5M3 17h5a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1zM16 17h5a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z'
};
export const AREAS = [
  ['cloud', 'Nube e infraestructura', 'Cloud and infrastructure', `
    server-rack       ServerStack01              armario de servidores, rack / server rack, bare metal
    server-farm       ServerStack03              granja de servidores / server farm, compute pool
    cloud-server      CloudServer                servidor en la nube, instancia / cloud server, virtual machine, instance
    cloud-upload      CloudUpload-               subida a la nube / cloud upload
    cloud-download    CloudDownload-             bajada de la nube / cloud download
    cloud-sync        CloudLoading               sincronización en la nube / cloud sync, replication
    cloud-backup      CloudSavingDone01-         copia en la nube / cloud backup
    cloud-settings    CloudCog                   configuración de la nube / cloud settings, managed service
    cloud-off         CloudOff                   nube caída / cloud off, cloud outage
    api-gateway       ApiGateway                 pasarela de api / edge gateway
    hard-drive        HardDrive                  disco duro, volumen / hard drive, volume, disk
    memory            RamMemory                  memoria ram, memoria / ram, memory module
    chip              Chip                       chip, circuito integrado / microchip, integrated circuit
    gpu               Gpu                        tarjeta gráfica / gpu, accelerator
    circuit-board     CircuitBoard               placa de circuito / circuit board, motherboard
    ethernet          EthernetPort               puerto de red / ethernet port, lan
    cable             Cable                      cable, cableado / wire
    usb               Usb                        usb, bus serie / usb port
    plug              Plug01                     enchufe, conector / connector
    webhook           Webhook                    webhook, retrollamada / callback
    package-box       PackageOpen                paquete abierto, dependencia / open package, dependency
    boxes             Boxes                      cajas, réplicas / replicas, pods
    workflow          WorkflowSquare06           flujo de trabajo, orquestador / orchestrator, state machine
    hierarchy         HierarchySquare02          jerarquía, topología / topology, tree structure
    antenna           InternetAntenna01          antena / aerial, broadcast tower
    satellite         Satellite02                satélite / orbiter
    wifi              Wifi01                     wifi, red inalámbrica / wireless
    globe             Globe02                    globo, internet / world wide web, worldwide
    edge-location     MapsGlobal01               punto de presencia / point of presence, edge location
    power             Power                      encendido, apagado / power button, on off`],

  ['data', 'Datos y analítica', 'Data and analytics', `
    data-warehouse    DatabaseSetting[4,5;20,5;20,9.5;14,10.5;10.5,14;10.5,21;5,20;4,19] almacén de datos / data warehouse, dwh
    database-sync     DatabaseSync01[4,5;20,5;20,9.5;14,10.5;10.5,14;10.5,21;5,20;4,19] sincronización de datos / data sync, cdc
    database-backup   DataRecovery[4,5;20,5;20,9.5;14,10.5;10.5,14;10.5,21;5,20;4,19] copia de seguridad / backup
    database-restore  DatabaseRestore[4,5;20,5;20,9.5;14,10.5;10.5,14;10.5,21;5,20;4,19] restauración / restore
    database-import   DatabaseImport[4,5;20,5;20,9.5;14,10.5;10.5,14;10.5,21;5,20;4,19] importación, ingesta / ingestion, data import
    database-export   DatabaseExport[4,5;20,5;20,9.5;14,10.5;10.5,14;10.5,21;5,20;4,19] exportación / data export
    database-search   DatabaseSearch[4,5;20,5;20,9.5;14,10.5;10.5,14;10.5,21;5,20;4,19] consulta de datos / query
    database-fast     DatabaseLightning[4,5;20,5;20,9.5;14,10.5;10.5,14;10.5,21;5,20;4,19] base de datos rápida / in memory database
    table             GridTable                  tabla, hoja de cálculo / spreadsheet, grid table
    bar-chart         Chart01                    gráfico de barras / bar graph
    line-chart        ChartLineData01            gráfico de líneas, serie temporal / line graph, time series
    pie-chart         PieChart01                 gráfico circular, tarta / pie graph
    area-chart        ChartArea                  gráfico de área / area graph
    scatter-chart     ChartScatter               gráfico de dispersión / scatter plot
    candlestick       ChartCandlestick           velas japonesas / candlestick chart
    radar-chart       ChartRadar                 gráfico de radar / spider chart
    gantt-chart       ChartGantt                 diagrama de gantt / gantt
    trend-up          ChartUp                    tendencia al alza / uptrend, upward trend
    trend-down        ChartDown                  tendencia a la baja, caída / decline, downtrend
    analytics         Analytics01                analítica, informe de datos / data report
    dashboard         DashboardSquare01          cuadro de mando, panel / control panel
    speed             DashboardSpeed01           velocidad, rendimiento / performance, speedometer
    filter            Filter                     filtro / funnel filter
    funnel            Funnel                     embudo, conversión / conversion funnel
    sort              Sorting01                  ordenación / sorting
    sigma             Summation01-               sumatorio, agregado / aggregate, sum
    percentage        PercentCircle              porcentaje, ratio / percent, rate
    binary            BinaryCode                 código binario, bits / binary code
    csv-file          Csv01                      fichero csv / csv
    presentation      PresentationBarChart01     presentación, informe / slides, report`],

  ['ai', 'IA y agentes', 'AI and agents', `
    ai                ArtificialIntelligence02   inteligencia artificial, ia / artificial intelligence
    ai-chip           AiChip                     chip de ia / ai chip, neural processor
    ai-brain          AiBrain01                  cerebro artificial, modelo / model, foundation model
    neural-network    NeuralNetwork              red neuronal / neural net, deep learning
    agent             Bot                        agente, bot / ai agent, assistant
    chatbot           BotMessageSquare           asistente conversacional / chat assistant, conversational agent
    prompt            AiChat02                   instrucción, prompt / ai prompt
    ai-search         AiSearch                   búsqueda con ia, recuperación / retrieval, rag
    ai-magic          AiMagic                    generación, varita / generation, magic
    ai-idea           AiIdea                     idea con ia / ai insight
    ai-security       AiSecurity01               barandilla, protección de ia / guardrail
    ai-vision         AiVisionRecognition        visión artificial / computer vision
    ai-voice          AiVoice                    voz sintética / speech synthesis
    ai-image          AiImage                    imagen generada / generated image
    ai-code           AiProgramming              código con ia / code generation
    ai-cloud          AiCloud01                  ia en la nube / hosted model, inference
    ai-network        AiNetwork                  red de agentes / multi agent
    ai-learning       AiBook                     aprendizaje automático, entrenamiento / machine learning, training
    ai-user           AiUser                     persona con ia / human in the loop
    tool-server       McpServer-                 servidor de herramientas, mcp / tool server
    sparkles          Sparkles                   destellos / sparkle, highlight
    brain             Brain02                    cerebro, mente / mind, cognition
    speech-to-text    SpeechToText-              transcripción, dictado / transcription
    translate         Translate                  traducción, idiomas / translation
    knowledge         Knowledge01                conocimiento / knowledge base
    robot-face        Robotic                    robot amable, humanoide / humanoid`],

  ['security', 'Seguridad', 'Security', `
    shield-check      SecurityCheck              protección verificada / protected, security check
    shield-alert      SecurityWarning            alerta de seguridad / security warning
    shield-lock       SecurityLock               escudo con candado / secured
    shield-block      SecurityBlock              acceso denegado / access denied
    shield-user       UserShield01               persona protegida, privacidad / privacy, user protection
    fingerprint       FingerPrint                huella dactilar, biometría / biometrics
    face-id           FaceId                     reconocimiento facial / face recognition
    iris-scan         ScanEye                    escáner de iris / iris recognition
    password          LockPassword               contraseña / passcode, credentials
    two-factor        PasswordValidation         doble factor / two factor, mfa, 2fa
    passkey           SecurityKeyUsb             llave de seguridad / security key, hardware token
    encrypt           Encrypt                    cifrado / encryption
    unlock            SquareUnlock01             desbloqueado, abierto / unlocked
    id-card           Id                         documento de identidad, acreditación / identity card
    id-verified       IdVerified                 identidad verificada / identity verified, kyc
    incognito         Incognito                  incógnito, anónimo / anonymous
    spam              Spam                       correo basura / junk
    virus             Bug02                      programa malicioso, virus / malware
    cctv              Cctv                       cámara de vigilancia / surveillance camera
    police            PoliceBadge                policía, placa / police badge, law enforcement
    alarm             AlarmSmoke                 alarma, detector de humo / smoke detector
    warning           Alert01                    advertencia, aviso / alert, caution
    danger            Danger                     peligro / hazard
    fire-wall         FireSecurity               protección contra incendios / fire protection
    safe              SafeBox                    caja fuerte / vault, strongbox
    blockchain        Blockchain01               cadena de bloques / distributed ledger
    eye-off           ViewOffSlash               oculto / hidden`],

  ['development', 'Desarrollo', 'Development', `
    code              SourceCode                 código fuente, código / source code
    code-block        SourceCodeSquare           bloque de código / snippet
    command-line      CommandLine                línea de comandos, consola / cli, shell, console
    braces            Braces                     llaves, json / json, object
    variable          Variable                   variable, parámetro / parameter
    algorithm         Algorithm                  algoritmo / procedure
    flowchart         GxFlowchart                diagrama de flujo / flow diagram
    git-commit        GitCommit                  confirmación / commit
    git-merge         GitMerge                   fusión de ramas / merge, git
    git-fork          GitFork                    bifurcación / fork
    git-pull-request  GitPullRequest             petición de cambios, pull request / pull request, merge request
    git-compare       GitCompare                 comparación de ramas / diff
    debug             InspectCode                depuración, incidencia / debugging, issue
    test-tube         TestTubeDiagonal           prueba, ensayo / trial, experiment tube
    code-file         FileCode                   fichero de código / script file
    config-file       FileCog                    fichero de configuración / config file
    log-file          FileTerminal               registro, bitácora / log
    plugin            Puzzle                     complemento, extensión / extension, add on, integration
    blocks            Blocks                     bloques, componentes / building blocks
    library           Libraries                  biblioteca de código / code library
    version-history   WorkHistory                historial / history, changelog
    refresh           Refresh-                   refrescar, reintento / reload, retry
    launch            Rocket01                   lanzamiento, cohete / rocket, go live
    tools             Tools                      herramientas / tooling, utilities
    wrench            Wrench01                   llave inglesa, mantenimiento / spanner, maintenance
    hammer            Hammer                     martillo / build tool
    settings          Settings01                 ajustes, engranaje / preferences, gear
    web-design        WebDesign01                diseño web / web design
    web-programming   WebProgramming             programación web / web development
    package-check     PackageDelivered           artefacto publicado / published artifact`],

  ['interface', 'Interfaz y dispositivos', 'Interface and devices', `
    laptop            Laptop                     portátil / notebook computer
    desktop           Computer                   ordenador, equipo de sobremesa / computer, workstation
    tablet            Tablet01                   tableta / ipad
    smartwatch        SmartWatch01               reloj inteligente / wearable
    tv                Tv01                       televisión / television, screen
    keyboard          Keyboard                   teclado / keys
    mouse             Mouse01                    ratón / pointer device
    printer           Printer                    impresora / print
    scanner           Scan                       escáner / scan
    qr-code           QrCode                     código qr / qr
    barcode           Barcode                    código de barras / upc
    cursor            Cursor01                   cursor, puntero / pointer
    touch             Touch01                    táctil, pulsación / tap, gesture
    home              Home09                     inicio, casa / homepage
    menu              Menu01                     menú / hamburger menu
    grid              GridView                   cuadrícula / tiles
    list              CheckList                  lista, lista de comprobación / checklist
    form              File02                     formulario / form page
    toggle            ToggleOn                   interruptor, conmutador / switch control, feature flag
    sliders           SlidersHorizontal          controles deslizantes / controls, tuning
    eye               Eye                        vista, visible / view, visibility
    bookmark          Bookmark01                 marcador, guardado / saved
    star              Star                       estrella, favorito / favorite, rating
    heart             Favourite                  corazón, me gusta / like, love
    flag              Flag01                     bandera, hito / milestone
    tag               Tag01                      etiqueta / label
    trash             Delete02                   papelera, borrar / delete, bin
    download          Download01                 descarga / save file
    upload            Upload01                   subida / send file
    share             Share08                    compartir / sharing
    attachment        Attachment01               adjunto, clip / paperclip
    information       InformationCircle          información / info
    question          HelpCircle                 pregunta, ayuda / help, faq
    check             CheckmarkCircle02          correcto, hecho / done, success
    cancel            CancelCircle               cancelado, error / error, failure
    plus              PlusSignCircle             añadir, más / add, new
    gamepad           GameController01           mando de juego, videojuego, juego / video game, controller, game`],

  ['business', 'Negocio y finanzas', 'Business and finance', `
    bank              Bank                       banco, entidad / financial institution
    money             Money03                    dinero, efectivo / cash, banknote
    coins             Coins01                    monedas / change
    money-bag         MoneyBag02                 saco de dinero, presupuesto / budget, funds
    wallet            Wallet01                   cartera, monedero / purse
    invoice           Invoice01                  factura / bill
    receipt           ReceiptText                recibo, justificante / ticket receipt
    calculator        Calculator01               calculadora, cálculo / calculation
    piggy-bank        PiggyBank                  hucha, ahorro / savings
    exchange          MoneyExchange01            cambio de divisas, transferencia / currency exchange, transfer
    payment           Payment01                  pago / pay
    atm               Atm01                      cajero automático / cash machine
    pos               CreditCardPos              datáfono, tpv / point of sale
    store             Store01                    tienda, comercio / shop, retail
    shopping-bag      ShoppingBag01              bolsa de la compra / purchase
    basket            ShoppingBasket01           cesta / shopping basket
    discount          DiscountTag01              descuento, oferta / promotion, price tag
    coupon            Coupon01                   cupón, vale / voucher
    gift              Gift                       regalo / present
    briefcase         Briefcase01                maletín, trabajo / work, business
    office            Building03                 oficina, empresa / company, headquarters
    corporate         Corporate                  grupo empresarial / corporation
    contract          Contracts                  contrato, acuerdo, clausulado / agreement, deal, terms
    handshake         Handshake                  apretón de manos, alianza / partnership
    target            Target01                   objetivo, diana / goal, objective
    strategy          Strategy                   estrategia / plan
    chess             ChessKnight                ajedrez, táctica / tactics
    growth            ChartIncrease              crecimiento, beneficio, ingresos / revenue, profit
    auction           Auction                    subasta / bidding
    taxes             Taxes                      impuestos, tributos / tax
    gold              GoldIngots                 lingotes, reservas / gold bars, reserves
    currency-euro     EuroCircle                 euro / eur
    currency-dollar   DollarCircle               dólar / usd
    crown             Crown                      corona, premium / vip`],

  ['people', 'Producto y personas', 'Product and people', `
    user-add          UserAdd01                  alta de persona / new user, sign up
    user-remove       UserRemove01               baja de persona / offboarding
    user-check        UserCheck01                persona validada / approved user
    user-search       UserSearch01               búsqueda de candidatos, selección / recruiting
    user-settings     UserSettings01             preferencias de persona / user preferences
    users             UserMultiple               personas, usuarios, familia / members, people, family
    user-group        UserGroup                  grupo, comunidad / community, audience
    manager           Manager                    responsable, gerente / lead, boss
    customer-support  CustomerSupport            atención al cliente, soporte / helpdesk, support agent
    teamwork          TeamWork                   trabajo en equipo / collaboration
    meeting           MeetingRoom                reunión, sala / meeting room
    conference        PresentationPodium         conferencia, atril, ponencia / lectern, talk
    job-search        JobSearch                  búsqueda de empleo / hiring
    onboarding        Mentoring                  incorporación, mentoría / mentoring
    idea              Idea01                     idea, bombilla / light bulb, insight, bulb
    innovation        AiInnovation01             innovación / breakthrough
    roadmap           Route01                    hoja de ruta / product plan
    kanban            Kanban                     tablero kanban / board
    task              Task01                     tarea / to do
    task-done         TaskDone01                 tarea terminada / completed task
    note              Note01                     nota, apunte / memo
    sticky-note       StickyNote01               nota adhesiva / post it
    feedback          ChatFeedback               opinión, valoración / review
    survey            Quiz01                     encuesta, cuestionario / questionnaire, poll
    award             Award01                    premio, distinción / prize, recognition
    medal             Medal01                    medalla / honor
    trophy            Champion                   trofeo, campeonato / cup, winner
    ranking           Ranking                    clasificación, podio / leaderboard, podium
    time-management   TimeManagement             gestión del tiempo / time tracking
    hourglass         Hourglass                  reloj de arena, espera / waiting
    stopwatch         Timer01                    cronómetro / timer
    baby              Baby01                     bebé, infancia / infant, childcare
    accessibility     UniversalAccess            accesibilidad / a11y, inclusive`],

  ['science', 'Ciencia y laboratorio', 'Science and laboratory', `
    microscope        Microscope                 microscopio / lab microscope
    flask             FlaskConical               matraz, química / chemistry, erlenmeyer
    beaker            Beaker                     vaso de precipitados / lab beaker
    test-tubes        TestTubes                  tubos de ensayo, muestras / samples
    atom              Atom02                     átomo, física / physics
    molecule          Molecules                  molécula, compuesto / compound
    dna               GxDna@0.2                     adn, genética / genetics, genome
    cells             Cells                      células, cultivo / cell culture
    bacteria          Bacteria                   bacteria, microbio / microbe
    biohazard         Biohazard                  riesgo biológico / biological hazard
    radiation         Radiation                  radiación, radiactivo / radioactive
    magnet            Magnet                     imán, magnetismo / magnetism
    telescope         Telescope01                telescopio / observatory scope
    planet            Saturn01                   planeta, saturno / saturn
    solar-system      SolarSystem                sistema solar / planetary system
    orbit             Orbit01                    órbita / trajectory
    galaxy            Galaxy                     galaxia, universo / universe
    black-hole        BlackHole                  agujero negro / singularity
    astronaut         Astronaut02                astronauta / cosmonaut
    comet             Comet01                    cometa / meteor
    spaceship         Spaceship                  nave espacial / spacecraft
    nanotechnology    NanoTechnology             nanotecnología / nanotech
    prism             Prism                      prisma, óptica / optics
    pendulum          Pendulum                   péndulo / oscillation
    gravity           Gravity                    gravedad / falling apple
    wave              AudioWave01                onda, señal / signal wave
    function-graph    FunctionOfX                función matemática / math function
    pi                PiCircle                   número pi / pi constant
    geometry          GeometricShapes01          geometría / geometric shapes
    infinity          Infinity01!                infinito / endless
    compass-drawing   DraftingCompass            compás / drafting compass
    ruler             Ruler                      regla, medida / measure`],

  ['health', 'Salud', 'Health', `
    hospital          Hospital01                 hospital, centro sanitario / medical center
    clinic            Clinic                     clínica, consultorio / outpatient clinic
    doctor            Doctor01                   médico, facultativo / physician
    patient           Patient                    paciente / sick person
    stethoscope       Stethoscope                fonendoscopio, exploración / checkup
    heart-rate        Pulse01                    pulso, constantes vitales / vital signs, heartbeat
    cardiogram        Cardiogram01               electrocardiograma / ecg
    heart-health      HeartPulse                 salud cardiaca / cardiology
    lungs             Lungs                      pulmones / respiratory
    kidneys           Kidneys                    riñones / renal
    liver             Liver                      hígado / hepatic
    bone              Bone01                     hueso / orthopedics
    tooth             DentalTooth                diente, odontología / dentistry
    blood             Blood                      sangre, hematología / blood drop
    blood-bag         BloodBag                   bolsa de sangre, transfusión / transfusion
    blood-pressure    BloodPressure              tensión arterial / tensiometer
    pill              Pill                       pastilla, fármaco / capsule, drug
    medicine          Medicine01                 medicamento, farmacia / pharmacy, medication
    syringe           Injection                  jeringuilla, inyección / injection
    vaccine           Vaccine                    vacuna / immunization
    prescription      Prescription               receta médica / rx
    medical-record    GxRecord                  historia clínica / health record
    x-ray             XRay                       radiografía / radiology
    thermometer       Thermometer                termómetro, fiebre / fever
    bandage           Bandage                    tirita, herida / plaster, wound
    first-aid         FirstAidKit                botiquín, primeros auxilios / first aid kit
    ambulance         Ambulance                  ambulancia, urgencias / emergency
    hospital-bed      HospitalBed01              cama de hospital, ingreso / inpatient
    wheelchair        Wheelchair                 silla de ruedas / reduced mobility
    mask              MedicalMask                mascarilla / face mask
    medical-care      Health                     cuidado, asistencia / healthcare
    wellness          Wellness                   bienestar / wellbeing
    caduceus          Caduceus                   caduceo / medical symbol`],

  ['education', 'Educación', 'Education', `
    school            School01                   escuela, colegio / primary school
    university        University                 universidad, campus / college
    teacher           Teacher                    docente, profesorado / instructor
    student           Student                    estudiante, alumnado / pupil
    students          Students                   clase, alumnos / class group
    teaching          Teaching                   enseñanza, clase magistral / lecture
    graduation        Mortarboard01              graduación, birrete / degree
    diploma           Diploma                    diploma, título / graduation diploma
    certificate       Certificate01              certificado / certification
    book              Book02                     libro / volume book
    open-book         BookOpen01                 libro abierto, lectura / reading
    books             Books01                    libros, bibliografía / bibliography
    bookshelf         Bookshelf01                estantería, biblioteca / library shelf
    notebook          Notebook01                 cuaderno / exercise book
    pencil            Pencil                     lápiz, escritura / writing
    pen               PenTool03                  pluma / fountain pen
    backpack          Backpack01                 mochila / school bag
    whiteboard        Whiteboard                 pizarra / blackboard
    online-learning   OnlineLearning01           formación en línea / e learning, webinar
    course            Course                     curso, asignatura / subject
    exam              Assignments                examen, evaluación / assessment, homework
    report-card       SchoolReportCard           boletín de notas / grades
    school-bus        SchoolBus                  autobús escolar / student transport
    abacus            Abacus                     ábaco / counting frame
    math              Math                       matemáticas / mathematics
    language          LanguageSquare             lengua, idioma / foreign language
    earth-globe       Globe                      geografía, globo terráqueo / geography
    study-lamp        StudyLamp                  flexo, estudio / desk lamp`],

  ['industry', 'Logística e industria', 'Logistics and industry', `
    warehouse         Warehouse                  almacén, nave / storage facility
    truck             Truck                      camión, reparto / lorry, delivery truck
    semi-truck        ContainerTruck01           tráiler, transporte pesado / heavy goods
    delivery-box      DeliveryBox01              caja, envío / parcel, shipment
    shipment-tracking DeliveryTracking01         seguimiento de envío / tracking
    package-search    PackageSearch              localización de paquete / parcel lookup
    package-return    DeliveryReturn01           devolución / return
    forklift          Forklift                   carretilla elevadora / lift truck
    cargo-ship        CargoShip                  buque de carga, naviera, barco de carga / freight ship, ship
    crane             GxCrane                    grúa, puerto / port crane, tower crane
    excavator         Crane                      excavadora / digger, earthworks
    conveyor          GxConveyor                 cinta transportadora, línea de producción / conveyor belt, production line
    trolley           Trolley01                  carro de carga / hand truck
    barrel            OilBarrel                  barril / drum
    assembly          MachineRobot               montaje, robot industrial / industrial robot
    gears             Gears                      engranajes, mecanismo / mechanism, machinery
    engine            Engine                     motor / motor
    drill             Drill                      taladro / power drill
    hard-hat          HardHat                    casco de obra, prevención / construction helmet, safety
    construction      Construction               obra, señal de obras / building works
    mining            Mining01                   minería, extracción / extraction
    3d-printer        PrinterThreeD              impresora 3d / additive manufacturing
    tape-measure      TapeMeasure                cinta métrica, dimensiones / dimensions
    pulley            Pulley                     polea / hoist
    anvil             Anvil                      yunque, forja / forge
    tractor           Tractor                    tractor, agricultura, agricultor, granjero / farming, farmer
    barn              Barns                      granero, granja / farm
    wheat             Wheat                      trigo, cosecha / harvest, cereal
    paint             PaintBrush04               pintura, acabado / painting
    brick-wall        BrickWall                  muro de ladrillo / masonry
    floor-plan        FloorPlan+                 plano, distribución / blueprint
    supply-chain      PackageMoving              cadena de suministro, distribución logística / distribution`],

  ['energy', 'Energía y clima', 'Energy and climate', `
    solar-panel       SolarPanel01               placa solar, fotovoltaica / photovoltaic, solar
    wind-turbine      WindPower03                aerogenerador, eólica / wind power
    hydro-power       Dam                        presa, hidroeléctrica / hydroelectric dam
    nuclear-power     NuclearPower               central nuclear / nuclear plant, nuclear
    power-tower       ElectricTower01            torre eléctrica, red eléctrica / power grid, pylon
    utility-pole      UtilityPole                poste eléctrico / power line
    battery           BatteryFull                batería, pila / accumulator
    battery-charging  BatteryCharging01          batería cargando / charging
    lightning         Flash                      rayo, electricidad / electricity, bolt
    socket            PlugSocket                 toma de corriente / power socket
    ev-charger        EvCharger                  cargador de coche eléctrico / charging station
    fuel              FuelStation                gasolinera, combustible / gas station, petrol
    oil               PetrolPump                 surtidor, petróleo / petroleum
    gas               GasPipe                    gasoducto, gas / gas pipeline
    biomass           BiomassEnergy              biomasa / biofuel
    eco-energy        EcoEnergy                  energía limpia / clean energy
    renewable         RenewableEnergy            energía renovable / renewable energy
    recycle           Recycle01                  reciclaje, circular / recycling
    leaf              Leaf01                     hoja, sostenibilidad / sustainability
    plant             Plant01                    planta, brote, flor / sprout, seedling, flower
    tree              Tree06                     árbol, bosque / forest
    pine              PineTree                   pino, conífera / conifer
    water             Droplet                    agua, gota / drop
    flame             Fire                       fuego, llama / fire
    sun               Sun03                      sol, soleado / sunny
    moon              Moon02                     luna, noche / night
    rain              CloudAngledRain            lluvia / rainy
    snow              Snow                       nieve, helada / frost
    storm             CloudAngledRainZap         tormenta / thunderstorm
    wind              FastWind                   viento / breeze
    tornado           Tornado01                  tornado, huracán / hurricane
    flood             Tsunami                    inundación, maremoto / tidal wave
    temperature       Temperature                temperatura, calentamiento / warming
    humidity          Humidity                   humedad / moisture
    mountain          Mountain                   montaña, relieve / terrain
    water-pump        SoilMoistureField          bomba de agua, riego / irrigation`],

  ['legal', 'Legal y administración', 'Legal and government', `
    scales            JusticeScale01             balanza, justicia / justice, balance
    gavel             Gavel                      mazo, sentencia / ruling, verdict
    court             CourtHouse                 juzgado, tribunal / courthouse
    judge             Judge                      juez, magistratura, abogado / magistrate, lawyer
    law               CourtLaw                   ley, jurisprudencia / case law
    legal-document    LegalDocument01            documento legal, escritura notarial / deed
    signature         Signature                  firma / sign
    stamp             Stamp01                    sello, registro oficial / official seal
    policy            Policy                     política, normativa / regulation, compliance
    license           License                    licencia, permiso / permit
    copyright         Copyright                  derechos de autor / intellectual property
    trademark         TradeMark                  marca registrada / registered mark
    passport          Passport01                 pasaporte, visado / visa
    id-badge          IdentityCard               carné, credencial / credential
    government        Departement                gobierno, ministerio / ministry
    parliament        Landmark                   parlamento, institución / institution
    ballot            CheckmarkSquare01          voto, urna / vote, election
    archive           Archive02                  archivo, expedientes / records
    file-cabinet      Cabinet01                  archivador / filing cabinet
    investigation     Investigation              investigación, peritaje / inquiry, forensics
    audit             Audit01                    auditoría, inspección / inspection
    prison            Prison                     prisión, cárcel / jail
    handcuffs         Handcuffs                  esposas, detención / arrest
    subpoena          Subpoena                   citación, notificación judicial / summons
    clipboard         ClipboardList              portapapeles, acta / minutes
    notary            ValidationApproval         notaría, compulsa / notarized
    charity           Charity                    ong, donación / donation, nonprofit`],

  ['media', 'Medios y creación', 'Media and creative', `
    camera            Camera01                   cámara, fotografía / photography
    image             Image01                    imagen, foto / picture, photo
    gallery           Album02                    galería, álbum / album
    video             Video01                    vídeo, grabación / footage
    video-camera      CameraVideo                cámara de vídeo / camcorder
    film              Film01                     película, cine / movie, cinema
    clapperboard      Clapperboard               claqueta, producción / film production
    play              PlayCircle                 reproducir / start
    live-stream       LiveStreaming01            emisión en directo / streaming
    microphone        Mic01                      micrófono, locución / voice recording
    podcast           Podcast                    pódcast / audio show
    headphones        Headphones                 auriculares, audio / headset audio
    speaker           Speaker01                  altavoz, sonido / loudspeaker, sound
    radio             Radio01                    radio, emisora / broadcast
    music             MusicNote01                música, canción / song
    vinyl             Vynil01                    vinilo, disco / record
    playlist          Playlist01                 lista de reproducción / track list
    palette           PaintBoard                 paleta, color / colors, art
    paint-brush       PaintBrush01               pincel, ilustración / illustration
    sketch            Sketch                     boceto / drawing
    design            PencilRuler                diseño / design tools
    crop              Crop                       recorte / trim
    magic-wand        MagicWand01                varita mágica, retoque / retouch
    3d-cube           ThreeDView                 modelo 3d / 3d model
    vr                VirtualRealityVr01         realidad virtual / virtual reality
    news              News01                     noticias, prensa / newspaper, press
    quote             QuoteUp                    cita, testimonio / testimonial
    theater           MaskTheater01              teatro, artes escénicas / performing arts, drama
    subtitles         Subtitle                   subtítulos / captions`],

  ['communication', 'Comunicación', 'Communication', `
    phone             Call                       teléfono, llamada / call, telephone
    phone-incoming    CallIncoming01             llamada entrante / incoming call
    video-call        ComputerVideoCall          videollamada, videoconferencia / videoconference
    message           Message01                  mensaje / direct message
    comment           Comment01                  comentario / remark
    conversation      Conversation               conversación, diálogo / dialogue
    sms               SmsCode                    mensaje de texto, código sms / text message
    mail-open         MailOpen01                 correo abierto / opened email
    mail-send         MailSend01                 correo enviado / outgoing email
    inbox             Inbox                      bandeja de entrada / incoming tray
    mailbox           Mailbox01                  buzón / post box
    send              Sent                       enviar / paper plane, send message
    at-sign           At                         arroba, mención / mention
    megaphone         Megaphone01                megáfono, anuncio / announcement
    marketing         Marketing                  mercadotecnia, campaña / campaign
    notification      Notification01             notificación / push notification
    rss               Rss                        canal rss, suscripción / feed
    address-book      ContactBook                agenda, contactos / contacts
    contact           Contact01                  ficha de contacto / contact card
    satellite-dish    Satellite01                antena parabólica / ground station
    bluetooth         BluetoothCircle            bluetooth, corto alcance / short range radio
    nfc               Nfc                        sin contacto, nfc / contactless
    hashtag           Hashtag!                   almohadilla, tema / topic
    thumbs-up         ThumbsUp                   visto bueno, pulgar arriba / approve
    thumbs-down       ThumbsDown                 rechazo, pulgar abajo / reject
    emoji             Smile                      sonrisa, emoticono / smiley
    sign-language     SignLanguageC              lengua de signos / hand sign`],

  ['travel', 'Viajes y lugares', 'Travel and places', `
    plane             Airplane01                 avión, vuelo / airplane, flight
    takeoff           AirplaneTakeOff01          despegue, salida / departure
    landing           AirplaneLanding01          aterrizaje, llegada / arrival
    airport           AirportTower               aeropuerto, torre de control / control tower
    train             Train01                    tren, ferrocarril / railway
    high-speed-train  SpeedTrain01               alta velocidad / bullet train
    metro             Metro                      metro, suburbano / subway
    tram              Tram                       tranvía / streetcar
    bus               Bus01                      autobús / coach
    car               Car01                      coche, automóvil / automobile
    taxi              Taxi                       taxi, vtc / cab
    motorbike         Motorbike01                moto / motorcycle
    bicycle           Bicycle01                  bicicleta / bike
    scooter           ScooterElectric            patinete eléctrico / kick scooter
    boat              Boat                       barco / vessel
    sailboat          SailboatOffshore           velero / sailing
    helicopter        Helicopter                 helicóptero / chopper
    drone             Drone                      dron / unmanned aircraft
    hot-air-balloon   HotAirBalloon              globo aerostático / balloon flight
    cable-car         CableCar                   teleférico / gondola lift
    baggage-claim     BriefcaseConveyorBelt      recogida de equipaje / baggage belt
    luggage           Luggage01                  equipaje, maleta / suitcase
    ticket            Ticket01                   billete, entrada / boarding pass
    hotel             Hotel01                    hotel, alojamiento / lodging
    bed               BedDouble                  cama, dormitorio / bedroom
    restaurant        Restaurant01               restaurante, comida / dining
    coffee            Coffee01                   café, cafetería / coffee shop
    map               Maps                       mapa / cartography
    map-location      MapsLocation01             ubicación en el mapa / map location
    route-path        Route02                    ruta, itinerario / itinerary, journey
    compass           Compass                    brújula, orientación / direction
    gps               Gps01                      gps, geolocalización / geolocation
    traffic-light     TrafficLight               semáforo / stoplight
    road              Road                       carretera, vía, camino / highway
    parking           ParkingAreaSquare          aparcamiento / car park
    bridge            Bridge                     puente / overpass
    city              City01                     ciudad, urbe / urban, skyline
    house             House03                    vivienda, hogar / residence
    apartment         Apartment                  bloque de pisos / flats, condo
    castle            Castle                     castillo, patrimonio / heritage
    lighthouse        Lighthouse                 faro / beacon
    beach             Beach                      playa, vacaciones / seaside, holiday
    tent              Tent                       tienda de campaña, camping / camp
    island            Island                     isla / islet`],

  ['leisure', 'Deporte y ocio', 'Sports and leisure', `
    football          Football                   fútbol, balón, pelota / soccer, ball
    football-pitch    FootballPitch              campo de fútbol / soccer field
    basketball        Basketball01               baloncesto / hoops ball
    tennis            TennisRacket               tenis, raqueta / racket
    volleyball        Volleyball                 voleibol / beach volley
    baseball          Baseball                   béisbol / baseball ball
    golf              GolfHole                   golf, hoyo / golf course
    bowling           Bowling                    bolos / bowling alley
    boxing            BoxingGlove                boxeo, guante / boxing glove
    swimming          Swimming                   natación / swim
    running           WorkoutRun                 correr, carrera / run, race
    dumbbell          Dumbbell01                 mancuerna, gimnasio / gym, strength
    yoga              Yoga01                     yoga, meditación / meditation
    ski               Ski                        esquí / skiing
    ice-skate         IceSkating                 patinaje / skating
    surf              Surfboard                  surf, tabla de surf / surfing
    fishing           FishingHook!               pesca / angling
    archery           BowArrow                   tiro con arco / bow and arrow
    whistle           Whistle                    silbato, arbitraje / referee
    racing-flag       RacingFlag                 bandera a cuadros, meta / finish line
    fish              FishFood                   pez, pescado / seafood
    dice              Dice                       dado, azar / chance
    playing-cards     Cards01                    cartas, naipes / card game
    puzzle-cube       RubiksCube                 cubo de colores / puzzle cube
    guitar            Guitar                     guitarra, concierto / concert
    party             Party                      fiesta, celebración / celebration
    cake              BirthdayCake               tarta de cumpleaños / birthday
    balloon           Balloon                    globo de fiesta / party balloon
    ferris-wheel      FerrisWheel                noria, parque de atracciones / amusement park
    popcorn           Popcorn                    palomitas / movie night
    pizza             Pizza01                    pizza, comida rápida / fast food
    drink             Drink                      bebida, cóctel / cocktail
    chef              ChefHat                    cocina, gorro de cocina / cooking
    pet               Cat                        mascota, gato, perro, gato / cat, animal, dog`]
];

/* Los nombres que GraphX ya dibuja (emblemas y tipos). Aquí solo está su versión en trazo, para que
   `iconStyle` les valga igual; sin él se siguen viendo como siempre. */
export const NATIVE = `
    firewall Firewall
    router Router01
    switch SquareArrowDataTransferHorizontal
    balancer Hierarchy
    subnet HierarchySquare01
    vpc CloudServer
    vpn SecuredNetwork
    dns GlobalSearch
    cdn Internet
    bucket Bucket
    cluster Blockchain03
    region MapsGlobal02
    actor User03
    customer UserAccount
    operator CustomerService01
    developer Developer
    robot Robot01
    partner Building05
    usecase PlayCircle
    approval ClipboardCheck
    factory Factory02
    pipeline FlowConnection
    repository FolderGitTwo
    build PackageProcess
    testbench Chemistry02
    deploy Rocket
    release Tag02
    rollback ArrowTurnBackward-
    gateway Login01
    api Api
    server ServerStack02
    database Database
    cache Zap
    queue Queue01
    container Container
    cloud Cloud
    network ShareKnowledge
    layers Layers01
    terminal Terminal
    monitor ComputerActivity
    shield SecurityCheck
    lock SquareLock02
    key Key01
    browser Browser
    team UserMultiple03
    calendar Calendar03
    clock Clock01
    pin Location01
    chat BubbleChat
    folder Folder01
    document File01
    chart ChartColumn
    cart ShoppingCart01
    card CreditCard
    mail Mail01
    gem Sketch
    service ServerStack01
    app AppWindow
    module Cube
    function Function
    route Route03
    job TimeSetting01
    datastore Database
    external ExternalLink
    ui Layout01
    config PreferenceHorizontal
    test TestTube02
    package Package
    method CodeSimple
    class LayoutTable01
    component Component
    interface Plug02
    state ToggleOff
    artifact FileBox
    node GxNode
    enum LeftToRightListNumber
    file File02
    user User
    mobile SmartPhone01
    search Search01
    bell Notification03
    cpu Cpu
    bug Bug01
    branch GitBranch
    gauge Gauge
    link Link01
    doc DocumentValidation
    url Globe
    pr GitPullRequestArrow`;
