import type { LanguageCode } from "./languages";

export interface UiCopy {
  appName: string;
  tagline: string;
  heroLead: string;
  startSpeaking: string;
  listening: string;
  thinking: string;
  searchingSaved: string;
  fetchingLive: string;
  almostReady: string;
  freshlyFetched: string;
  tapToStop: string;
  typeInstead: string;
  send: string;
  yourAnswers: string;
  schemesFound: string;
  noSchemes: string;
  eligible: string;
  likelyEligible: string;
  needsInfo: string;
  notEligible: string;
  documents: string;
  howToApply: string;
  officialPage: string;
  audioGuide: string;
  makeAudioGuide: string;
  playing: string;
  nearbyHelp: string;
  findNearby: string;
  sendWhatsApp: string;
  whatsAppSent: string;
  sendSms: string;
  smsSent: string;
  sendToPhone: string;
  phoneSent: string;
  mobileNumber: string;
  signIn: string;
  signOut: string;
  startOver: string;
  whyThis: string;
  greeting: string;
  history: string;
  profile: string;
  chooseLanguage: string;
  languageNote: string;
  sendTelegram: string;
  telegramAutoNote: string;
  telegramLinkHint: string;
  telegramSendCode: string;
  openInMaps: string;
  kmAway: string;
  officialBadge: string;
  feature1Title: string;
  feature1Body: string;
  feature2Title: string;
  feature2Body: string;
  feature3Title: string;
  feature3Body: string;
  rulesTitle: string;
  rulesBody: string;
  footerNote: string;
}


const en: UiCopy = {
  appName: "GenIndian AI",
  tagline: "Speak. We find your government schemes.",
  heroLead:
    "Tell us about yourself in your own language. We check official rules and send you a spoken guide.",
  startSpeaking: "Tap and speak",
  listening: "Listening…",
  thinking: "Thinking…",
  searchingSaved: "Searching saved schemes…",
  fetchingLive: "Fetching the latest scheme pages from myscheme.gov.in…",
  almostReady: "Almost ready — checking the rules for you…",
  freshlyFetched: "Fresh scheme pages fetched just now",
  tapToStop: "Tap to stop",
  typeInstead: "Or type here",
  send: "Send",
  yourAnswers: "What we understood",
  schemesFound: "Schemes for you",
  noSchemes: "No schemes matched yet. Keep talking and tell us more.",
  eligible: "You qualify",
  likelyEligible: "Likely qualify",
  needsInfo: "Need more details",
  notEligible: "Not for you",
  documents: "Papers to carry",
  howToApply: "How to apply",
  officialPage: "Official page",
  audioGuide: "Your audio guide",
  makeAudioGuide: "Make my audio guide",
  playing: "Playing",
  nearbyHelp: "Help near you",
  findNearby: "Find help near me",
  sendWhatsApp: "Send to my WhatsApp",
  whatsAppSent: "Sent to your WhatsApp",
  sendSms: "Send as SMS",
  smsSent: "SMS sent",
  sendToPhone: "Send to my phone",
  phoneSent: "Sent to your phone",
  mobileNumber: "Mobile number",
  signIn: "Sign in",
  signOut: "Sign out",
  startOver: "Start over",
  whyThis: "Why this result",
  greeting: "How can I help you?",
  history: "History",
  profile: "Profile",
  chooseLanguage: "Choose your language",
  languageNote: "The whole app and every answer will use this language only.",
  sendTelegram: "Send to Telegram",
  telegramAutoNote:
    "Your summary, the 2-minute audio podcast and nearby e-Sevai Maiyam map links go straight to your Telegram chat.",
  telegramLinkHint:
    "To receive the summary, the audio guide and nearby e-Sevai Maiyam links, open",
  telegramSendCode: "and send",
  openInMaps: "Open in Maps",
  kmAway: "km away",
  officialBadge: "Official MyScheme data · Rule-based eligibility",
  feature1Title: "Just speak naturally",
  feature1Body:
    "No forms. Tell us your age, work and need in your own words — we ask only what is still missing.",
  feature2Title: "A spoken guide, not a PDF",
  feature2Body:
    "Get a two-minute audio guide explaining what you get, which papers to carry and how to apply.",
  feature3Title: "Help near your home",
  feature3Body:
    "Find the nearest service centre on the map, and get the summary on Telegram to show there.",
  rulesTitle: "Eligibility is decided by published rules, never guessed",
  rulesBody:
    "Every result shows exactly which rule passed, failed, or still needs information, with a link to the official government page.",
  footerNote: "GenIndian AI · Scheme data from myscheme.gov.in · Always confirm at an official centre",
};


