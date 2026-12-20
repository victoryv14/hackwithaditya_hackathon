export type LangCode = 'en' | 'te' | 'hi';

export const LANG_LABELS: Record<LangCode, string> = {
  en: 'EN',
  te: 'తె',
  hi: 'हि',
};

export const LANG_BCP47: Record<LangCode, string> = {
  en: 'en-IN',
  te: 'te-IN',
  hi: 'hi-IN',
};

export interface Translations {
  // Header
  district: string;
  hidePanel: string;
  showPanel: string;
  readAloud: string;
  stopReading: string;
  tourButton: string;
  mapped: string;

  // Roles
  roleGuest: string;
  roleCitizen: string;
  roleOfficer: string;
  roleAdmin: string;

  // Rainfall Trigger
  rainfallTrigger: string;
  timeWindow: string;
  hours: string;
  totalRainfall: string;
  rate: string;
  watch: string;
  critical: string;
  safeBadge: string;
  watchBadge: string;
  highRiskBadge: string;
  presetDry: string;
  presetLight: string;
  presetHeavy: string;
  presetStorm: string;
  presetExtreme: string;
  dryHint: string;

  // ID Threshold
  idHeading: string;
  recall: string;
  howToRead: string;
  rainDuration: string;
  rainfallAxis: string;
  safeZone: string;
  watchZone: string;
  highRiskZone: string;

  // Legend
  susceptibilityLegend: string;
  veryLow: string;
  low: string;
  moderate: string;
  high: string;
  veryHigh: string;
  gsiSlideRecord: string;

  // MC-3 Panel
  accountHeading: string;
  alertNotifHeading: string;
  opsHeading: string;
  signIn: string;
  register: string;
  backToSignIn: string;
  createAccount: string;
  signOut: string;
  subscribeVillage: string;
  subscribe: string;
  autoDispatch: string;
  sendAlertsAffected: string;
  tabAlerts: string;
  tabRoutes: string;
  tabReport: string;
  tabAudit: string;
  roadRisk: string;
  evacRoute: string;
  reportIncident: string;
  submitReport: string;
  loadAuditUsers: string;

  // Inspector Drawer
  selectedPixel: string;
  rfSusceptibility: string;
  rainfallTriggeredRisk: string;
  closeInspector: string;

  // Secondary panels & map controls
  areaBreakdown: string;
  highVeryHighCombined: string;
  gsiHistoricalSlides: string;
  searchSlidesPlaceholder: string;
  globalRfImportance: string;
  rfLayer: string;
  basemapDark: string;
  basemapSatellite: string;
  basemapStreet: string;
  resetView: string;
  clickMapHint: string;
  staticTerrainLabel: string;

  // Footer
  publicFooter: string;
  techFooter: string;

  // Onboarding Tour (4 steps)
  tourSkip: string;
  tourBack: string;
  tourNext: string;
  tourDone: string;
  tourStep1Title: string;
  tourStep1Body: string;
  tourStep2Title: string;
  tourStep2Body: string;
  tourStep3Title: string;
  tourStep3Body: string;
  tourStep4Title: string;
  tourStep4Body: string;
}

