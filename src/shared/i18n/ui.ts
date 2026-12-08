/**
 * Shared UI strings. All user-facing text comes from here — no hard-coded
 * English in components. Keep them short: parents read these on small phones.
 * ⚠️ Native-speaker review needed before launch (Tamil + Sinhala).
 */
import type { L3, Lang } from "./locales";
import { SITE_NAME } from "@/shared/brand";

export const ui = {
  chooseMedium: { en: "Choose your medium", si: "මාධ්‍යය තෝරන්න", ta: "மொழி மூலத்தைத் தெரிவுசெய்யுங்கள்" },
  chooseLevel: { en: "Choose exam or grade", si: "විභාගය හෝ ශ්‍රේණිය තෝරන්න", ta: "பரீட்சை அல்லது தரத்தைத் தெரிவுசெய்யுங்கள்" },
  chooseStream: { en: "Choose your stream", si: "විෂය ධාරාව තෝරන්න", ta: "பிரிவைத் தெரிவுசெய்யுங்கள்" },
  chooseGrade: { en: "Choose your grade", si: "ශ්‍රේණිය තෝරන්න", ta: "தரத்தைத் தெரிவுசெய்யுங்கள்" },
  chooseSubject: { en: "Choose a subject", si: "විෂයය තෝරන්න", ta: "பாடத்தைத் தெரிவுசெய்யுங்கள்" },
  alPastPapers: {
    en: "A/L Past Papers",
    si: "උසස් පෙළ පසුගිය ප්‍රශ්න පත්‍ර",
    ta: "உயர் தர கடந்தகால வினாத்தாள்கள்",
  },
  olPastPapers: {
    en: "O/L Past Papers",
    si: "සාමාන්‍ය පෙළ පසුගිය ප්‍රශ්න පත්‍ර",
    ta: "சாதாரண தர கடந்தகால வினாத்தாள்கள்",
  },
  pastPapers: { en: "Past papers", si: "පසුගිය ප්‍රශ්න පත්‍ර", ta: "கடந்தகால வினாத்தாள்கள்" },
  // ── Subject sections (docs/14 R1). "விளக்கங்கள்" REVIEW (docs/13 B2).
  sectionPastPapers: { en: "Past Papers", si: "පසුගිය ප්‍රශ්න පත්‍ර", ta: "கடந்தகால வினாத்தாள்கள்" },
  sectionElaborations: { en: "Elaborations", si: "විවරණ", ta: "விளக்கங்கள்" },
  subjectSections: { en: "Sections", si: "කොටස්", ta: "பகுதிகள்" },
  elabNotes: { en: "Notes", si: "සටහන්", ta: "குறிப்புகள்" },
  elabVideo: { en: "Video", si: "වීඩියෝ", ta: "காணொளி" },
  elabTypes: { en: "Elaboration type", si: "විවරණ වර්ගය", ta: "விளக்க வகை" },
  elabMcqs: { en: "{n} MCQs", si: "MCQ {n}", ta: "{n} MCQ" },
  elabMinutes: { en: "{n} min", si: "මිනි. {n}", ta: "{n} நிமி." },
  elabYears: { en: "Year", si: "වසර", ta: "ஆண்டு" },
  // ── Elaboration cards + viewer (docs/14 R5).
  elabFullscreen: { en: "Full screen", si: "සම්පූර්ණ තිරය", ta: "முழுத் திரை" },
  // ── Frame error page (docs/16 F2). REVIEW ta/si.
  elabErrNoSession: {
    en: "Your sign-in has ended on this device. Please sign in again.",
    si: "මෙම උපාංගයේ ඔබගේ පිවිසුම අවසන් වී ඇත. කරුණාකර නැවත පිවිසෙන්න.",
    ta: "இந்தச் சாதனத்தில் உங்கள் உள்நுழைவு முடிந்துவிட்டது. மீண்டும் உள்நுழையுங்கள்.",
  },
  elabErrDeviceLimit: {
    en: "You were signed out here because this account is now used on 2 other devices. Sign in again to use it on this device.",
    si: "මෙම ගිණුම දැන් වෙනත් උපාංග 2ක භාවිත වන නිසා මෙහි පිවිසුම ඉවත් විය. මෙම උපාංගයේ භාවිතයට නැවත පිවිසෙන්න.",
    ta: "இந்தக் கணக்கு இப்போது வேறு 2 சாதனங்களில் பயன்படுவதால் இங்கே வெளியேற்றப்பட்டீர்கள். இந்தச் சாதனத்தில் பயன்படுத்த மீண்டும் உள்நுழையுங்கள்.",
  },
  elabErrNotOwned: {
    en: "This elaboration is paid. Buy it to open it.",
    si: "මෙම විවරණය මුදල් ගෙවිය යුතු එකකි. විවෘත කිරීමට මිලදී ගන්න.",
    ta: "இந்த விளக்கம் கட்டணத்திற்குரியது. திறக்க வாங்குங்கள்.",
  },
  elabErrNotFound: {
    en: "This elaboration isn't available any more.",
    si: "මෙම විවරණය තවදුරටත් ලබා ගත නොහැක.",
    ta: "இந்த விளக்கம் இப்போது கிடைக்கவில்லை.",
  },
  elabErrRateLimited: {
    en: "Too many requests. Wait a minute and try again.",
    si: "ඉල්ලීම් වැඩියි. මිනිත්තුවක් රැඳී නැවත උත්සාහ කරන්න.",
    ta: "அதிகமான கோரிக்கைகள். ஒரு நிமிடம் காத்திருந்து மீண்டும் முயற்சிக்கவும்.",
  },
  elabErrForbidden: {
    en: "This account can't open this elaboration.",
    si: "මෙම ගිණුමට මෙම විවරණය විවෘත කළ නොහැක.",
    ta: "இந்தக் கணக்கால் இந்த விளக்கத்தைத் திறக்க முடியாது.",
  },
  elabSignInAgain: { en: "Sign in again", si: "නැවත පිවිසෙන්න", ta: "மீண்டும் உள்நுழையுங்கள்" },
  elabPrev: { en: "Previous", si: "පෙර", ta: "முந்தையது" },
  elabNext: { en: "Next", si: "ඊළඟ", ta: "அடுத்தது" },
  elabRelatedPaper: { en: "Related past paper →", si: "අදාළ පසුගිය ප්‍රශ්න පත්‍රය →", ta: "தொடர்புடைய கடந்தகால வினாத்தாள் →" },
  elabPreview: { en: "Preview", si: "පෙරදසුන", ta: "முன்னோட்டம்" },
  elabRecommended: { en: "Recommended", si: "නිර්දේශිත", ta: "பரிந்துரைக்கப்பட்டவை" },
  elabAvailable: { en: "Elaboration →", si: "විවරණය →", ta: "விளக்கம் →" },
  elabLocked: { en: "Buy to open", si: "විවෘත කිරීමට මිලදී ගන්න", ta: "திறக்க வாங்கவும்" },
  viewGrid: { en: "Grid view", si: "ජාල දසුන", ta: "கட்ட காட்சி" },
  viewList: { en: "List view", si: "ලැයිස්තු දසුන", ta: "பட்டியல் காட்சி" },
  viewToggle: { en: "View", si: "දසුන", ta: "காட்சி" },
  // ── Elaboration teaser page (docs/14 R2).
  elabSignInToOpen: { en: "Sign in to open", si: "විවෘත කිරීමට පුරන්න", ta: "திறக்க உள்நுழையவும்" },
  elabOpen: { en: "Open", si: "විවෘත කරන්න", ta: "திற" },
  elabWhatsInside: { en: "What's inside", si: "ඇතුළත ඇති දේ", ta: "உள்ளே என்ன உள்ளது" },
  elabExplains: { en: "Explains this past paper", si: "මෙම පසුගිය ප්‍රශ්න පත්‍රය පැහැදිලි කරයි", ta: "இந்தக் கடந்தகால வினாத்தாளை விளக்குகிறது" },
  elabAllFor: { en: "All {subject} elaborations", si: "සියලු {subject} විවරණ", ta: "அனைத்து {subject} விளக்கங்கள்" },
  elabFreeNote: {
    en: "Free for every student with an account. Sign in to read it in your Library.",
    si: "ගිණුමක් ඇති සෑම සිසුවෙකුටම නොමිලේ. ඔබේ පුස්තකාලයේ කියවීමට පුරන්න.",
    ta: "கணக்கு உள்ள அனைத்து மாணவர்களுக்கும் இலவசம். உங்கள் நூலகத்தில் படிக்க உள்நுழையவும்.",
  },
  elabPaidNote: {
    en: "Buy once and open it any time in your Library, on your phone or computer.",
    si: "එක් වරක් මිලදී ගෙන ඔබේ දුරකථනයෙන් හෝ පරිගණකයෙන් ඕනෑම වේලාවක පුස්තකාලයේ විවෘත කරන්න.",
    ta: "ஒருமுறை வாங்கி, உங்கள் தொலைபேசி அல்லது கணினியில் எப்போது வேண்டுமானாலும் நூலகத்தில் திறக்கலாம்.",
  },
  elabInteractive: { en: "Interactive notes", si: "අන්තර්ක්‍රියාකාරී සටහන්", ta: "ஊடாடும் குறிப்புகள்" },
  elabAnimated: { en: "Animated video lesson", si: "සජීවිකරණ වීඩියෝ පාඩම", ta: "அனிமேஷன் காணொளி பாடம்" },
  elabPdfNotes: { en: "Notes for the Library reader", si: "පුස්තකාල කියවනය සඳහා සටහන්", ta: "நூலக வாசிப்பானுக்கான குறிப்புகள்" },
  elabHubBooks: { en: "Elaboration Books", si: "විවරණ පොත්", ta: "விளக்க நூல்கள்" },
  elabHubVideos: { en: "Elaboration Videos", si: "විවරණ වීඩියෝ", ta: "விளக்கக் காணொளிகள்" },
  elabHubIntro: {
    en: "Every elaboration in your medium, newest first.",
    si: "ඔබේ මාධ්‍යයේ සියලු විවරණ, අලුත්ම ඒවා මුලින්.",
    ta: "உங்கள் மொழிமூலத்திலுள்ள அனைத்து விளக்கங்களும், புதியவை முதலில்.",
  },
  premiumTag: { en: "Premium", si: "ප්‍රිමියම්", ta: "பிரீமியம்" },
  elabCount: { en: "{n} elaborations", si: "විවරණ {n}", ta: "{n} விளக்கங்கள்" },
  elabEmpty: {
    en: "Elaborations for this subject are coming soon.",
    si: "මෙම විෂයට විවරණ ඉක්මනින් එකතු වේ.",
    ta: "இந்தப் பாடத்துக்கான விளக்கங்கள் விரைவில் வரும்.",
  },
  elabNotesEmpty: {
    en: "Elaboration notes for this subject are coming soon.",
    si: "මෙම විෂයට විවරණ සටහන් ඉක්මනින් එකතු වේ.",
    ta: "இந்தப் பாடத்துக்கான விளக்கக் குறிப்புகள் விரைவில் வரும்.",
  },
  elabVideoEmpty: {
    en: "Elaboration videos for this subject are coming soon.",
    si: "මෙම විෂයට විවරණ වීඩියෝ ඉක්මනින් එකතු වේ.",
    ta: "இந்தப் பாடத்துக்கான விளக்கக் காணொளிகள் விரைவில் வரும்.",
  },
  chooseMediumShort: { en: "Choose medium", si: "මාධ්‍යය තෝරන්න", ta: "மொழிமூலத்தைத் தெரிவுசெய்க" },
  back: { en: "Back", si: "ආපසු", ta: "பின்செல்" },
  skipIntro: { en: "Skip ›", si: "මඟ හරින්න ›", ta: "தவிர் ›" },
  home: { en: "Home", si: "මුල් පිටුව", ta: "முகப்பு" },
  download: { en: "Download", si: "බාගන්න", ta: "பதிவிறக்கு" },
  downloadAll: { en: "Download all", si: "සියල්ල බාගන්න", ta: "அனைத்தையும் பதிவிறக்கு" },
  fromYear: { en: "From", si: "සිට", ta: "முதல்" },
  toYear: { en: "To", si: "දක්වා", ta: "வரை" },
  downloadRange: { en: "Download these years", si: "මෙම වසර බාගන්න", ta: "இந்த ஆண்டுகளைப் பதிவிறக்கு" },
  buildPackage: { en: "Make a package", si: "පැකේජයක් සාදන්න", ta: "தொகுப்பை உருவாக்கு" },
  singleYear: { en: "One year", si: "එක් වසරක්", ta: "ஒரு ஆண்டு" },
  yearRange: { en: "Year range", si: "වසර පරාසය", ta: "ஆண்டு வரம்பு" },
  selectSubjects: { en: "Select subjects", si: "විෂයයන් තෝරන්න", ta: "பாடங்களைத் தெரிவுசெய்யுங்கள்" },
  presets: { en: "Quick picks", si: "ඉක්මන් තේරීම්", ta: "விரைவுத் தெரிவுகள்" },
  free: { en: "Free", si: "නොමිලේ", ta: "இலவசம்" },
  paid: { en: "Paid", si: "මුදල් ගෙවා", ta: "கட்டணம்" },
  buy: { en: "Buy", si: "මිලදී ගන්න", ta: "வாங்கு" },
  openInLibrary: { en: "Open in Library", si: "පුස්තකාලයේ විවෘත කරන්න", ta: "நூலகத்தில் திற" },
  price: { en: "Price", si: "මිල", ta: "விலை" },
  owned: { en: "Purchased", si: "මිලදී ගත්", ta: "வாங்கியது" },
  login: { en: "Log in", si: "පිවිසෙන්න", ta: "உள்நுழை" },
  all: { en: "All", si: "සියල්ල", ta: "அனைத்தும்" },
  term: { en: "Term", si: "වාරය", ta: "தவணை" },
  noPapersYet: {
    en: "No papers yet. Check back soon.",
    si: "තවම ප්‍රශ්න පත්‍ර නැත. ඉක්මනින් එකතු වේ.",
    ta: "இன்னும் வினாத்தாள்கள் இல்லை. விரைவில் சேர்க்கப்படும்.",
  },
  preparingZip: { en: "Preparing your ZIP…", si: "ZIP ගොනුව සකසමින්…", ta: "ZIP கோப்பு தயாராகிறது…" },
  zipReady: { en: "Your ZIP is ready", si: "ZIP ගොනුව සූදානම්", ta: "ZIP கோப்பு தயார்" },
  tooManyFiles: {
    en: "Too many files. Choose fewer years or subjects.",
    si: "ගොනු වැඩියි. වසර හෝ විෂය අඩු කරන්න.",
    ta: "கோப்புகள் அதிகம். குறைவான ஆண்டுகள் அல்லது பாடங்களைத் தெரிவுசெய்யுங்கள்.",
  },
  verifyHuman: {
    en: "Please confirm you are human",
    si: "ඔබ මිනිසෙකු බව තහවුරු කරන්න",
    ta: "நீங்கள் மனிதர் என்பதை உறுதிப்படுத்துங்கள்",
  },
  paymentSuccess: { en: "Payment successful", si: "ගෙවීම සාර්ථකයි", ta: "கட்டணம் வெற்றிகரமாகச் செலுத்தப்பட்டது" },
  paymentPending: { en: "Confirming your payment…", si: "ගෙවීම තහවුරු කරමින්…", ta: "கட்டணம் உறுதிப்படுத்தப்படுகிறது…" },
  paymentFailed: { en: "Payment failed", si: "ගෙවීම අසාර්ථකයි", ta: "கட்டணம் தோல்வியடைந்தது" },
  contactUs: { en: "Contact us", si: "අප අමතන්න", ta: "எம்மைத் தொடர்புகொள்ள" },
  size: { en: "Size", si: "ප්‍රමාණය", ta: "அளவு" },
  pages: { en: "Pages", si: "පිටු", ta: "பக்கங்கள்" },
  year: { en: "Year", si: "වර්ෂය", ta: "ஆண்டு" },
  search: { en: "Search", si: "සොයන්න", ta: "தேடு" },
  // ── Global search (docs/16 N1). REVIEW ta/si.
  searchPlaceholder: {
    en: "Search papers, elaborations, subjects…",
    si: "ප්‍රශ්න පත්‍ර, විවරණ, විෂයයන් සොයන්න…",
    ta: "வினாத்தாள்கள், விளக்கங்கள், பாடங்களைத் தேடுங்கள்…",
  },
  searchLabel: { en: "Search the site", si: "වෙබ් අඩවිය සොයන්න", ta: "தளத்தில் தேடுங்கள்" },
  searchGroupPapers: { en: "Past papers", si: "පසුගිය ප්‍රශ්න පත්‍ර", ta: "கடந்தகால வினாத்தாள்கள்" },
  searchGroupElaborations: { en: "Elaborations", si: "විවරණ", ta: "விளக்கங்கள்" },
  searchGroupBooks: { en: "Books", si: "පොත්", ta: "நூல்கள்" },
  searchGroupSubjects: { en: "Subjects", si: "විෂයයන්", ta: "பாடங்கள்" },
  searchSeeAll: { en: "See all results", si: "සියලු ප්‍රතිඵල බලන්න", ta: "எல்லா முடிவுகளையும் பார்க்க" },
  searchNoResults: {
    en: "Nothing found. Try a subject and a year, e.g. “physics 2021”.",
    si: "කිසිවක් හමු නොවීය. විෂයයක් සහ වර්ෂයක් උත්සාහ කරන්න, උදා. “physics 2021”.",
    ta: "எதுவும் கிடைக்கவில்லை. பாடமும் ஆண்டும் தேடுங்கள், எ.கா. “physics 2021”.",
  },
  searchRecent: { en: "Recent searches", si: "මෑත සෙවීම්", ta: "சமீபத்திய தேடல்கள்" },
  searchLoading: { en: "Loading…", si: "පූරණය වෙමින්…", ta: "ஏற்றுகிறது…" },
  searchClear: { en: "Clear", si: "මකන්න", ta: "அழி" },
  searchResultsFor: { en: "Results for “{q}”", si: "“{q}” සඳහා ප්‍රතිඵල", ta: "“{q}” க்கான முடிவுகள்" },

  // ── Phase 3 additions (REVIEW) ─────────────────────────────────────────────
  levelHintAl: {
    en: "Past papers, model papers, books",
    si: "පසුගිය, ආදර්ශ ප්‍රශ්න පත්‍ර, පොත්",
    ta: "கடந்தகால, மாதிரி வினாத்தாள்கள், நூல்கள்",
  },
  levelHintOl: {
    en: "Past papers, term test papers",
    si: "පසුගිය ප්‍රශ්න පත්‍ර, වාර විභාග",
    ta: "கடந்தகால வினாத்தாள்கள், தவணைப் பரீட்சைகள்",
  },
  levelHintGrade: { en: "Term test papers", si: "වාර විභාග ප්‍රශ්න පත්‍ර", ta: "தவணைப் பரீட்சை வினாத்தாள்கள்" },
  storeLink: { en: "Books & Notes", si: "පොත් සහ සටහන්", ta: "நூல்கள் & குறிப்புகள்" },
  grade: { en: "Grade", si: "ශ්‍රේණිය", ta: "தரம்" },
  subjectsHeading: { en: "{name} — Subjects", si: "{name} විෂයයන්", ta: "{name} — பாடங்கள்" },
  comingSoon: { en: "Coming soon", si: "ළඟදීම", ta: "விரைவில் வரும்" },
  papersCount: { en: "{n} papers", si: "ප්‍රශ්න පත්‍ර {n}", ta: "{n} வினாத்தாள்கள்" },
  papersCountYears: {
    en: "{n} papers · {years}",
    si: "ප්‍රශ්න පත්‍ර {n} · {years}",
    ta: "{n} வினாத்தாள்கள் · {years}",
  },
  papersByYear: {
    en: "{subject} papers by year",
    si: "{subject} ප්‍රශ්න පත්‍ර වසර අනුව",
    ta: "{subject} வினாத்தாள்கள் ஆண்டு வாரியாக",
  },
  subjectsCount: { en: "{n} subjects", si: "විෂයයන් {n}", ta: "{n} பாடங்கள்" },
  filesCount: { en: "~{n} files", si: "ගොනු ~{n}", ta: "~{n} கோப்புகள்" },
  coreSubjects: { en: "Core subjects", si: "මූලික විෂයයන්", ta: "கட்டாயப் பாடங்கள்" },
  basketSubjects: { en: "Basket subjects", si: "කාණ්ඩ විෂයයන්", ta: "தெரிவுப் பாடங்கள்" },
  custom: { en: "Custom", si: "තෝරන්න", ta: "சொந்தத் தெரிவு" },
  downloadZip: { en: "Download ZIP", si: "ZIP බාගන්න", ta: "ZIP பதிவிறக்கு" },
  lastNYears: { en: "Last {n} years", si: "පසුගිය වසර {n}", ta: "கடந்த {n} ஆண்டுகள்" },
  allYears: { en: "All years", si: "සියලු වසර", ta: "எல்லா ஆண்டுகளும்" },
  close: { en: "Close", si: "වසන්න", ta: "மூடு" },
  terms: { en: "Terms", si: "නියමයන්", ta: "நிபந்தனைகள்" },
  privacy: { en: "Privacy", si: "රහස්‍යතාව", ta: "தனியுரிமை" },
  footerNavigation: { en: "Footer", si: "පාදක සබැඳි", ta: "அடிப்பகுதி இணைப்புகள்" },
  /** English in every language (docs/11 §5); the ANNEK logo follows it. */
  developedBy: { en: "Developed by", si: "Developed by", ta: "Developed by" },
  businessDetails: { en: "Business details", si: "ව්‍යාපාර විස්තර", ta: "வணிக விவரங்கள்" },
  addressLabel: { en: "Address", si: "ලිපිනය", ta: "முகவரி" },
  phoneShort: { en: "Phone", si: "දුරකථනය", ta: "தொலைபேசி" },
  payhereBannerAlt: {
    en: "Payments are processed securely by PayHere: cards, mobile wallets and internet banking",
    si: "ගෙවීම් PayHere මගින් ආරක්ෂිතව සකසනු ලැබේ: කාඩ්පත්, ජංගම පසුම්බි සහ අන්තර්ජාල බැංකුකරණය",
    ta: "கொடுப்பனவுகள் PayHere மூலம் பாதுகாப்பாகச் செயலாக்கப்படுகின்றன: அட்டைகள், கைபேசி பணப்பைகள் மற்றும் இணைய வங்கி",
  },
  breadcrumb: { en: "Breadcrumb", si: "මාර්ගය", ta: "வழிச்சுவடு" },
  language: { en: "Language", si: "භාෂාව", ta: "மொழி" },
  notFoundTitle: { en: "Page not found", si: "පිටුව හමු නොවීය", ta: "பக்கம் கிடைக்கவில்லை" },

  // ── Phase 4: auth, contact, policies (REVIEW) ─────────────────────────────
  tooManyRequests: {
    en: "Too many tries. Please wait a little and try again.",
    si: "උත්සාහයන් වැඩියි. ටික වේලාවකින් නැවත උත්සාහ කරන්න.",
    ta: "அதிக முயற்சிகள். சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும்.",
  },
  alreadyOwned: {
    en: "You already own this item — open it from your Library.",
    si: "ඔබ මෙම අයිතමය දැනටමත් හිමි කරගෙන ඇත — ඔබේ පුස්තකාලයෙන් විවෘත කරන්න.",
    ta: "இந்த உருப்படி ஏற்கனவே உங்களிடம் உள்ளது — உங்கள் நூலகத்தில் திறக்கவும்.",
  },
  errorGeneric: {
    en: "Something went wrong. Please try again.",
    si: "යමක් වැරදුණා. නැවත උත්සාහ කරන්න.",
    ta: "ஏதோ தவறு நடந்தது. மீண்டும் முயற்சிக்கவும்.",
  },
  continueWithGoogle: { en: "Continue with Google", si: "Google සමඟ ඉදිරියට", ta: "Google மூலம் தொடரவும்" },
  emailMeCode: { en: "Email me a code", si: "මට කේතයක් ඊමේල් කරන්න", ta: "எனக்குக் குறியீட்டை அனுப்புங்கள்" },
  or: { en: "or", si: "හෝ", ta: "அல்லது" },
  emailLabel: { en: "Email", si: "ඊමේල්", ta: "மின்னஞ்சல்" },
  invalidEmail: { en: "Enter a valid email.", si: "වලංගු ඊමේල් එකක් ඇතුළත් කරන්න.", ta: "சரியான மின்னஞ்சலை உள்ளிடவும்." },
  codeSentTo: {
    en: "We sent a 6-digit code to {email}",
    si: "{email} වෙත ඉලක්කම් 6ක කේතයක් යැව්වා",
    ta: "{email} க்கு 6 இலக்கக் குறியீட்டை அனுப்பினோம்",
  },
  codeLabel: { en: "6-digit code", si: "ඉලක්කම් 6ක කේතය", ta: "6 இலக்கக் குறியீடு" },
  invalidCode: {
    en: "That code is wrong or has expired.",
    si: "කේතය වැරදියි හෝ කල් ඉකුත් වී ඇත.",
    ta: "குறியீடு தவறானது அல்லது காலாவதியானது.",
  },
  useDifferentEmail: { en: "Use a different email", si: "වෙනත් ඊමේල් එකක්", ta: "வேறு மின்னஞ்சல்" },
  studentLoginTitle: { en: "Sign in to your student account", si: "ශිෂ්‍ය ගිණුමට ඇතුළු වන්න", ta: "மாணவர் கணக்கில் உள்நுழைக" },
  studentLoginHint: { en: "Use Google or get a one-time code by email.", si: "Google හෝ ඊමේල් එක්වර කේතයක් භාවිතා කරන්න.", ta: "Google அல்லது மின்னஞ்சல் ஒருமுறை குறியீட்டைப் பயன்படுத்தவும்." },
  // ── Sign in | Sign up (docs/13 B4, docs/14 R2)
  signInTab: { en: "Sign in", si: "පිවිසෙන්න", ta: "உள்நுழை" },
  signUpTab: { en: "Sign up", si: "ලියාපදිංචි වන්න", ta: "பதிவுசெய்" },
  // ── Profile menu, profile card, Saved (docs/13 B5)
  navSignIn: { en: "Sign in", si: "පුරන්න", ta: "உள்நுழை" },
  navSignOut: { en: "Sign out", si: "ඉවත් වන්න", ta: "வெளியேறு" },
  navSaved: { en: "Saved", si: "සුරැකි", ta: "சேமித்தவை" },
  profileMenu: { en: "Your profile", si: "ඔබේ පැතිකඩ", ta: "உங்கள் சுயவிவரம்" },
  savedEmpty: {
    en: "Nothing saved yet. Tap the heart on an elaboration to keep it here.",
    si: "තවම කිසිවක් සුරැක නැත. විවරණයක හදවත තට්ටු කර එය මෙහි තබාගන්න.",
    ta: "இன்னும் எதுவும் சேமிக்கப்படவில்லை. ஒரு விளக்கத்தில் இதயத்தைத் தட்டி இங்கே வைத்திருங்கள்.",
  },
  saveItem: { en: "Save", si: "සුරකින්න", ta: "சேமி" },
  savedState: { en: "Saved", si: "සුරැකිණි", ta: "சேமிக்கப்பட்டது" },
  removeSaved: { en: "Remove", si: "ඉවත් කරන්න", ta: "நீக்கு" },
  buyToSave: { en: "Buy to save", si: "සුරැකීමට මිලදී ගන්න", ta: "சேமிக்க வாங்கவும்" },
  ownedCount: { en: "{n} in Library", si: "පුස්තකාලයේ {n}", ta: "நூலகத்தில் {n}" },
  savedCount: { en: "{n} saved", si: "සුරැකි {n}", ta: "{n} சேமிப்பு" },
  authTabs: { en: "Sign in or sign up", si: "පිවිසීම හෝ ලියාපදිංචිය", ta: "உள்நுழைவு அல்லது பதிவு" },
  firstSignInNote: {
    en: "New here? Your first sign-in creates your account.",
    si: "අලුත්ද? ඔබගේ පළමු පිවිසීමෙන් ගිණුම සෑදේ.",
    ta: "புதியவரா? முதல் முறை உள்நுழையும்போது உங்கள் கணக்கு உருவாகும்.",
  },
  signUpTitle: { en: "Create your free student account", si: "නොමිලේ ශිෂ්‍ය ගිණුමක් සාදන්න", ta: "இலவச மாணவர் கணக்கை உருவாக்குங்கள்" },
  signUpHint: {
    en: "Tell us a little about you, then continue with Google or an email code.",
    si: "ඔබ ගැන ටිකක් කියා, Google හෝ ඊමේල් කේතයකින් ඉදිරියට යන්න.",
    ta: "உங்களைப் பற்றி சிறிது கூறி, Google அல்லது மின்னஞ்சல் குறியீட்டுடன் தொடருங்கள்.",
  },
  fullNameLabel: { en: "Full name", si: "සම්පූර්ණ නම", ta: "முழுப் பெயர்" },
  studyingFor: { en: "Studying for", si: "හදාරන්නේ", ta: "கற்பது" },
  gradeOptional: { en: "Grade (optional)", si: "ශ්‍රේණිය (අත්‍යවශ්‍ය නොවේ)", ta: "தரம் (விரும்பினால்)" },
  streamOptional: { en: "Stream (optional)", si: "විෂය ධාරාව (අත්‍යවශ්‍ය නොවේ)", ta: "பிரிவு (விரும்பினால்)" },
  nameRequired: { en: "Please enter your name.", si: "කරුණාකර ඔබගේ නම ඇතුළත් කරන්න.", ta: "உங்கள் பெயரை உள்ளிடுங்கள்." },
  settingUpAccount: { en: "Setting up your account…", si: "ඔබගේ ගිණුම සකසමින්…", ta: "உங்கள் கணக்கு அமைக்கப்படுகிறது…" },
  accountTitle: { en: "Your account", si: "ඔබගේ ගිණුම", ta: "உங்கள் கணக்கு" },
  myLibrary: { en: "My Library", si: "මගේ පුස්තකාලය", ta: "எனது நூலகம்" },
  profileName: { en: "Name", si: "නම", ta: "பெயர்" },
  profileEmail: { en: "Email", si: "ඊමේල්", ta: "மின்னஞ்சல்" },
  profileSaveFailed: { en: "Unable to save profile.", si: "පැතිකඩ සුරැකිය නොහැක.", ta: "சுயவிவரத்தைச் சேமிக்க முடியவில்லை." },
  accountDeleteFailed: { en: "Unable to delete account.", si: "ගිණුම මැකිය නොහැක.", ta: "கணக்கை நீக்க முடியவில்லை." },
  currentDevice: { en: "current", si: "වත්මන්", ta: "தற்போதைய" },
  unknownDevice: { en: "Unknown device", si: "නොදන්නා උපාංගය", ta: "தெரியாத சாதனம்" },
  saveProfile: { en: "Save profile", si: "පැතිකඩ සුරකින්න", ta: "சுயவிவரத்தைச் சேமிக்கவும்" },
  preferredMedium: { en: "Preferred medium", si: "කැමති මාධ්‍යය", ta: "விருப்பமான மொழிமூலம்" },
  gradeLevel: { en: "Grade / level (optional)", si: "ශ්‍රේණිය (විකල්ප)", ta: "தரம் (விருப்பத்தேர்வு)" },
  activeDevices: { en: "Active devices (up to 2)", si: "සක්‍රිය උපාංග (2 දක්වා)", ta: "செயலில் உள்ள சாதனங்கள் (அதிகபட்சம் 2)" },
  signOutDevice: { en: "Sign out", si: "ඉවත් වන්න", ta: "வெளியேறு" },
  deleteAccount: { en: "Delete account", si: "ගිණුම මකන්න", ta: "கணக்கை நீக்கு" },
  deleteAccountConfirm: { en: "Delete your student account? Your purchase records will be retained, but library access will end.", si: "ශිෂ්‍ය ගිණුම මකන්නද? මිලදී ගැනීමේ වාර්තා තබා ගන්නා නමුත් පුස්තකාල ප්‍රවේශය අවසන් වේ.", ta: "மாணவர் கணக்கை நீக்கவா? வாங்கிய பதிவுகள் வைக்கப்படும்; நூலக அணுகல் முடிவடையும்." },
  profileSaved: { en: "Profile saved.", si: "පැතිකඩ සුරකින ලදී.", ta: "சுயவிவரம் சேமிக்கப்பட்டது." },
  licensedPages: { en: "Licensed for {name}. Pages are watermarked. Web browsers cannot prevent screenshots or recording.", si: "{name} සඳහා බලපත්‍ර ලබා ඇත. පිටු ජල සලකුණු කර ඇත. තිර රූ හෝ පටිගත කිරීම බ්‍රවුසරයකින් වැළැක්විය නොහැක.", ta: "{name}க்காக உரிமம் பெற்றது. பக்கங்களில் நீர்முத்திரை உள்ளது. திரைப்பிடிப்பையோ பதிவையோ உலாவியில் தடுக்க முடியாது." },
  continueReading: { en: "Continue p. {page}", si: "පිටුව {page} සිට ඉදිරියට", ta: "தொடரவும் ப. {page}" },
  pageLabel: { en: "Page", si: "පිටුව", ta: "பக்கம்" },
  pageOf: { en: "of", si: "න්", ta: "இல்" },
  previousPage: { en: "Previous page", si: "පෙර පිටුව", ta: "முந்தைய பக்கம்" },
  nextPage: { en: "Next page", si: "ඊළඟ පිටුව", ta: "அடுத்த பக்கம்" },
  pageUnavailable: { en: "This page is unavailable.", si: "මෙම පිටුව ලබාගත නොහැක.", ta: "இந்தப் பக்கம் கிடைக்கவில்லை." },
  pageLimitReached: { en: "Page limit reached. Try again later.", si: "පිටු සීමාවට ළඟා වී ඇත. පසුව නැවත උත්සාහ කරන්න.", ta: "பக்க வரம்பை அடைந்துவிட்டீர்கள். பின்னர் மீண்டும் முயற்சிக்கவும்." },
  progressSaveFailed: { en: "Reading progress could not be saved.", si: "කියවීමේ ප්‍රගතිය සුරැකිය නොහැකි විය.", ta: "வாசிப்பு முன்னேற்றத்தைச் சேமிக்க முடியவில்லை." },
  readerPaused: { en: "Page hidden while this tab is inactive.", si: "මෙම පටිත්ත අක්‍රියව ඇති විට පිටුව සඟවා ඇත.", ta: "இந்தத் தாவல் செயலற்ற நிலையில் இருக்கும்போது பக்கம் மறைக்கப்படும்." },
  zoomIn: { en: "Zoom in", si: "විශාල කරන්න", ta: "பெரிதாக்கு" },
  zoomOut: { en: "Zoom out", si: "කුඩා කරන්න", ta: "சிறிதாக்கு" },
  darkMode: { en: "Dark mode", si: "අඳුරු මාදිලිය", ta: "இருண்ட பயன்முறை" },
  noLibraryItems: { en: "Your purchased books will appear here.", si: "ඔබ මිලදී ගත් පොත් මෙහි පෙන්වනු ඇත.", ta: "நீங்கள் வாங்கிய புத்தகங்கள் இங்கே தோன்றும்." },
  libraryReceiptHint: { en: "A receipt and Library link have been sent to your email.", si: "රිසිට්පත සහ පුස්තකාල සබැඳිය ඔබගේ ඊමේල් වෙත යවා ඇත.", ta: "ரசீதும் நூலக இணைப்பும் உங்கள் மின்னஞ்சலுக்கு அனுப்பப்பட்டுள்ளன." },
  paidDownloadRetired: { en: "Paid downloads are no longer available. Sign in to read in your Library.", si: "ගෙවූ බාගැනීම් තවදුරටත් නොමැත. පුස්තකාලයේ කියවීමට ඇතුළු වන්න.", ta: "கட்டண பதிவிறக்கங்கள் இனி கிடையாது. நூலகத்தில் படிக்க உள்நுழைக." },
  contactIntro: {
    en: "Questions about papers, books or payments? Write to us.",
    si: "ප්‍රශ්න පත්‍ර, පොත් හෝ ගෙවීම් ගැන ප්‍රශ්න? අපට ලියන්න.",
    ta: "வினாத்தாள்கள், நூல்கள் அல்லது கட்டணம் பற்றிய கேள்விகளா? எமக்கு எழுதுங்கள்.",
  },
  yourName: { en: "Your name", si: "ඔබේ නම", ta: "உங்கள் பெயர்" },
  message: { en: "Message", si: "පණිවිඩය", ta: "செய்தி" },
  send: { en: "Send", si: "යවන්න", ta: "அனுப்பு" },
  messageSent: {
    en: "Thank you! We will reply soon.",
    si: "ස්තූතියි! ඉක්මනින් පිළිතුරු දෙන්නෙමු.",
    ta: "நன்றி! விரைவில் பதிலளிப்போம்.",
  },
  termsTitle: { en: "Terms of use", si: "භාවිත නියමයන්", ta: "பயன்பாட்டு நிபந்தனைகள்" },
  privacyTitle: { en: "Privacy policy", si: "රහස්‍යතා ප්‍රතිපත්තිය", ta: "தனியுரிமைக் கொள்கை" },
  refundTitle: {
    en: "Refund & Return Policy",
    si: "මුදල් ආපසු ගෙවීම් සහ ආපසු භාරදීමේ ප්‍රතිපත්තිය",
    ta: "பணத்திருப்பம் மற்றும் திருப்பி அனுப்புதல் கொள்கை",
  },
  legalEnglishOnly: {
    en: "",
    si: "මෙම පිටුව දැනට ඉංග්‍රීසියෙන් පමණි.",
    ta: "இந்தப் பக்கம் தற்போது ஆங்கிலத்தில் மட்டுமே உள்ளது.",
  },
  lastUpdated: { en: "Last updated", si: "අවසන් යාවත්කාලීනය", ta: "கடைசியாகப் புதுப்பிக்கப்பட்டது" },

  // ── Phase 5: downloads & packages (REVIEW) ─────────────────────────────────
  downloadLimitReached: {
    en: "You have used all downloads for this purchase. Please contact {email}.",
    si: "මෙම මිලදී ගැනීමේ සියලු බාගැනීම් භාවිත කර ඇත. කරුණාකර {email} අමතන්න.",
    ta: "இந்தக் கொள்வனவுக்கான அனைத்துப் பதிவிறக்கங்களும் பயன்படுத்தப்பட்டன. {email} ஐத் தொடர்புகொள்ளவும்.",
  },
  narrowRange: {
    en: "Too many files. Choose fewer years or subjects.",
    si: "ගොනු වැඩියි. වසර හෝ විෂය අඩු කරන්න.",
    ta: "கோப்புகள் அதிகம். குறைவான ஆண்டுகள் அல்லது பாடங்களைத் தெரிவுசெய்யுங்கள்.",
  },
  preparingHint: {
    en: "This can take up to a minute the first time.",
    si: "පළමු වතාවට විනාඩියක් පමණ ගත විය හැක.",
    ta: "முதல் முறை ஒரு நிமிடம் வரை ஆகலாம்.",
  },
  buySeparately: {
    en: "Not in the ZIP (paid) — buy separately:",
    si: "ZIP එකේ නැත (මුදල් ගෙවා) — වෙන වෙනම මිලදී ගන්න:",
    ta: "ZIP இல் இல்லை (கட்டணம்) — தனியாக வாங்கவும்:",
  },
  noFreeInRange: {
    en: "No free papers for this selection yet.",
    si: "මෙම තේරීමට තවම නොමිලේ ප්‍රශ්න පත්‍ර නැත.",
    ta: "இந்தத் தெரிவுக்கு இன்னும் இலவச வினாத்தாள்கள் இல்லை.",
  },
  downloadAgain: { en: "Download again", si: "නැවත බාගන්න", ta: "மீண்டும் பதிவிறக்கு" },
  downloadsLeft: { en: "{n} downloads left", si: "බාගැනීම් {n}ක් ඉතිරියි", ta: "{n} பதிவிறக்கங்கள் மீதம்" },

  // ── Phase 6: page counts (REVIEW: si/ta singular forms) ────────────────────
  pageCountOne: { en: "{n} page", si: "පිටුව {n}", ta: "{n} பக்கம்" },
  pageCountMany: { en: "{n} pages", si: "පිටු {n}", ta: "{n} பக்கங்கள்" },

  // ── Phase 7: store, checkout, account (REVIEW) ─────────────────────────────
  subjectLabel: { en: "Subject", si: "විෂයය", ta: "பாடம்" },
  mediumLabel: { en: "Medium", si: "මාධ්‍යය", ta: "மொழிமூலம்" },
  noBooksYet: { en: "No books here yet.", si: "තවම මෙහි පොත් නැත.", ta: "இங்கு இன்னும் நூல்கள் இல்லை." },
  // ── Books store & detail (docs/11 §4)
  storeIntro: {
    en: `Read in your ${SITE_NAME} Library on web and app. Watermarked, no downloads.`,
    si: `වෙබ් අඩවියේ සහ ඇප් එකේ ඔබේ ${SITE_NAME} පුස්තකාලයේ කියවන්න. ජල සලකුණු සහිතයි, බාගත කිරීම් නැත.`,
    ta: `இணையத்திலும் ஆப்பிலும் உங்கள் ${SITE_NAME} நூலகத்தில் படியுங்கள். நீர்க்குறியிடப்பட்டது, பதிவிறக்கம் இல்லை.`,
  },
  searchBooks: { en: "Search books", si: "පොත් සොයන්න", ta: "நூல்களைத் தேடுங்கள்" },
  sortLabel: { en: "Sort", si: "පිළිවෙළ", ta: "வரிசை" },
  sortNewest: { en: "Newest", si: "අලුත්ම", ta: "புதியவை" },
  sortPriceLow: { en: "Price: low to high", si: "මිල: අඩු සිට වැඩි", ta: "விலை: குறைவு முதல் அதிகம்" },
  levelLabel: { en: "Level", si: "මට්ටම", ta: "நிலை" },
  clearFilters: { en: "Clear filters", si: "පෙරහන් ඉවත් කරන්න", ta: "வடிகட்டிகளை அழி" },
  noBooksMatch: {
    en: "No books match these filters yet.",
    si: "මෙම පෙරහන්වලට ගැළපෙන පොත් තවම නැත.",
    ta: "இந்த வடிகட்டிகளுக்குப் பொருந்தும் நூல்கள் இன்னும் இல்லை.",
  },
  browseFreePapers: { en: "Browse free past papers", si: "නොමිලේ ප්‍රශ්න පත්‍ර බලන්න", ta: "இலவச வினாத்தாள்களைப் பாருங்கள்" },
  bookRibbon: { en: "BOOK", si: "පොත", ta: "நூல்" },
  getReadWebApp: { en: "Read on the web and in the app", si: "වෙබ් අඩවියේ සහ ඇප් එකේ කියවන්න", ta: "இணையத்திலும் ஆப்பிலும் படிக்கலாம்" },
  getWatermarkedToYou: { en: "Watermarked to you", si: "ඔබේ නමින් ජල සලකුණු කර ඇත", ta: "உங்கள் பெயரில் நீர்க்குறியிடப்பட்டது" },
  getTwoDevices: { en: "Up to 2 devices", si: "උපාංග 2ක් දක්වා", ta: "2 சாதனங்கள் வரை" },
  getRefund: {
    en: "Refund if unopened within 7 days",
    si: "විවෘත නොකළහොත් දින 7ක් ඇතුළත මුදල් ආපසු",
    ta: "திறக்காவிட்டால் 7 நாட்களுக்குள் பணம் திரும்பப் பெறலாம்",
  },
  relatedBooks: { en: "Related books", si: "අදාළ පොත්", ta: "தொடர்புடைய நூல்கள்" },
  buyWithPayhere: { en: "Buy with PayHere", si: "PayHere මගින් මිලදී ගන්න", ta: "PayHere மூலம் வாங்கவும்" },
  whatYouGet: { en: "What you get", si: "ඔබට ලැබෙන දේ", ta: "உங்களுக்குக் கிடைப்பவை" },
  getWatermarked: {
    en: "A personal PDF with your name on every page",
    si: "සෑම පිටුවකම ඔබේ නම සහිත පුද්ගලික PDF එකක්",
    ta: "ஒவ்வொரு பக்கத்திலும் உங்கள் பெயருடன் தனிப்பட்ட PDF",
  },
  getDownloads: { en: "Up to {n} downloads", si: "බාගැනීම් {n}ක් දක්වා", ta: "{n} பதிவிறக்கங்கள் வரை" },
  getLifetime: {
    en: "Download link sent to your email — no account needed",
    si: "බාගැනීමේ සබැඳිය ඔබේ ඊමේල් එකට — ගිණුමක් අවශ්‍ය නැත",
    ta: "பதிவிறக்க இணைப்பு உங்கள் மின்னஞ்சலுக்கு — கணக்கு தேவையில்லை",
  },
  refundNote: {
    en: "Refunds only if the file is faulty or not delivered.",
    si: "ගොනුව දෝෂ සහිත හෝ නොලැබුණොත් පමණක් මුදල් ආපසු.",
    ta: "கோப்பு பழுதானால் அல்லது கிடைக்காவிட்டால் மட்டுமே பணம் திருப்பப்படும்.",
  },
  checkoutTitle: { en: "Checkout", si: "ගෙවීම", ta: "கொடுப்பனவு" },
  payWithPayhere: { en: "Pay {price} with PayHere", si: "PayHere මගින් {price} ගෙවන්න", ta: "PayHere மூலம் {price} செலுத்துங்கள்" },
  redirectingToPayhere: { en: "Taking you to PayHere…", si: "PayHere වෙත යොමු කරමින්…", ta: "PayHere க்கு அழைத்துச் செல்கிறோம்…" },
  paymentCancelled: { en: "Payment cancelled", si: "ගෙවීම අවලංගු කළා", ta: "கொடுப்பனவு ரத்துசெய்யப்பட்டது" },
  paymentCancelledHint: {
    en: "No money was taken. You can try again any time.",
    si: "මුදල් අය කර නැත. ඕනෑම වෙලාවක නැවත උත්සාහ කළ හැක.",
    ta: "பணம் எடுக்கப்படவில்லை. எப்போது வேண்டுமானாலும் மீண்டும் முயற்சிக்கலாம்.",
  },
  tryAgain: { en: "Try again", si: "නැවත උත්සාහ කරන්න", ta: "மீண்டும் முயற்சிக்கவும்" },
  paymentPendingHint: {
    en: "This can take a minute. We will also email you the download link.",
    si: "මෙයට විනාඩියක් ගත විය හැක. බාගැනීමේ සබැඳිය ඊමේල් මගින්ද එවනු ලැබේ.",
    ta: "இதற்கு ஒரு நிமிடம் ஆகலாம். பதிவிறக்க இணைப்பை மின்னஞ்சலிலும் அனுப்புவோம்.",
  },
  orderLabel: { en: "Order", si: "ඇණවුම", ta: "கட்டளை" },
  securedByPayhere: {
    en: "Payments are processed securely by PayHere.",
    si: "ගෙවීම් PayHere මගින් ආරක්ෂිතව සිදු කෙරේ.",
    ta: "கொடுப்பனவுகள் PayHere மூலம் பாதுகாப்பாகச் செயலாக்கப்படுகின்றன.",
  },

  // ── Guest checkout + emailed download links (REVIEW) ───────────────────────
  firstNameLabel: { en: "First name", si: "මුල් නම", ta: "முதல் பெயர்" },
  lastNameLabel: { en: "Last name", si: "වාසගම", ta: "குடும்பப் பெயர்" },
  phoneLabel: { en: "Mobile number", si: "ජංගම දුරකථන අංකය", ta: "கைபேசி இலக்கம்" },
  checkoutHint: {
    en: "No account needed. We email your download link to this address.",
    si: "ගිණුමක් අවශ්‍ය නැත. බාගැනීමේ සබැඳිය මෙම ඊමේල් ලිපිනයට එවනු ලැබේ.",
    ta: "கணக்கு தேவையில்லை. பதிவிறக்க இணைப்பை இந்த மின்னஞ்சலுக்கு அனுப்புவோம்.",
  },
  checkDetails: {
    en: "Please check your name, email and mobile number.",
    si: "කරුණාකර ඔබේ නම, ඊමේල් සහ ජංගම අංකය පරීක්ෂා කරන්න.",
    ta: "உங்கள் பெயர், மின்னஞ்சல் மற்றும் கைபேசி இலக்கத்தைச் சரிபார்க்கவும்.",
  },
  saveLinkOnce: {
    en: "This button is shown only once here. The same link is in your email.",
    si: "මෙම බොත්තම මෙහි පෙන්වන්නේ එක් වරක් පමණි. එම සබැඳිය ඔබේ ඊමේල් එකේද ඇත.",
    ta: "இந்தப் பொத்தான் இங்கு ஒரு முறை மட்டுமே காட்டப்படும். அதே இணைப்பு உங்கள் மின்னஞ்சலிலும் உள்ளது.",
  },
  checkEmailForLink: {
    en: "Your download link has been emailed to you. Check your inbox (and spam).",
    si: "බාගැනීමේ සබැඳිය ඔබට ඊමේල් කර ඇත. Inbox (සහ spam) පරීක්ෂා කරන්න.",
    ta: "பதிவிறக்க இணைப்பு உங்களுக்கு மின்னஞ்சல் செய்யப்பட்டது. Inbox (மற்றும் spam) பார்க்கவும்.",
  },
  lostLink: { en: "Didn't get the email? Get a new link", si: "ඊමේල් ලැබුණේ නැද්ද? නව සබැඳියක් ගන්න", ta: "மின்னஞ்சல் வரவில்லையா? புதிய இணைப்பைப் பெறுங்கள்" },
  downloadTitle: { en: "Your download", si: "ඔබේ බාගැනීම", ta: "உங்கள் பதிவிறக்கம்" },
  downloadLinkInvalid: {
    en: "This download link is not valid any more.",
    si: "මෙම බාගැනීමේ සබැඳිය තවදුරටත් වලංගු නැත.",
    ta: "இந்தப் பதிவிறக்க இணைப்பு இனி செல்லுபடியாகாது.",
  },
  resendTitle: { en: "Get my download link again", si: "බාගැනීමේ සබැඳිය නැවත ලබා ගන්න", ta: "பதிவிறக்க இணைப்பை மீண்டும் பெறுங்கள்" },
  resendHint: {
    en: "Enter the email you paid with and your order number (EB-…). It is in your PayHere receipt.",
    si: "ගෙවූ ඊමේල් ලිපිනය සහ ඇණවුම් අංකය (EB-…) ඇතුළත් කරන්න. එය PayHere රිසිට්පතේ ඇත.",
    ta: "நீங்கள் செலுத்திய மின்னஞ்சலையும் கட்டளை இலக்கத்தையும் (EB-…) உள்ளிடவும். அது PayHere பற்றுச்சீட்டில் உள்ளது.",
  },
  orderNumberLabel: { en: "Order number", si: "ඇණවුම් අංකය", ta: "கட்டளை இலக்கம்" },
  invalidOrderNumber: {
    en: "Order numbers look like EB- followed by 16 letters or digits.",
    si: "ඇණවුම් අංකය EB- සහ අකුරු/ඉලක්කම් 16කින් සමන්විතයි.",
    ta: "கட்டளை இலக்கம் EB- உடன் 16 எழுத்துகள்/இலக்கங்கள் கொண்டது.",
  },
  sendLink: { en: "Email me a new link", si: "නව සබැඳියක් ඊමේල් කරන්න", ta: "புதிய இணைப்பை அனுப்புங்கள்" },
  resendDone: {
    en: "If these details match a paid order, we have emailed a new link. Older links stop working.",
    si: "මෙම විස්තර ගෙවූ ඇණවුමකට ගැළපේ නම්, නව සබැඳියක් ඊමේල් කර ඇත. පැරණි සබැඳි තවදුරටත් ක්‍රියා නොකරයි.",
    ta: "இந்த விவரங்கள் செலுத்தப்பட்ட கட்டளையுடன் பொருந்தினால், புதிய இணைப்பை அனுப்பியுள்ளோம். பழைய இணைப்புகள் இனி வேலை செய்யாது.",
  },

  // ── Phase 8A: UI overhaul (REVIEW) ─────────────────────────────────────────
  heroTagline: {
    en: "Free past papers & books",
    si: "නොමිලේ ප්‍රශ්න පත්‍ර සහ පොත්",
    ta: "இலவச வினாத்தாள்கள் & நூல்கள்",
  },
  notAffiliated: {
    en: `${SITE_NAME} is an independent platform and is not affiliated with the Department of Examinations, Sri Lanka.`,
    si: `${SITE_NAME} ස්වාධීන වේදිකාවක් වන අතර ශ්‍රී ලංකා විභාග දෙපාර්තමේන්තුව සමඟ සම්බන්ධ නොවේ.`,
    ta: `${SITE_NAME} ஒரு சுயாதீனத் தளம்; இலங்கைப் பரீட்சைத் திணைக்களத்துடன் தொடர்புடையது அல்ல.`,
  },
  downloadStarted: { en: "Download started", si: "බාගැනීම ආරම්භ විය", ta: "பதிவிறக்கம் தொடங்கியது" },
  loading: { en: "Loading…", si: "පූරණය වෙමින්…", ta: "ஏற்றப்படுகிறது…" },

  // ── Phase 8B: resource pages (REVIEW) ────────────────────────────────────────
  downloadPdf: { en: "Download PDF", si: "PDF බාගන්න", ta: "PDF பதிவிறக்கு" },
  buyFor: { en: "Buy — {price}", si: "මිලදී ගන්න — {price}", ta: "வாங்கு — {price}" },
  watermarkedNote: {
    en: "Watermarked PDF · {n} downloads · link sent by email",
    si: "ජල සලකුණු සහිත PDF · බාගැනීම් {n} · සබැඳිය ඊමේල් මගින්",
    ta: "நீர்க்குறியிட்ட PDF · {n} பதிவிறக்கங்கள் · இணைப்பு மின்னஞ்சலில்",
  },
  downloadAllParts: {
    en: "Download all parts of {year} (ZIP)",
    si: "{year} සියලු කොටස් බාගන්න (ZIP)",
    ta: "{year} இன் அனைத்துப் பகுதிகளையும் பதிவிறக்கு (ZIP)",
  },
  preview: { en: "Preview", si: "පෙරදසුන", ta: "முன்னோட்டம்" },
  previewAlt: { en: "First page of {title}", si: "{title} — පළමු පිටුව", ta: "{title} — முதல் பக்கம்" },
  // ── PDF preview (docs/18 S3). ⚠️ REVIEW si/ta.
  previewPdf: { en: "Preview PDF", si: "PDF පෙරදසුන", ta: "PDF முன்னோட்டம்" },
  previewOf: { en: "Preview: {title}", si: "පෙරදසුන: {title}", ta: "முன்னோட்டம்: {title}" },
  previewPageOf: { en: "Page {n} of {total}", si: "පිටුව {n} / {total}", ta: "பக்கம் {n} / {total}" },
  fitWidth: { en: "Fit width", si: "පළලට ගළපන්න", ta: "அகலத்திற்கு பொருத்து" },
  previewLoading: { en: "Loading preview…", si: "පෙරදසුන පූරණය වෙමින්…", ta: "முன்னோட்டம் ஏற்றப்படுகிறது…" },
  previewFailed: {
    en: "The preview could not load. You can still download the PDF.",
    si: "පෙරදසුන පූරණය කළ නොහැකි විය. ඔබට තවමත් PDF බාගත හැක.",
    ta: "முன்னோட்டத்தை ஏற்ற முடியவில்லை. PDF-ஐ பதிவிறக்கலாம்.",
  },
  otherParts: { en: "Other parts of this paper", si: "මෙම ප්‍රශ්න පත්‍රයේ අනෙක් කොටස්", ta: "இந்த வினாத்தாளின் ஏனைய பகுதிகள்" },
  otherMediums: { en: "Same paper in other mediums", si: "වෙනත් මාධ්‍යවලින් මෙම ප්‍රශ්න පත්‍රය", ta: "ஏனைய மொழிமூலங்களில் இதே வினாத்தாள்" },
  moreOf: { en: "More {subject} {category}", si: "තවත් {subject} {category}", ta: "மேலும் {subject} {category}" },
  aboutPaper: { en: "About this paper", si: "මෙම ප්‍රශ්න පත්‍රය ගැන", ta: "இந்த வினாத்தாள் பற்றி" },
  backToList: { en: "Back to {subject} {category}", si: "{subject} {category} වෙත ආපසු", ta: "{subject} {category} பக்கத்துக்குத் திரும்பு" },
  aboutIntro: { en: "This is the {title} ({medium}).", si: "මෙය {title} ({medium}) වේ.", ta: "இது {title} ({medium})." },
  aboutFile: { en: "It is a PDF of {facts}.", si: "මෙය {facts} PDF ගොනුවකි.", ta: "இது {facts} கொண்ட PDF கோப்பு." },
  aboutParts: { en: "This paper also has: {parts}.", si: "මෙම ප්‍රශ්න පත්‍රයේ තවත්: {parts}.", ta: "இந்த வினாத்தாளில் மேலும்: {parts}." },
  aboutSyllabusNew: { en: "Follows the new syllabus.", si: "නව විෂය නිර්දේශයට අනුව.", ta: "புதிய பாடத்திட்டத்தின்படி." },
  aboutSyllabusOld: { en: "Follows the old syllabus.", si: "පැරණි විෂය නිර්දේශයට අනුව.", ta: "பழைய பாடத்திட்டத்தின்படி." },
  aboutSource: { en: "Source: {source}.", si: "මූලාශ්‍රය: {source}.", ta: "மூலம்: {source}." },
  aboutFree: {
    en: "Free to download — no account needed.",
    si: "නොමිලේ බාගත හැක — ගිණුමක් අවශ්‍ය නැත.",
    ta: "இலவசமாகப் பதிவிறக்கலாம் — கணக்கு தேவையில்லை.",
  },
  aboutPaid: {
    en: "You get a personal, watermarked PDF; the download link is emailed after payment.",
    si: "ඔබට පුද්ගලික, ජල සලකුණු සහිත PDF එකක් ලැබේ; ගෙවීමෙන් පසු බාගැනීමේ සබැඳිය ඊමේල් කෙරේ.",
    ta: "உங்களுக்கான நீர்க்குறியிட்ட PDF கிடைக்கும்; கட்டணத்தின் பின் பதிவிறக்க இணைப்பு மின்னஞ்சலில் அனுப்பப்படும்.",
  },

  // ── Phase 8B: SEO titles & descriptions (REVIEW) — {medium} = "Tamil Medium" etc. ──────
  seoDescHome: {
    en: "Free past papers, marking schemes, model papers and term test papers in Tamil, English and Sinhala medium.",
    si: "දෙමළ, ඉංග්‍රීසි සහ සිංහල මාධ්‍යයෙන් නොමිලේ පසුගිය ප්‍රශ්න පත්‍ර, ලකුණු දීමේ පටිපාටි සහ වාර විභාග ප්‍රශ්න පත්‍ර.",
    ta: "தமிழ், ஆங்கில, சிங்கள மொழிமூலங்களில் இலவச கடந்தகால வினாத்தாள்கள், புள்ளி வழங்கும் திட்டங்கள், தவணைப் பரீட்சை வினாத்தாள்கள்.",
  },
  seoTitleLang: {
    en: "A/L, O/L & Grade 6–10 Past Papers PDF – {medium}",
    si: "උසස් පෙළ, සාමාන්‍ය පෙළ, 6–10 ශ්‍රේණි ප්‍රශ්න පත්‍ර PDF – {medium}",
    ta: "உயர் தரம், சாதாரண தரம், தரம் 6–10 வினாத்தாள்கள் PDF – {medium}",
  },
  legalDesc: {
    en: `{title} — ${SITE_NAME}, Sri Lanka's trilingual past papers and ${SITE_NAME} Library.`,
    si: `{title} — ${SITE_NAME}, ශ්‍රී ලංකාවේ ත්‍රෛභාෂා පසුගිය ප්‍රශ්න පත්‍ර සහ ${SITE_NAME} පුස්තකාලය.`,
    ta: `{title} — ${SITE_NAME}, இலங்கையின் மும்மொழி கடந்தகால வினாத்தாள்கள் மற்றும் ${SITE_NAME} நூலகம்.`,
  },
  seoDescLang: {
    en: `Free Sri Lankan past papers, marking schemes, model papers and term test papers in {medium}, plus paid books. Fast downloads, no account needed.`,
    si: "{medium} නොමිලේ පසුගිය ප්‍රශ්න පත්‍ර, ලකුණු දීමේ පටිපාටි, ආදර්ශ සහ වාර විභාග ප්‍රශ්න පත්‍ර, සහ PDF පොත්. ගිණුමක් අවශ්‍ය නැත.",
    ta: "{medium} இலவச கடந்தகால வினாத்தாள்கள், புள்ளி வழங்கும் திட்டங்கள், மாதிரி மற்றும் தவணைப் பரீட்சை வினாத்தாள்கள், PDF நூல்கள். கணக்கு தேவையில்லை.",
  },
  seoTitleAl: { en: "A/L Past Papers by Stream – {medium}", si: "උසස් පෙළ පසුගිය ප්‍රශ්න පත්‍ර විෂය ධාරා අනුව – {medium}", ta: "உயர் தர கடந்தகால வினாத்தாள்கள் பிரிவு வாரியாக – {medium}" },
  seoDescAl: {
    en: "G.C.E. A/L past papers and marking schemes for every stream: {streams}. {medium}, free PDF downloads.",
    si: "සෑම විෂය ධාරාවකටම උසස් පෙළ පසුගිය ප්‍රශ්න පත්‍ර සහ ලකුණු දීමේ පටිපාටි: {streams}. {medium}, නොමිලේ PDF.",
    ta: "எல்லாப் பிரிவுகளுக்கும் க.பொ.த உயர் தர கடந்தகால வினாத்தாள்கள், புள்ளி வழங்கும் திட்டங்கள்: {streams}. {medium}, இலவச PDF.",
  },
  seoTitleAlHub: {
    en: "A/L Past Papers by Subject – {medium}",
    si: "උසස් පෙළ විෂය අනුව පසුගිය ප්‍රශ්න පත්‍ර – {medium}",
    ta: "உயர் தர பாடவாரியான கடந்தகால வினாத்தாள்கள் – {medium}",
  },
  seoDescAlHub: {
    en: "Browse free A/L past papers by subject and year in {medium}.",
    si: "{medium} නොමිලේ උසස් පෙළ පසුගිය ප්‍රශ්න පත්‍ර විෂය සහ වසර අනුව බලන්න.",
    ta: "{medium} இலவச உயர் தர கடந்தகால வினாத்தாள்களைப் பாடம் மற்றும் ஆண்டு வாரியாகப் பார்க்கவும்.",
  },
  seoTitleStream: { en: "A/L {stream} Stream Past Papers – {medium}", si: "උසස් පෙළ {stream} ධාරාව ප්‍රශ්න පත්‍ර – {medium}", ta: "உயர் தர {stream} பிரிவு வினாத்தாள்கள் – {medium}" },
  seoDescStream: {
    en: "A/L {stream} past papers, marking schemes and model papers: {subjects}. {medium}, free PDF.",
    si: "උසස් පෙළ {stream} පසුගිය ප්‍රශ්න පත්‍ර, ලකුණු දීමේ පටිපාටි සහ ආදර්ශ ප්‍රශ්න පත්‍ර: {subjects}. {medium}, නොමිලේ PDF.",
    ta: "உயர் தர {stream} கடந்தகால வினாத்தாள்கள், புள்ளி வழங்கும் திட்டங்கள், மாதிரி வினாத்தாள்கள்: {subjects}. {medium}, இலவச PDF.",
  },
  seoTitleSubject: { en: "{level} {subject} {category} PDF{years} – {medium}", si: "{level} {subject} {category} PDF{years} – {medium}", ta: "{level} {subject} {category} PDF{years} – {medium}" },
  seoDescSubject: {
    en: "Free download: {count} {level} {subject} {category}{years} in {medium}{markingSchemes}. No account needed.",
    si: "නොමිලේ බාගන්න: {level} {subject} {category} {count}{years}, {medium}{markingSchemes}. ගිණුමක් අවශ්‍ය නැත.",
    ta: "இலவசப் பதிவிறக்கம்: {level} {subject} {category} {count}{years}, {medium}{markingSchemes}. கணக்கு தேவையில்லை.",
  },
  seoWithMarkingSchemes: { en: ", with marking schemes", si: ", ලකුණු දීමේ පටිපාටි සමඟ", ta: ", புள்ளி வழங்கும் திட்டங்களுடன்" },
  seoTitleOl: { en: "O/L Past Papers & Marking Schemes – {medium}", si: "සාමාන්‍ය පෙළ ප්‍රශ්න පත්‍ර සහ ලකුණු දීමේ පටිපාටි – {medium}", ta: "சாதாரண தர வினாத்தாள்கள், புள்ளி வழங்கும் திட்டங்கள் – {medium}" },
  seoDescOl: {
    en: "G.C.E. O/L past papers, marking schemes and term test papers for every subject in {medium}. Free PDF downloads.",
    si: "සෑම විෂයකටම සාමාන්‍ය පෙළ පසුගිය ප්‍රශ්න පත්‍ර, ලකුණු දීමේ පටිපාටි සහ වාර විභාග ප්‍රශ්න පත්‍ර, {medium}. නොමිලේ PDF.",
    ta: "எல்லாப் பாடங்களுக்கும் க.பொ.த சாதாரண தர கடந்தகால வினாத்தாள்கள், புள்ளி வழங்கும் திட்டங்கள், தவணைப் பரீட்சை வினாத்தாள்கள், {medium}. இலவச PDF.",
  },
  seoTitleOlHub: {
    en: "O/L Past Papers by Subject – {medium}",
    si: "සාමාන්‍ය පෙළ විෂය අනුව පසුගිය ප්‍රශ්න පත්‍ර – {medium}",
    ta: "சாதாரண தர பாடவாரியான கடந்தகால வினாத்தாள்கள் – {medium}",
  },
  seoDescOlHub: {
    en: "Browse free O/L past papers by subject and year in {medium}.",
    si: "{medium} නොමිලේ සාමාන්‍ය පෙළ පසුගිය ප්‍රශ්න පත්‍ර විෂය සහ වසර අනුව බලන්න.",
    ta: "{medium} இலவச சாதாரண தர கடந்தகால வினாத்தாள்களைப் பாடம் மற்றும் ஆண்டு வாரியாகப் பார்க்கவும்.",
  },
  seoTitleGrades: { en: "Grade 6–10 Term Test Papers – {medium}", si: "6–10 ශ්‍රේණි වාර විභාග ප්‍රශ්න පත්‍ර – {medium}", ta: "தரம் 6–10 தவணைப் பரீட்சை வினாத்தாள்கள் – {medium}" },
  seoDescGrades: {
    en: "1st, 2nd and 3rd term test papers for Grades 6 to 10 from provinces and leading schools, in {medium}. Free PDF downloads.",
    si: "පළාත් සහ ප්‍රමුඛ පාසල්වල 6–10 ශ්‍රේණි පළමු, දෙවන, තෙවන වාර විභාග ප්‍රශ්න පත්‍ර, {medium}. නොමිලේ PDF.",
    ta: "மாகாணங்கள் மற்றும் முன்னணிப் பாடசாலைகளின் தரம் 6–10 முதலாம், இரண்டாம், மூன்றாம் தவணைப் பரீட்சை வினாத்தாள்கள், {medium}. இலவச PDF.",
  },
  seoTitleGrade: { en: "Grade {grade} Term Test Papers – {medium}", si: "{grade} ශ්‍රේණිය වාර විභාග ප්‍රශ්න පත්‍ර – {medium}", ta: "தரம் {grade} தவணைப் பரீட்சை வினாத்தாள்கள் – {medium}" },
  seoDescGrade: {
    en: "Grade {grade} term test papers for {subjects}, in {medium}. Free PDF downloads.",
    si: "{grade} ශ්‍රේණිය වාර විභාග ප්‍රශ්න පත්‍ර: {subjects}, {medium}. නොමිලේ PDF.",
    ta: "தரம் {grade} தவணைப் பரீட்சை வினாத்தாள்கள்: {subjects}, {medium}. இலவச PDF.",
  },
  seoTitleGradeSubject: {
    en: "Grade {grade} {subject} Term Test Papers – {medium}",
    si: "{grade} ශ්‍රේණිය {subject} වාර විභාග ප්‍රශ්න පත්‍ර – {medium}",
    ta: "தரம் {grade} {subject} தவணைப் பரீட்சை வினாத்தாள்கள் – {medium}",
  },
  seoDescGradeSubject: {
    en: "{count} Grade {grade} {subject} term test papers in {medium}{sources}. Free PDF downloads.",
    si: "{grade} ශ්‍රේණිය {subject} වාර විභාග ප්‍රශ්න පත්‍ර {count}, {medium}{sources}. නොමිලේ PDF.",
    ta: "தரம் {grade} {subject} தவணைப் பரீட்சை வினாத்தாள்கள் {count}, {medium}{sources}. இலவச PDF.",
  },
  seoFromSources: { en: " from {sources}", si: " — {sources}", ta: " — {sources}" },
  seoTitleBooks: { en: "Books & Notes – PDF books – {medium}", si: "පොත් සහ සටහන් – PDF පොත් – {medium}", ta: "நூல்கள் & குறிப்புகள் – PDF நூல்கள் – {medium}" },
  seoDescBooks: {
    en: `Elaboration books, short notes and special papers as personal PDF books in {medium}. Pay with PayHere; the download link is emailed.`,
    si: "විවරණ පොත්, කෙටි සටහන් සහ විශේෂ ප්‍රශ්න පත්‍ර පුද්ගලික PDF ලෙස, {medium}. PayHere මගින් ගෙවන්න; සබැඳිය ඊමේල් කෙරේ.",
    ta: "விளக்க நூல்கள், சுருக்கக் குறிப்புகள், சிறப்பு வினாத்தாள்கள் தனிப்பட்ட PDF ஆக, {medium}. PayHere மூலம் செலுத்துங்கள்; இணைப்பு மின்னஞ்சலில்.",
  },
  seoDescResourceFree: {
    en: "Free download: {title}. {facts}.{also}",
    si: "නොමිලේ බාගන්න: {title}. {facts}.{also}",
    ta: "இலவசப் பதிவிறக்கம்: {title}. {facts}.{also}",
  },
  seoDescResourcePaid: {
    en: "{title}. {price} · watermarked PDF · {facts}. Download link by email.",
    si: "{title}. {price} · ජල සලකුණු සහිත PDF · {facts}. සබැඳිය ඊමේල් මගින්.",
    ta: "{title}. {price} · நீர்க்குறியிட்ட PDF · {facts}. இணைப்பு மின்னஞ்சலில்.",
  },
  seoAlsoAvailable: { en: " Also available: {parts}.", si: " තවද: {parts}.", ta: " மேலும்: {parts}." },
  subjectIntro: {
    en: "{count} {category} for {level} {subject} in {medium}{years}{markingSchemes}. Every free file downloads as a PDF straight to your phone — no account needed.",
    si: "{medium} {level} {subject} {category} {count}{years}{markingSchemes}. සෑම නොමිලේ ගොනුවක්ම ගිණුමක් නොමැතිව PDF ලෙස ඔබේ දුරකථනයට බාගත හැක.",
    ta: "{medium} {level} {subject} {category} {count}{years}{markingSchemes}. ஒவ்வொரு இலவசக் கோப்பும் கணக்கு இன்றி PDF ஆக உங்கள் கைபேசிக்குப் பதிவிறங்கும்.",
  },
  alsoSearchedAs: { en: "Also searched as", si: "මෙලෙසද සොයයි", ta: "இவ்வாறும் தேடப்படுகிறது" },

  // ── Admin login (the admin panel is English-only; si/ta kept in English) ────
  adminLoginHint: { en: "For site admins only.", si: "For site admins only.", ta: "For site admins only." },
  adminCodeSentTo: {
    en: "If {email} is an admin address, a 6-digit code is on its way.",
    si: "If {email} is an admin address, a 6-digit code is on its way.",
    ta: "If {email} is an admin address, a 6-digit code is on its way.",
  },
  adminLoginDenied: {
    en: "This account cannot log in here.",
    si: "This account cannot log in here.",
    ta: "This account cannot log in here.",
  },
} as const satisfies Record<string, L3>;