const hi: UiCopy = {
  ...en,
  tagline: "बोलिए। हम आपकी सरकारी योजनाएँ ढूँढते हैं।",
  heroLead:
    "अपनी भाषा में अपने बारे में बताइए। हम सरकारी नियम जाँचकर आपको बोलने वाली गाइड भेजते हैं।",
  startSpeaking: "दबाइए और बोलिए",
  listening: "सुन रहे हैं…",
  thinking: "सोच रहे हैं…",
  searchingSaved: "सहेजी गई योजनाएँ खोज रहे हैं…",
  fetchingLive: "myscheme.gov.in से नए पेज ला रहे हैं…",
  almostReady: "लगभग तैयार — नियम जाँच रहे हैं…",
  freshlyFetched: "अभी-अभी नए योजना पेज लाए गए",
  tapToStop: "रोकने के लिए दबाइए",
  typeInstead: "या यहाँ लिखिए",
  send: "भेजें",
  yourAnswers: "हमने यह समझा",
  schemesFound: "आपके लिए योजनाएँ",
  noSchemes: "अभी कोई योजना नहीं मिली। थोड़ा और बताइए।",
  eligible: "आप पात्र हैं",
  likelyEligible: "शायद पात्र हैं",
  needsInfo: "और जानकारी चाहिए",
  notEligible: "आपके लिए नहीं",
  documents: "ज़रूरी कागज़",
  howToApply: "आवेदन कैसे करें",
  officialPage: "सरकारी पेज",
  audioGuide: "आपकी आवाज़ गाइड",
  makeAudioGuide: "मेरी आवाज़ गाइड बनाइए",
  playing: "चल रहा है",
  nearbyHelp: "आपके पास मदद",
  findNearby: "पास में मदद ढूँढें",
  sendWhatsApp: "मेरे व्हाट्सएप पर भेजें",
  whatsAppSent: "आपके व्हाट्सएप पर भेज दिया",
  sendSms: "SMS के रूप में भेजें",
  smsSent: "SMS भेज दिया",
  sendToPhone: "मेरे फोन पर भेजें",
  phoneSent: "आपके फोन पर भेज दिया",
  mobileNumber: "मोबाइल नंबर",
  signIn: "लॉग इन",

  signOut: "लॉग आउट",
  startOver: "फिर से शुरू",
  whyThis: "यह क्यों",
  greeting: "मैं आपकी क्या मदद कर सकता हूँ?",
  history: "इतिहास",
  profile: "प्रोफ़ाइल",
  chooseLanguage: "अपनी भाषा चुनिए",
  languageNote: "पूरा ऐप और हर जवाब इसी भाषा में रहेगा।",
  sendTelegram: "टेलीग्राम पर भेजें",
  telegramAutoNote:
    "आपका सारांश, 2 मिनट का ऑडियो और पास के ई-सेवा केंद्र के नक्शा लिंक सीधे आपके टेलीग्राम पर जाते हैं।",
  telegramLinkHint: "सारांश, ऑडियो गाइड और पास के केंद्र पाने के लिए खोलिए",
  telegramSendCode: "और भेजिए",
  openInMaps: "नक्शे में खोलें",
  kmAway: "किमी दूर",
};