export const TRANSLATIONS: Record<LangCode, Translations> = {
  en: {
    district: 'Chamoli District',
    hidePanel: 'Hide side panel',
    showPanel: 'Show side panel',
    readAloud: 'Read risk summary aloud',
    stopReading: 'Stop reading',
    tourButton: 'Quick tour',
    mapped: 'Mapped',

    roleGuest: 'Guest',
    roleCitizen: 'Citizen',
    roleOfficer: 'Disaster Officer',
    roleAdmin: 'Administrator',

    rainfallTrigger: 'Rainfall trigger',
    timeWindow: 'Time window',
    hours: 'hours',
    totalRainfall: 'Total rainfall',
    rate: 'Rate',
    watch: 'Watch',
    critical: 'Critical',
    safeBadge: 'LOW / SAFE',
    watchBadge: 'WATCH',
    highRiskBadge: 'HIGH RISK',
    presetDry: 'Dry',
    presetLight: 'Light',
    presetHeavy: 'Heavy',
    presetStorm: 'Storm',
    presetExtreme: 'Extreme',
    dryHint: 'Showing static terrain risk only. Move the slider to test how rain escalates every pixel.',

    idHeading: 'When does rain trigger slides?',
    recall: 'recall',
    howToRead: 'How to read:',
    rainDuration: 'Rain duration',
    rainfallAxis: 'Rainfall (mm)',
    safeZone: 'SAFE / LOW',
    watchZone: 'WATCH',
    highRiskZone: 'HIGH RISK ZONE',

    susceptibilityLegend: 'Susceptibility (0–1)',
    veryLow: 'Very Low',
    low: 'Low',
    moderate: 'Moderate',
    high: 'High',
    veryHigh: 'Very High',
    gsiSlideRecord: 'GSI slide record',

    accountHeading: 'Account',
    alertNotifHeading: 'Alert Notifications',
    opsHeading: 'Alerts, Routes & Security',
    signIn: 'Sign in',
    register: 'Register',
    backToSignIn: 'Back to sign in',
    createAccount: 'Create citizen account',
    signOut: 'Sign out',
    subscribeVillage: 'Subscribe village (masked contact)',
    subscribe: 'Subscribe',
    autoDispatch: 'Auto-dispatch alerts by citizen location',
    sendAlertsAffected: 'Send Alerts for Affected Locations',
    tabAlerts: 'Alerts',
    tabRoutes: 'Routes',
    tabReport: 'Report',
    tabAudit: 'Audit',
    roadRisk: 'Road Risk',
    evacRoute: 'Evac Route',
    reportIncident: 'Report field incident',
    submitReport: 'Submit Report',
    loadAuditUsers: 'Load Admin Audit Log & DB Users',

    selectedPixel: 'Selected pixel',
    rfSusceptibility: 'RF susceptibility',
    rainfallTriggeredRisk: 'Rainfall-triggered risk',
    closeInspector: 'Close inspector',

    areaBreakdown: 'Mapped area breakdown',
    highVeryHighCombined: 'High + Very High combined',
    gsiHistoricalSlides: 'GSI historical slides',
    searchSlidesPlaceholder: 'Search slide name, road, or ID...',
    globalRfImportance: 'Global RF importance',
    rfLayer: 'RF layer',
    basemapDark: 'Dark',
    basemapSatellite: 'Satellite',
    basemapStreet: 'Street',
    resetView: 'Reset',
    clickMapHint: 'Click any pixel or GSI marker to inspect',
    staticTerrainLabel: 'Static terrain (0 mm)',

    publicFooter: 'LRSS Chamoli District. Live rainfall-adjusted landslide risk guidance. Sign in to access role-specific features.',
    techFooter: 'LRSS Phase-2 (Chamoli). Static terrain susceptibility (0–1) plus empirical I–D rainfall trigger scaling (2013–2025 dated GSI records). 89 lithology polygons remain unmapped (shown transparent).',

    tourSkip: 'Skip',
    tourBack: 'Back',
    tourNext: 'Next',
    tourDone: 'Finish',
    tourStep1Title: '1. Explore the live Chamoli map',
    tourStep1Body: 'Click any pixel on the map to inspect its landslide susceptibility score. Colors update per pixel as rainfall changes.',
    tourStep2Title: '2. Simulate rainfall triggers',
    tourStep2Body: 'Use the 0–250 mm slider and 24h / 48h / 72h buttons to test how heavy rain shifts SAFE, WATCH, and HIGH RISK zones.',
    tourStep3Title: '3. Sign in for your role',
    tourStep3Body: 'Citizens can register and subscribe for location-based alerts. Officers can auto-dispatch alerts and view routes; Admins can audit logs.',
    tourStep4Title: '4. Listen in English, Telugu, or Hindi',
    tourStep4Body: 'Switch languages in the top bar anytime and click the speaker icon to hear the current risk summary aloud.',
  },
  te: {
    district: 'చమోలీ జిల్లా',
    hidePanel: 'సైడ్ ప్యానెల్ దాచు',
    showPanel: 'సైడ్ ప్యానెల్ చూపించు',
    readAloud: 'ప్రమాద సారాంశాన్ని వినండి',
    stopReading: 'చదవడం ఆపు',
    tourButton: 'త్వరిత గైడ్',
    mapped: 'మ్యాప్ చేసినది',

    roleGuest: 'అతిథి',
    roleCitizen: 'పౌరుడు',
    roleOfficer: 'విపత్తు అధికారి',
    roleAdmin: 'అడ్మిన్',

    rainfallTrigger: 'వర్షపాత ట్రిగ్గర్',
    timeWindow: 'సమయ వ్యవధి',
    hours: 'గంటలు',
    totalRainfall: 'మొత్తం వర్షపాతం',
    rate: 'రేటు',
    watch: 'హెచ్చరిక',
    critical: 'క్లిష్టమైన',
    safeBadge: 'తక్కువ / సురక్షితం',
    watchBadge: 'హెచ్చరిక',
    highRiskBadge: 'అధిక ప్రమాదం',
    presetDry: 'పొడి',
    presetLight: 'తేలికపాటి',
    presetHeavy: 'భారీ',
    presetStorm: 'తుఫాను',
    presetExtreme: 'తీవ్రం',
    dryHint: 'ప్రస్తుతం సాధారణ భూభాగ ప్రమాదం మాత్రమే చూపబడుతోంది. స్లైడర్ కదిపి వర్ష ప్రభావాన్ని చూడండి.',

    idHeading: 'వర్షం ఎప్పుడు కొండచరియలను ప్రేరేపిస్తుంది?',
    recall: 'రీకాల్',
    howToRead: 'చదివే విధానం:',
    rainDuration: 'వర్ష వ్యవధి',
    rainfallAxis: 'వర్షపాతం (మిమీ)',
    safeZone: 'సురక్షితం / తక్కువ',
    watchZone: 'హెచ్చరిక',
    highRiskZone: 'అధిక ప్రమాద ప్రాంతం',

    susceptibilityLegend: 'సున్నితత్వం (0–1)',
    veryLow: 'చాలా తక్కువ',
    low: 'తక్కువ',
    moderate: 'మధ్యస్థం',
    high: 'అధికం',
    veryHigh: 'చాలా అధికం',
    gsiSlideRecord: 'GSI కొండచరియ రికార్డు',

    accountHeading: 'ఖాతా',
    alertNotifHeading: 'హెచ్చరిక నోటిఫికేషన్లు',
    opsHeading: 'హెచ్చరికలు, మార్గాలు & భద్రత',
    signIn: 'సైన్ ఇన్',
    register: 'నమోదు',
    backToSignIn: 'సైన్ ఇన్‌కు తిరిగి వెళ్ళండి',
    createAccount: 'పౌర ఖాతా సృష్టించండి',
    signOut: 'సైన్ అవుట్',
    subscribeVillage: 'గ్రామ హెచ్చరికలకు సభ్యత్వం పొందండి',
    subscribe: 'సబ్‌స్క్రైబ్',
    autoDispatch: 'పౌరుల స్థానం ఆధారంగా ఆటో-అలర్ట్ పంపండి',
    sendAlertsAffected: 'ప్రభావిత ప్రాంతాలకు అలర్ట్ పంపండి',
    tabAlerts: 'అలర్ట్‌లు',
    tabRoutes: 'మార్గాలు',
    tabReport: 'రిపోర్ట్',
    tabAudit: 'ఆడిట్',
    roadRisk: 'రోడ్ రిస్క్',
    evacRoute: 'తరలింపు మార్గం',
    reportIncident: 'సంఘటనను నమోదు చేయండి',
    submitReport: 'రిపోర్ట్ పంపండి',
    loadAuditUsers: 'ఆడిట్ లాగ్ & ఖాతాలను లోడ్ చేయి',

    selectedPixel: 'ఎంచుకున్న ప్రాంతం',
    rfSusceptibility: 'RF సున్నితత్వం',
    rainfallTriggeredRisk: 'వర్షపాత ఆధారిత ప్రమాదం',
    closeInspector: 'ఇన్స్పెక్టర్ మూసివేయి',

    areaBreakdown: 'మ్యాప్ చేసిన ప్రాంత విభజన',
    highVeryHighCombined: 'అధిక + చాలా అధిక ప్రమాదం',
    gsiHistoricalSlides: 'GSI పాత కొండచరియలు',
    searchSlidesPlaceholder: 'పేరు, రోడ్డు లేదా ID వెతకండి...',
    globalRfImportance: 'RF కారకాల ప్రాముఖ్యత',
    rfLayer: 'RF లేయర్',
    basemapDark: 'డార్క్',
    basemapSatellite: 'శాటిలైట్',
    basemapStreet: 'స్ట్రీట్',
    resetView: 'రీసెట్',
    clickMapHint: 'వివరాలు చూడటానికి మ్యాప్‌పై క్లిక్ చేయండి',
    staticTerrainLabel: 'స్థిర భూభాగం (0 మిమీ)',

    publicFooter: 'LRSS చమోలీ జిల్లా. వర్షపాతం ఆధారంగా కొండచరియల ప్రమాద సమాచారం. పూర్తి ఫీచర్ల కోసం సైన్ ఇన్ చేయండి.',
    techFooter: 'LRSS ఫేజ్-2 (చమోలీ). స్థిర భూభాగ సున్నితత్వం (0–1) మరియు అనుభవపూర్వక I–D వర్షపాత ట్రిగ్గర్.',

    tourSkip: 'దాటవేయి',
    tourBack: 'వెనుకకు',
    tourNext: 'తరువాత',
    tourDone: 'పూర్తి',
    tourStep1Title: '1. చమోలీ మ్యాప్‌ను అన్వేషించండి',
    tourStep1Body: 'కొండచరియల ప్రమాద స్కోర్ చూడటానికి మ్యాప్‌పై ఎక్కడైనా క్లిక్ చేయండి. వర్షపాతం మారినప్పుడు ప్రతి పిక్సెల్ రంగు మారుతుంది.',
    tourStep2Title: '2. వర్షపాత ప్రభావాన్ని పరీక్షించండి',
    tourStep2Body: '0–250 మిమీ స్లైడర్ మరియు 24h / 48h / 72h బటన్లతో సురక్షిత, హెచ్చరిక మరియు అధిక ప్రమాద ప్రాంతాలను చూడండి.',
    tourStep3Title: '3. మీ పాత్రకు సైన్ ఇన్ చేయండి',
    tourStep3Body: 'పౌరులు నమోదు చేసుకుని అలర్ట్‌లకు సబ్‌స్క్రైబ్ చేయవచ్చు. అధికారులు ప్రభావిత ప్రాంతాలకు అలర్ట్‌లు పంపవచ్చు.',
    tourStep4Title: '4. తెలుగు, హిందీ లేదా ఇంగ్లీష్‌లో వినండి',
    tourStep4Body: 'పై బార్‌లో భాషను మార్చుకుని, స్పీకర్ బటన్ నొక్కి ప్రమాద సారాంశాన్ని వినండి.',
  },
  hi: {
    district: 'चमोली जिला',
    hidePanel: 'साइड पैनल छुपाएं',
    showPanel: 'साइड पैनल दिखाएं',
    readAloud: 'जोखिम सारांश सुनें',
    stopReading: 'पढ़ना बंद करें',
    tourButton: 'त्वरित गाइड',
    mapped: 'मैप किया गया',

    roleGuest: 'अतिथि',
    roleCitizen: 'नागरिक',
    roleOfficer: 'आपदा अधिकारी',
    roleAdmin: 'प्रशासक',

    rainfallTrigger: 'वर्षा ट्रिगर',
    timeWindow: 'समय अवधि',
    hours: 'घंटे',
    totalRainfall: 'कुल वर्षा',
    rate: 'दर',
    watch: 'चेतावनी',
    critical: 'गंभीर',
    safeBadge: 'कम / सुरक्षित',
    watchBadge: 'चेतावनी',
    highRiskBadge: 'उच्च जोखिम',
    presetDry: 'सूखा',
    presetLight: 'हल्की',
    presetHeavy: 'भारी',
    presetStorm: 'तूफ़ान',
    presetExtreme: 'अत्यधिक',
    dryHint: 'केवल स्थिर भूभाग जोखिम दिख रहा है। वर्षा का प्रभाव देखने के लिए स्लाइडर घुमाएं।',

    idHeading: 'बारिश कब भूस्खलन को ट्रिगर करती है?',
    recall: 'रीकॉल',
    howToRead: 'कैसे पढ़ें:',
    rainDuration: 'वर्षा अवधि',
    rainfallAxis: 'वर्षा (मिमी)',
    safeZone: 'सुरक्षित / कम',
    watchZone: 'चेतावनी',
    highRiskZone: 'उच्च जोखिम क्षेत्र',

    susceptibilityLegend: 'संवेदनशीलता (0–1)',
    veryLow: 'बहुत कम',
    low: 'कम',
    moderate: 'मध्यम',
    high: 'उच्च',
    veryHigh: 'बहुत उच्च',
    gsiSlideRecord: 'GSI भूस्खलन रिकॉर्ड',

    accountHeading: 'खाता',
    alertNotifHeading: 'अलर्ट सूचनाएं',
    opsHeading: 'अलर्ट, मार्ग और सुरक्षा',
    signIn: 'साइन इन',
    register: 'पंजीकरण',
    backToSignIn: 'साइन इन पर वापस जाएं',
    createAccount: 'नागरिक खाता बनाएं',
    signOut: 'साइन आउट',
    subscribeVillage: 'गाँव अलर्ट के लिए सदस्यता लें',
    subscribe: 'सब्सक्राइब',
    autoDispatch: 'नागरिक स्थान के आधार पर ऑटो-अलर्ट भेजें',
    sendAlertsAffected: 'प्रभावित क्षेत्रों को अलर्ट भेजें',
    tabAlerts: 'अलर्ट',
    tabRoutes: 'मार्ग',
    tabReport: 'रिपोर्ट',
    tabAudit: 'ऑडिट',
    roadRisk: 'सड़क जोखिम',
    evacRoute: 'निकासी मार्ग',
    reportIncident: 'घटना की रिपोर्ट करें',
    submitReport: 'रिपोर्ट भेजें',
    loadAuditUsers: 'ऑडिट लॉग और खाते लोड करें',

    selectedPixel: 'चयनित स्थान',
    rfSusceptibility: 'RF संवेदनशीलता',
    rainfallTriggeredRisk: 'वर्षा-आधारित जोखिम',
    closeInspector: 'इंस्पेक्टर बंद करें',

    areaBreakdown: 'मैप किए गए क्षेत्र का विवरण',
    highVeryHighCombined: 'उच्च + बहुत उच्च कुल',
    gsiHistoricalSlides: 'GSI ऐतिहासिक भूस्खलन',
    searchSlidesPlaceholder: 'नाम, सड़क या ID खोजें...',
    globalRfImportance: 'RF कारक महत्व',
    rfLayer: 'RF लेयर',
    basemapDark: 'डार्क',
    basemapSatellite: 'सैटेलाइट',
    basemapStreet: 'स्ट्रीट',
    resetView: 'रीसेट',
    clickMapHint: 'विवरण देखने के लिए मानचित्र पर क्लिक करें',
    staticTerrainLabel: 'स्थिर भूभाग (0 मिमी)',

    publicFooter: 'LRSS चमोली जिला। लाइव वर्षा-आधारित भूस्खलन जोखिम जानकारी। अधिक सुविधाओं के लिए साइन इन करें।',
    techFooter: 'LRSS फ़ेज़-2 (चमोली)। स्थिर भूभाग संवेदनशीलता (0–1) और अनुभवजन्य I–D वर्षा ट्रिगर।',

    tourSkip: 'छोड़ें',
    tourBack: 'पीछे',
    tourNext: 'आगे',
    tourDone: 'समाप्त',
    tourStep1Title: '1. चमोली मानचित्र देखें',
    tourStep1Body: 'भूस्खलन जोखिम स्कोर देखने के लिए मानचित्र पर कहीं भी क्लिक करें। वर्षा बदलने पर हर पिक्सेल का रंग बदलता है।',
    tourStep2Title: '2. वर्षा ट्रिगर का परीक्षण करें',
    tourStep2Body: '0–250 मिमी स्लाइडर और 24h / 48h / 72h बटन से सुरक्षित, चेतावनी और उच्च जोखिम क्षेत्र देखें।',
    tourStep3Title: '3. अपनी भूमिका से साइन इन करें',
    tourStep3Body: 'नागरिक पंजीकरण कर स्थान-आधारित अलर्ट ले सकते हैं। अधिकारी अलर्ट भेज सकते हैं और प्रशासक ऑडिट लॉग देख सकते हैं।',
    tourStep4Title: '4. अंग्रेज़ी, तेलुगु या हिंदी में सुनें',
    tourStep4Body: 'ऊपर से भाषा बदलें और स्पीकर बटन दबाकर जोखिम सारांश सुनें।',
  },
};