export type UiKey = keyof typeof ui;

/** Translate a UI key into the page language. */
export const t = (lang: Lang, key: UiKey): string => ui[key][lang];

/** Translate and fill `{name}` placeholders: tf("si", "papersCount", { n: 64 }) → "ප්‍රශ්න පත්‍ර 64". */
export const tf = (lang: Lang, key: UiKey, vars: Record<string, string | number>): string =>
  ui[key][lang].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));

/** "1 page" / "12 pages" (each language's own singular/plural form). */
export const mcqCount = (lang: Lang, n: number): string => tf(lang, "elabMcqs", { n });
export const minutes = (lang: Lang, sec: number): string => tf(lang, "elabMinutes", { n: Math.max(1, Math.round(sec / 60)) });
export const pageCount = (lang: Lang, n: number): string => tf(lang, n === 1 ? "pageCountOne" : "pageCountMany", { n });

/** "/" shows all three scripts at once (docs/03-ui-design.md §3). */
export const MEDIUM_PROMPT = "மொழிமூலம் · Medium · මාධ්‍යය";
export const MEDIUM_CARD_SUBTITLE: Record<Lang, string> = {
  ta: "Tamil Medium",
  en: "English Medium",
  si: "Sinhala Medium",
};
/** Short labels for the segmented language switch. */
export const LANG_SHORT: Record<Lang, string> = { ta: "த", en: "EN", si: "සි" };

/** Each language's own name, for the language switch (never translated). */
export const LANG_NATIVE_NAME: Record<Lang, string> = { ta: "தமிழ்", en: "English", si: "සිංහල" };