const ta: UiCopy = {
  ...en,
  tagline: "பேசுங்கள். உங்கள் அரசுத் திட்டங்களை நாங்கள் கண்டுபிடிக்கிறோம்.",
  heroLead:
    "உங்கள் மொழியில் உங்களைப் பற்றி சொல்லுங்கள். அரசு விதிகளைச் சரிபார்த்து ஒலி வழிகாட்டி அனுப்புகிறோம்.",
  startSpeaking: "தட்டி பேசுங்கள்",
  listening: "கேட்கிறோம்…",
  thinking: "யோசிக்கிறோம்…",
  searchingSaved: "சேமித்த திட்டங்களைத் தேடுகிறோம்…",
  fetchingLive: "myscheme.gov.in இலிருந்து புதிய பக்கங்களைப் பெறுகிறோம்…",
  almostReady: "கிட்டத்தட்ட தயார் — விதிகளைச் சரிபார்க்கிறோம்…",
  freshlyFetched: "இப்போது புதிய திட்டப் பக்கங்கள் பெறப்பட்டன",
  tapToStop: "நிறுத்த தட்டுங்கள்",
  typeInstead: "அல்லது இங்கே எழுதுங்கள்",
  send: "அனுப்பு",
  yourAnswers: "நாங்கள் புரிந்தது",
  schemesFound: "உங்களுக்கான திட்டங்கள்",
  noSchemes: "இன்னும் திட்டம் கிடைக்கவில்லை. மேலும் சொல்லுங்கள்.",
  eligible: "நீங்கள் தகுதியானவர்",
  likelyEligible: "தகுதி இருக்கலாம்",
  needsInfo: "மேலும் விவரம் தேவை",
  notEligible: "உங்களுக்கு அல்ல",
  documents: "தேவையான ஆவணங்கள்",
  howToApply: "எப்படி விண்ணப்பிப்பது",
  officialPage: "அரசு பக்கம்",
  audioGuide: "உங்கள் ஒலி வழிகாட்டி",
  makeAudioGuide: "ஒலி வழிகாட்டி உருவாக்கு",
  playing: "ஒலிக்கிறது",
  nearbyHelp: "அருகில் உதவி",
  findNearby: "அருகில் உதவி தேடு",
  sendWhatsApp: "என் வாட்ஸ்அப்பிற்கு அனுப்பு",
  whatsAppSent: "வாட்ஸ்அப்பிற்கு அனுப்பப்பட்டது",
  sendSms: "SMS ஆக அனுப்பு",
  smsSent: "SMS அனுப்பப்பட்டது",
  sendToPhone: "என் கைபேசிக்கு அனுப்பு",
  phoneSent: "கைபேசிக்கு அனுப்பப்பட்டது",
  mobileNumber: "கைபேசி எண்",
  signIn: "உள்நுழை",

  signOut: "வெளியேறு",
  startOver: "மீண்டும் தொடங்கு",
  whyThis: "ஏன் இந்த முடிவு",
  greeting: "நான் உங்களுக்கு எப்படி உதவலாம்?",
  history: "வரலாறு",
  profile: "சுயவிவரம்",
  chooseLanguage: "உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்",
  languageNote: "முழு செயலியும் ஒவ்வொரு பதிலும் இந்த மொழியில் மட்டுமே இருக்கும்.",
  sendTelegram: "டெலிகிராமிற்கு அனுப்பு",
  telegramAutoNote:
    "உங்கள் சுருக்கம், 2 நிமிட ஒலி வழிகாட்டி மற்றும் அருகிலுள்ள இ-சேவை மையம் வரைபட இணைப்புகள் நேரடியாக டெலிகிராமிற்கு அனுப்பப்படும்.",
  telegramLinkHint: "சுருக்கம், ஒலி வழிகாட்டி மற்றும் அருகிலுள்ள மையங்களைப் பெற திறக்கவும்",
  telegramSendCode: "பின் அனுப்பவும்",
  openInMaps: "வரைபடத்தில் திற",
  kmAway: "கி.மீ தொலைவில்",
};

const te: UiCopy = {
  ...en,
  tagline: "మాట్లాడండి. మీ ప్రభుత్వ పథకాలను మేము కనుగొంటాము.",
  heroLead:
    "మీ భాషలో మీ గురించి చెప్పండి. ప్రభుత్వ నిబంధనలు చూసి మాట్లాడే గైడ్ పంపుతాము.",
  startSpeaking: "నొక్కి మాట్లాడండి",
  listening: "వింటున్నాము…",
  thinking: "ఆలోచిస్తున్నాము…",
  tapToStop: "ఆపడానికి నొక్కండి",
  typeInstead: "లేదా ఇక్కడ రాయండి",
  send: "పంపు",
  yourAnswers: "మేము అర్థం చేసుకున్నది",
  schemesFound: "మీ కోసం పథకాలు",
  noSchemes: "ఇంకా పథకం దొరకలేదు. మరికొంత చెప్పండి.",
  eligible: "మీరు అర్హులు",
  likelyEligible: "అర్హత ఉండవచ్చు",
  needsInfo: "మరింత సమాచారం కావాలి",
  notEligible: "మీ కోసం కాదు",
  documents: "కావలసిన పత్రాలు",
  howToApply: "ఎలా దరఖాస్తు చేయాలి",
  officialPage: "ప్రభుత్వ పేజీ",
  audioGuide: "మీ ఆడియో గైడ్",
  makeAudioGuide: "ఆడియో గైడ్ తయారు చేయండి",
  playing: "ప్లే అవుతోంది",
  nearbyHelp: "మీ దగ్గర సహాయం",
  findNearby: "దగ్గరలో సహాయం వెతకండి",
  sendWhatsApp: "నా వాట్సాప్‌కు పంపు",
  whatsAppSent: "వాట్సాప్‌కు పంపాము",
  sendSms: "SMS గా పంపు",
  smsSent: "SMS పంపించబడింది",
  sendToPhone: "నా ఫోన్‌కు పంపు",
  phoneSent: "మీ ఫోన్‌కు పంపించబడింది",
  mobileNumber: "మొబైల్ నంబర్",
  signIn: "సైన్ ఇన్",

  signOut: "సైన్ అవుట్",
  startOver: "మళ్లీ మొదలు",
  whyThis: "ఎందుకు ఈ ఫలితం",
  greeting: "నేను మీకు ఎలా సహాయపడగలను?",
  history: "చరిత్ర",
  profile: "ప్రొఫైల్",
  chooseLanguage: "మీ భాషను ఎంచుకోండి",
  languageNote: "మొత్తం యాప్ మరియు ప్రతి సమాధానం ఈ భాషలోనే ఉంటుంది.",
  sendTelegram: "టెలిగ్రామ్‌కు పంపు",
  telegramAutoNote:
    "మీ సారాంశం, 2 నిమిషాల ఆడియో గైడ్ మరియు దగ్గరి ఇ-సేవా కేంద్రాల మ్యాప్ లింక్‌లు నేరుగా టెలిగ్రామ్‌కు వెళ్తాయి.",
  telegramLinkHint: "సారాంశం, ఆడియో గైడ్ మరియు దగ్గరి కేంద్రాల కోసం తెరవండి",
  telegramSendCode: "మరియు పంపండి",
  openInMaps: "మ్యాప్‌లో తెరవండి",
  kmAway: "కి.మీ దూరం",
};

const bn: UiCopy = {
  ...en,
  tagline: "বলুন। আমরা আপনার সরকারি প্রকল্প খুঁজে দিই।",
  heroLead: "নিজের ভাষায় নিজের কথা বলুন। সরকারি নিয়ম দেখে আমরা কথ্য গাইড পাঠাই।",
  startSpeaking: "চেপে বলুন",
  listening: "শুনছি…",
  thinking: "ভাবছি…",
  tapToStop: "থামাতে চাপুন",
  typeInstead: "অথবা এখানে লিখুন",
  send: "পাঠান",
  schemesFound: "আপনার জন্য প্রকল্প",
  greeting: "আমি আপনাকে কীভাবে সাহায্য করতে পারি?",
};

const kn: UiCopy = {
  ...en,
  tagline: "ಮಾತನಾಡಿ. ನಿಮ್ಮ ಸರ್ಕಾರಿ ಯೋಜನೆಗಳನ್ನು ನಾವು ಹುಡುಕುತ್ತೇವೆ.",
  heroLead: "ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ನಿಮ್ಮ ಬಗ್ಗೆ ಹೇಳಿ. ಸರ್ಕಾರಿ ನಿಯಮ ಪರಿಶೀಲಿಸಿ ಧ್ವನಿ ಮಾರ್ಗದರ್ಶಿ ಕಳುಹಿಸುತ್ತೇವೆ.",
  startSpeaking: "ಒತ್ತಿ ಮಾತನಾಡಿ",
  listening: "ಕೇಳುತ್ತಿದ್ದೇವೆ…",
  thinking: "ಯೋಚಿಸುತ್ತಿದ್ದೇವೆ…",
  tapToStop: "ನಿಲ್ಲಿಸಲು ಒತ್ತಿ",
  typeInstead: "ಅಥವಾ ಇಲ್ಲಿ ಬರೆಯಿರಿ",
  send: "ಕಳುಹಿಸಿ",
  schemesFound: "ನಿಮಗಾಗಿ ಯೋಜನೆಗಳು",
  greeting: "ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?",
};

const ml: UiCopy = {
  ...en,
  tagline: "സംസാരിക്കൂ. നിങ്ങളുടെ സർക്കാർ പദ്ധതികൾ ഞങ്ങൾ കണ്ടെത്തും.",
  heroLead: "നിങ്ങളുടെ ഭാഷയിൽ പറയൂ. സർക്കാർ നിയമങ്ങൾ പരിശോധിച്ച് ശബ്ദ ഗൈഡ് അയക്കാം.",
  startSpeaking: "അമർത്തി സംസാരിക്കൂ",
  listening: "കേൾക്കുന്നു…",
  thinking: "ചിന്തിക്കുന്നു…",
  tapToStop: "നിർത്താൻ അമർത്തുക",
  typeInstead: "അല്ലെങ്കിൽ ഇവിടെ എഴുതൂ",
  send: "അയക്കുക",
  schemesFound: "നിങ്ങൾക്കുള്ള പദ്ധതികൾ",
  greeting: "ഞാൻ എങ്ങനെ സഹായിക്കാം?",
};

const mr: UiCopy = {
  ...en,
  tagline: "बोला. आम्ही तुमच्या सरकारी योजना शोधतो.",
  heroLead: "तुमच्या भाषेत तुमच्याबद्दल सांगा. सरकारी नियम तपासून आम्ही बोलकी मार्गदर्शिका पाठवतो.",
  startSpeaking: "दाबा आणि बोला",
  listening: "ऐकत आहोत…",
  thinking: "विचार करत आहोत…",
  tapToStop: "थांबवण्यासाठी दाबा",
  typeInstead: "किंवा इथे लिहा",
  send: "पाठवा",
  schemesFound: "तुमच्यासाठी योजना",
  greeting: "मी तुमची कशी मदत करू?",
};

const gu: UiCopy = {
  ...en,
  tagline: "બોલો. અમે તમારી સરકારી યોજનાઓ શોધીએ છીએ.",
  heroLead: "તમારી ભાષામાં તમારા વિશે કહો. સરકારી નિયમો તપાસી અમે બોલતી ગાઈડ મોકલીએ છીએ.",
  startSpeaking: "દબાવો અને બોલો",
  listening: "સાંભળી રહ્યા છીએ…",
  thinking: "વિચારી રહ્યા છીએ…",
  tapToStop: "રોકવા દબાવો",
  typeInstead: "અથવા અહીં લખો",
  send: "મોકલો",
  schemesFound: "તમારા માટે યોજનાઓ",
  greeting: "હું તમારી કેવી રીતે મદદ કરું?",
};

const pa: UiCopy = {
  ...en,
  tagline: "ਬੋਲੋ। ਅਸੀਂ ਤੁਹਾਡੀਆਂ ਸਰਕਾਰੀ ਸਕੀਮਾਂ ਲੱਭਦੇ ਹਾਂ।",
  heroLead: "ਆਪਣੀ ਭਾਸ਼ਾ ਵਿੱਚ ਆਪਣੇ ਬਾਰੇ ਦੱਸੋ। ਸਰਕਾਰੀ ਨਿਯਮ ਵੇਖ ਕੇ ਅਸੀਂ ਬੋਲਦੀ ਗਾਈਡ ਭੇਜਦੇ ਹਾਂ।",
  startSpeaking: "ਦਬਾਓ ਤੇ ਬੋਲੋ",
  listening: "ਸੁਣ ਰਹੇ ਹਾਂ…",
  thinking: "ਸੋਚ ਰਹੇ ਹਾਂ…",
  tapToStop: "ਰੋਕਣ ਲਈ ਦਬਾਓ",
  typeInstead: "ਜਾਂ ਇੱਥੇ ਲਿਖੋ",
  send: "ਭੇਜੋ",
  schemesFound: "ਤੁਹਾਡੇ ਲਈ ਸਕੀਮਾਂ",
  greeting: "ਮੈਂ ਤੁਹਾਡੀ ਕਿਵੇਂ ਮਦਦ ਕਰਾਂ?",
};

const od: UiCopy = {
  ...en,
  tagline: "କୁହନ୍ତୁ। ଆମେ ଆପଣଙ୍କ ସରକାରୀ ଯୋଜନା ଖୋଜିଦେବୁ।",
  heroLead: "ନିଜ ଭାଷାରେ ନିଜ ବିଷୟରେ କୁହନ୍ତୁ। ସରକାରୀ ନିୟମ ଯାଞ୍ଚ କରି ଧ୍ୱନି ଗାଇଡ୍ ପଠାଉ।",
  startSpeaking: "ଦବାଇ କୁହନ୍ତୁ",
  listening: "ଶୁଣୁଛୁ…",
  thinking: "ଭାବୁଛୁ…",
  tapToStop: "ବନ୍ଦ କରିବାକୁ ଦବାନ୍ତୁ",
  typeInstead: "କିମ୍ବା ଏଠାରେ ଲେଖନ୍ତୁ",
  send: "ପଠାନ୍ତୁ",
  schemesFound: "ଆପଣଙ୍କ ପାଇଁ ଯୋଜନା",
  greeting: "ମୁଁ ଆପଣଙ୍କୁ କିପରି ସାହାଯ୍ୟ କରିପାରିବି?",
};

export const UI_COPY: Record<LanguageCode, UiCopy> = {
  "en-IN": en,
  "hi-IN": hi,
  "ta-IN": ta,
  "te-IN": te,
  "bn-IN": bn,
  "kn-IN": kn,
  "ml-IN": ml,
  "mr-IN": mr,
  "gu-IN": gu,
  "pa-IN": pa,
  "od-IN": od,
};

export function copyFor(language: LanguageCode): UiCopy {
  return UI_COPY[language] ?? en;
}