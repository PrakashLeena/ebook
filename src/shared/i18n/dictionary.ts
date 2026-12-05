/**
 * Trilingual master dictionary. The code file is the default;
 * DictionaryTerm rows in the DB override it (admin can fix spellings without a deploy).
 *
 * ⚠️ Have a native Tamil and Sinhala speaker review every term before launch.
 * Entries marked `// REVIEW` were not given in the spec and were translated here.
 */
import type { DictionaryGroup, Grade, L3, Lang, Level, Part, SourceType, Stream, SubjectGroup, Term } from "./locales";

// ── 2.1 Levels, streams, grades, terms, parts ─────────────────────────────────────────────

export const LEVEL: Record<Level, L3> = {
  al: { en: "G.C.E. A/L", si: "අ.පො.ස. (උසස් පෙළ)", ta: "க.பொ.த (உயர் தரம்)" },
  ol: { en: "G.C.E. O/L", si: "අ.පො.ස. (සාමාන්‍ය පෙළ)", ta: "க.பொ.த (சாதாரண தரம்)" },
  grade: { en: "Grades 6 – 10", si: "6 – 10 ශ්‍රේණි", ta: "தரம் 6 – 10" },
};

/** Short level names for breadcrumbs. REVIEW */
export const LEVEL_SHORT: Record<Level, L3> = {
  al: { en: "A/L", si: "උසස් පෙළ", ta: "உயர் தரம்" },
  ol: { en: "O/L", si: "සාමාන්‍ය පෙළ", ta: "சாதாரண தரம்" },
  grade: { en: "Grades 6–10", si: "6 – 10 ශ්‍රේණි", ta: "தரம் 6–10" },
};

/** "Tamil Medium" in each UI language (the page language is always the medium). REVIEW */
export const MEDIUM_LABEL: Record<Lang, L3> = {
  ta: { en: "Tamil Medium", si: "දෙමළ මාධ්‍යය", ta: "தமிழ் மொழிமூலம்" },
  en: { en: "English Medium", si: "ඉංග්‍රීසි මාධ්‍යය", ta: "ஆங்கில மொழிமூலம்" },
  si: { en: "Sinhala Medium", si: "සිංහල මාධ්‍යය", ta: "சிங்கள மொழிமூலம்" },
};

export const GRADE_LABEL =(g: number): L3 => ({ en: `Grade ${g}`, si: `${g} ශ්‍රේණිය`, ta: `தரம் ${g}` });

export const STREAM: Record<Stream, L3> = {
  "bio-maths": { en: "Bio / Maths", si: "ජීව / ගණිත", ta: "உயிரியல் / கணிதம்" },
  tech: { en: "Technology", si: "තාක්ෂණවේදය", ta: "தொழில்நுட்பவியல்" },
  commerce: { en: "Commerce", si: "වාණිජ", ta: "வர்த்தகம்" },
  arts: { en: "Arts", si: "කලා", ta: "கலை" },
  common: { en: "Common Subjects", si: "පොදු විෂයයන්", ta: "பொதுப் பாடங்கள்" },
};

export const TERM: Record<Term, L3> = {
  1: { en: "Term 1", si: "පළමු වාරය", ta: "முதலாம் தவணை" },
  2: { en: "Term 2", si: "දෙවන වාරය", ta: "இரண்டாம் தவணை" },
  3: { en: "Term 3", si: "තෙවන වාරය", ta: "மூன்றாம் தவணை" },
};

export const PART: Record<Part, L3> = {
  full: { en: "Full Paper", si: "සම්පූර්ණ ප්‍රශ්න පත්‍රය", ta: "முழு வினாத்தாள்" },
  "part-1": { en: "Part I", si: "I කොටස", ta: "பகுதி I" },
  "part-2": { en: "Part II", si: "II කොටස", ta: "பகுதி II" },
  "part-3": { en: "Part III", si: "III කොටස", ta: "பகுதி III" },
  "marking-scheme": { en: "Marking Scheme", si: "ලකුණු දීමේ පටිපාටිය", ta: "புள்ளி வழங்கும் திட்டம்" },
  answers: { en: "Answers", si: "පිළිතුරු", ta: "விடைகள்" },
};

// ── 2.2 Categories (plural = tab, singular = in titles) ───────────────────────────────────

export type CategoryDef = {
  slug: string;
  names: L3;
  singular: L3;
  levels: Level[];
  isDefault?: boolean;
  supportsYearRange?: boolean;
  defaultPaid?: boolean;
  defaultPriceCents?: number;
  /** false → kept for old URLs / migration only, hidden everywhere (default true). */
  active?: boolean;
};

export const CATEGORIES: CategoryDef[] = [
  {
    slug: "past-papers",
    names: { en: "Past Papers", si: "පසුගිය ප්‍රශ්න පත්‍ර", ta: "கடந்தகால வினாத்தாள்கள்" },
    singular: { en: "Past Paper", si: "පසුගිය ප්‍රශ්න පත්‍රය", ta: "கடந்தகால வினாத்தாள்" },
    levels: ["al", "ol"],
    isDefault: true,
    supportsYearRange: true,
  },
  {
    slug: "model-papers",
    names: { en: "Model Papers", si: "ආදර්ශ ප්‍රශ්න පත්‍ර", ta: "மாதிரி வினாத்தாள்கள்" },
    singular: { en: "Model Paper", si: "ආදර්ශ ප්‍රශ්න පත්‍රය", ta: "மாதிரி வினாத்தாள்" },
    levels: ["al", "ol", "grade"],
  },
  {
    slug: "provincial-papers",
    names: { en: "Provincial Papers", si: "පළාත් ප්‍රශ්න පත්‍ර", ta: "மாகாண வினாத்தாள்கள்" },
    singular: { en: "Provincial Paper", si: "පළාත් ප්‍රශ්න පත්‍රය", ta: "மாகாண வினாத்தாள்" },
    levels: ["al", "ol"],
  },
  {
    slug: "school-papers",
    names: { en: "School Papers", si: "පාසල් ප්‍රශ්න පත්‍ර", ta: "பாடசாலை வினாத்தாள்கள்" },
    singular: { en: "School Paper", si: "පාසල් ප්‍රශ්න පත්‍රය", ta: "பாடசாலை வினாத்தாள்" },
    levels: ["al", "ol"],
  },
  {
    slug: "fwc-papers",
    names: { en: "FWC Papers", si: "FWC ප්‍රශ්න පත්‍ර", ta: "தொண்டமனாறு களநிலைய வினாத்தாள்கள்" },
    singular: { en: "FWC Paper", si: "FWC ප්‍රශ්න පත්‍රය", ta: "தொண்டமனாறு களநிலைய வினாத்தாள்" },
    levels: ["al", "ol"],
  },
  {
    slug: "university-papers",
    names: { en: "University Pilot Papers", si: "විශ්වවිද්‍යාල ප්‍රශ්න පත්‍ර", ta: "பல்கலைக்கழக முன்னோடி வினாத்தாள்கள்" },
    singular: { en: "Pilot Paper", si: "විශ්වවිද්‍යාල ප්‍රශ්න පත්‍රය", ta: "பல்கலைக்கழக முன்னோடி வினாத்தாள்" },
    levels: ["al"],
  },
  {
    // docs/13 B2 — the paid study feature: notes (interactive HTML or PDF) and videos that explain
    // past papers. "விளக்கங்கள்" (ta) is marked REVIEW in docs/13.
    slug: "elaborations",
    names: { en: "Elaborations", si: "විවරණ", ta: "விளக்கங்கள்" },
    singular: { en: "Elaboration", si: "විවරණය", ta: "விளக்கம்" },
    levels: ["al", "ol", "grade"],
    defaultPaid: true,
    defaultPriceCents: 50_000, // LKR 500.00 — default, editable per item in admin
  },
  {
    // Retired (docs/13 B2): its items moved to "elaborations" (npm run migrate:elaborations).
    slug: "elaboration-books",
    names: { en: "Elaboration Books", si: "විවරණ පොත්", ta: "விளக்க நூல்கள்" },
    singular: { en: "Elaboration Book", si: "විවරණ පොත", ta: "விளக்க நூல்" },
    levels: ["al", "ol"],
    defaultPaid: true,
    defaultPriceCents: 50_000,
    active: false,
  },
  {
    slug: "short-notes",
    names: { en: "Short Notes", si: "කෙටි සටහන්", ta: "சுருக்கக் குறிப்புகள்" },
    singular: { en: "Short Notes", si: "කෙටි සටහන්", ta: "சுருக்கக் குறிப்புகள்" },
    levels: ["al", "ol", "grade"],
  },
  {
    slug: "resource-books",
    names: { en: "Resource Books", si: "සම්පත් පොත්", ta: "வளநூல்கள்" },
    singular: { en: "Resource Book", si: "සම්පත් පොත", ta: "வளநூல்" },
    levels: ["al", "ol", "grade"],
  },
  {
    // Default tab at grade level. Also used under O/L for Grade 11 term papers, where it
    // shows only when it has resources (past-papers is the O/L default).
    slug: "term-papers",
    names: { en: "Term Test Papers", si: "වාර විභාග ප්‍රශ්න පත්‍ර", ta: "தவணைப் பரீட்சை வினாத்தாள்கள்" },
    singular: { en: "Term Test Paper", si: "වාර විභාග ප්‍රශ්න පත්‍රය", ta: "தவணைப் பரீட்சை வினாத்தாள்" },
    levels: ["grade", "ol"],
    isDefault: true,
  },
];

// ── 2.3 Sources (DoE, provinces, FWC, universities, schools) ──────────────────────────────

export type SourceDef = {
  slug: string;
  type: SourceType;
  names: L3;
  shortNames?: L3;
  showAsGradeChip?: boolean;
};

const same = (s: string): L3 => ({ en: s, si: s, ta: s });

export const DOE_SLUG = "doe";

export const SOURCES: SourceDef[] = [
  {
    slug: DOE_SLUG,
    type: "doe",
    names: { en: "Department of Examinations", si: "විභාග දෙපාර්තමේන්තුව", ta: "பரீட்சைத் திணைக்களம்" },
  },
  // Provinces — shown as grade filter chips
  ...(
    [
      ["northern-province", "Northern Province", "උතුරු පළාත", "வட மாகாணம்"],
      ["western-province", "Western Province", "බස්නාහිර පළාත", "மேல் மாகாணம்"],
      ["southern-province", "Southern Province", "දකුණු පළාත", "தென் மாகாணம்"],
      ["central-province", "Central Province", "මධ්‍යම පළාත", "மத்திய மாகாணம்"],
      ["north-western-province", "North Western Province", "වයඹ පළාත", "வடமேல் மாகாணம்"],
      ["sabaragamuwa-province", "Sabaragamuwa Province", "සබරගමුව පළාත", "சப்ரகமுவ மாகாணம்"],
      ["uva-province", "Uva Province", "ඌව පළාත", "ஊவா மாகாணம்"],
      ["eastern-province", "Eastern Province", "නැගෙනහිර පළාත", "கிழக்கு மாகாணம்"],
      ["north-central-province", "North Central Province", "උතුරු මැද පළාත", "வடமத்திய மாகாணம்"],
    ] as const
  ).map(([slug, en, si, ta]): SourceDef => ({
    slug,
    type: "province",
    names: { en, si, ta },
    showAsGradeChip: true,
  })),
  {
    slug: "fwc-thondamanaru",
    type: "fwc",
    names: { en: "FWC Thondamanaru", si: "FWC තොණ්ඩමනාරු", ta: "தொண்டமனாறு களநிலையம்" },
    shortNames: { en: "FWC", si: "FWC", ta: "களநிலையம்" }, // REVIEW
  },
  // Universities (pilot papers) — REVIEW local names
  {
    slug: "university-of-moratuwa",
    type: "university",
    names: { en: "University of Moratuwa", si: "මොරටුව විශ්වවිද්‍යාලය", ta: "மொரட்டுவைப் பல்கலைக்கழகம்" },
    shortNames: same("Mora"),
  },
  {
    slug: "university-of-peradeniya",
    type: "university",
    names: { en: "University of Peradeniya", si: "පේරාදෙණිය විශ්වවිද්‍යාලය", ta: "பேராதனைப் பல்கலைக்கழகம்" },
  },
  {
    slug: "university-of-jaffna",
    type: "university",
    names: { en: "University of Jaffna", si: "යාපනය විශ්වවිද්‍යාලය", ta: "யாழ்ப்பாணப் பல்கலைக்கழகம்" },
  },
  {
    slug: "university-of-ruhuna",
    type: "university",
    names: { en: "University of Ruhuna", si: "රුහුණ විශ්වවිද්‍යාලය", ta: "ருகுணு பல்கலைக்கழகம்" },
  },
  {
    slug: "university-of-colombo",
    type: "university",
    names: { en: "University of Colombo", si: "කොළඹ විශ්වවිද්‍යාලය", ta: "கொழும்புப் பல்கலைக்கழகம்" },
  },
  // Schools — REVIEW local names
  {
    slug: "royal-college",
    type: "school",
    names: { en: "Royal College", si: "රාජකීය විද්‍යාලය", ta: "றோயல் கல்லூரி" },
  },
  {
    slug: "visakha-vidyalaya",
    type: "school",
    names: { en: "Visakha Vidyalaya", si: "විශාඛා විද්‍යාලය", ta: "விசாகா வித்தியாலயம்" },
  },
  {
    slug: "ananda-college",
    type: "school",
    names: { en: "Ananda College", si: "ආනන්ද විද්‍යාලය", ta: "ஆனந்தா கல்லூரி" },
  },
  {
    slug: "nalanda-college",
    type: "school",
    names: { en: "Nalanda College", si: "නාලන්දා විද්‍යාලය", ta: "நாலந்தா கல்லூரி" },
  },
  {
    slug: "jaffna-hindu-college",
    type: "school",
    names: { en: "Jaffna Hindu College", si: "යාපනය හින්දු විද්‍යාලය", ta: "யாழ்ப்பாணம் இந்துக் கல்லூரி" },
  },
];

// ── 2.4–2.6 Subjects ─────────────────────────────────────────────────────────────────────

export type SubjectDef = {
  slug: string;
  level: Level;
  names: L3;
  shortNames?: L3;
  streams?: Stream[]; // A/L
  primaryStream?: Stream; // A/L canonical stream (defaults to streams[0])
  grades?: Grade[]; // grade level
  mediums?: Lang[]; // default: all three
  group?: SubjectGroup; // O/L
};

const ALL_GRADES: Grade[] = [6, 7, 8, 9, 10];

type Row = [slug: string, en: string, si: string, ta: string];
const l3 = ([, en, si, ta]: Row): L3 => ({ en, si, ta });

const al = (row: Row, streams: Stream[], extra: Partial<SubjectDef> = {}): SubjectDef => ({
  slug: row[0],
  level: "al",
  names: l3(row),
  streams,
  ...extra,
});

/** §2.4 — "carnatic-music / oriental-music / western-music / dancing / …" are added via admin as needed. */
export const AL_SUBJECTS: SubjectDef[] = [
  al(["combined-maths", "Combined Mathematics", "සංයුක්ත ගණිතය", "இணைந்த கணிதம்"], ["bio-maths"]),
  al(["physics", "Physics", "භෞතික විද්‍යාව", "பௌதிகவியல்"], ["bio-maths"]),
  al(["chemistry", "Chemistry", "රසායන විද්‍යාව", "இரசாயனவியல்"], ["bio-maths"]),
  al(["biology", "Biology", "ජීව විද්‍යාව", "உயிரியல்"], ["bio-maths"]),
  al(
    ["ict", "Information & Communication Technology", "තොරතුරු හා සන්නිවේදන තාක්ෂණය", "தகவல் தொடர்பாடல் தொழில்நுட்பம்"],
    ["bio-maths", "tech", "commerce", "arts"],
    { primaryStream: "tech", shortNames: same("ICT") },
  ),
  al(["agriculture", "Agricultural Science", "කෘෂි විද්‍යාව", "விவசாய விஞ்ஞானம்"], ["bio-maths", "tech", "arts"], {
    primaryStream: "bio-maths",
  }),
  al(["engineering-technology", "Engineering Technology", "ඉංජිනේරු තාක්ෂණවේදය", "பொறியியற் தொழில்நுட்பவியல்"], ["tech"], {
    shortNames: same("ET"),
  }),
  al(["bio-systems-technology", "Bio Systems Technology", "ජෛව පද්ධති තාක්ෂණවේදය", "உயிர்முறைமைகள் தொழில்நுட்பவியல்"], ["tech"], {
    shortNames: same("BST"),
  }),
  al(
    ["science-for-technology", "Science for Technology", "තාක්ෂණවේදය සඳහා විද්‍යාව", "தொழில்நுட்பவியலுக்கான விஞ்ஞானம்"],
    ["tech"],
    { shortNames: same("SFT") },
  ),
  al(["accounting", "Accounting", "ගිණුම්කරණය", "கணக்கீடு"], ["commerce"]),
  al(["business-studies", "Business Studies", "ව්‍යාපාර අධ්‍යයනය", "வணிகக் கல்வி"], ["commerce"]),
  al(["economics", "Economics", "ආර්ථික විද්‍යාව", "பொருளியல்"], ["commerce", "arts"], { primaryStream: "commerce" }),
  al(["business-statistics", "Business Statistics", "ව්‍යාපාර සංඛ්‍යානය", "வணிகப் புள்ளிவிபரவியல்"], ["commerce"]),
  al(["geography", "Geography", "භූගෝල විද්‍යාව", "புவியியல்"], ["arts"]),
  al(["political-science", "Political Science", "දේශපාලන විද්‍යාව", "அரசியல் விஞ்ஞானம்"], ["arts"]),
  al(["logic", "Logic & Scientific Method", "තර්ක ශාස්ත්‍රය හා විද්‍යාත්මක ක්‍රමය", "அளவையியலும் விஞ்ஞான முறையும்"], ["arts"]),
  al(["history", "History", "ඉතිහාසය", "வரலாறு"], ["arts"]),
  al(["media-studies", "Communication & Media Studies", "සන්නිවේදනය හා මාධ්‍ය අධ්‍යයනය", "தொடர்பாடலும் ஊடகக் கல்வியும்"], ["arts"]),
  al(["home-economics", "Home Economics", "ගෘහ ආර්ථික විද්‍යාව", "மனைப்பொருளியல்"], ["arts"]),
  al(["tamil", "Tamil", "දෙමළ", "தமிழ்"], ["arts"], { mediums: ["ta"] }),
  al(["sinhala", "Sinhala", "සිංහල", "சிங்களம்"], ["arts"], { mediums: ["si"] }),
  al(["english-literature", "English Literature", "ඉංග්‍රීසි සාහිත්‍යය", "ஆங்கில இலக்கியம்"], ["arts"]),
  al(["buddhist-civilization", "Buddhist Civilization", "බෞද්ධ ශිෂ්ටාචාරය", "பௌத்த நாகரிகம்"], ["arts"], {
    mediums: ["si", "en"],
  }),
  al(["hindu-civilization", "Hindu Civilization", "හින්දු ශිෂ්ටාචාරය", "இந்து நாகரிகம்"], ["arts"], {
    mediums: ["ta", "en"],
  }),
  al(["islamic-civilization", "Islamic Civilization", "ඉස්ලාම් ශිෂ්ටාචාරය", "இஸ்லாமிய நாகரிகம்"], ["arts"], {
    mediums: ["ta", "en"],
  }),
  al(["christian-civilization", "Christian Civilization", "ක්‍රිස්තියානි ශිෂ්ටාචාරය", "கிறிஸ்தவ நாகரிகம்"], ["arts"]),
  al(["general-english", "General English", "සාමාන්‍ය ඉංග්‍රීසි", "பொது ஆங்கிலம்"], ["common"]),
  al(["common-general-test", "Common General Test", "සාමාන්‍ය පොදු පරීක්ෂණය", "பொது சாதாரணப் பரீட்சை"], ["common"], {
    shortNames: same("CGT"),
  }),
  al(["git", "General Information Technology", "සාමාන්‍ය තොරතුරු තාක්ෂණය", "பொதுத் தகவல் தொழில்நுட்பம்"], ["common"], {
    shortNames: same("GIT"),
  }),
];

const ol = (row: Row, group: SubjectGroup, extra: Partial<SubjectDef> = {}): SubjectDef => ({
  slug: row[0],
  level: "ol",
  names: l3(row),
  group,
  ...extra,
});

// Shared rows (O/L and Grades 6–10 use the same names)
const MATHS: Row = ["maths", "Mathematics", "ගණිතය", "கணிதம்"];
const SCIENCE: Row = ["science", "Science", "විද්‍යාව", "விஞ்ஞானம்"];
const ENGLISH: Row = ["english", "English", "ඉංග්‍රීසි", "ஆங்கிலம்"];
const HISTORY: Row = ["history", "History", "ඉතිහාසය", "வரலாறு"];
const GEOGRAPHY: Row = ["geography", "Geography", "භූගෝල විද්‍යාව", "புவியியல்"];
const CIVIC: Row = ["civic-education", "Civic Education", "පුරවැසි අධ්‍යාපනය", "குடியியற் கல்வி"];
const HEALTH: Row = ["health-pe", "Health & Physical Education", "සෞඛ්‍යය හා ශාරීරික අධ්‍යාපනය", "சுகாதாரமும் உடற்கல்வியும்"];
const ICT_SHORT: Row = ["ict", "ICT", "තොරතුරු හා සන්නිවේදන තාක්ෂණය", "தகவல் தொடர்பாடல் தொழில்நுட்பம்"];
const BUDDHISM: Row = ["buddhism", "Buddhism", "බුද්ධ ධර්මය", "பௌத்தம்"];
const SAIVANERI: Row = ["saivaneri", "Saivaneri", "ශෛව ධර්මය", "சைவநெறி"];
const ISLAM: Row = ["islam", "Islam", "ඉස්ලාම් ධර්මය", "இஸ்லாம்"];
const CATHOLICISM: Row = ["catholicism", "Catholicism", "කතෝලික ධර්මය", "கத்தோலிக்கம்"];
const CHRISTIANITY: Row = ["christianity", "Christianity", "ක්‍රිස්තියානි ධර්මය", "கிறிஸ்தவம்"];
// REVIEW: second-language names
const SECOND_TAMIL: Row = ["second-language-tamil", "Tamil (Second Language)", "දෙමළ (දෙවන බස)", "தமிழ் (இரண்டாம் மொழி)"];
const SECOND_SINHALA: Row = [
  "second-language-sinhala",
  "Sinhala (Second Language)",
  "සිංහල (දෙවන බස)",
  "சிங்களம் (இரண்டாம் மொழி)",
];

/** §2.5 — core = compulsory subjects, basket = optional groups. */
export const OL_SUBJECTS: SubjectDef[] = [
  ol(MATHS, "core"),
  ol(SCIENCE, "core"),
  ol(ENGLISH, "core"),
  ol(HISTORY, "core"),
  // REVIEW: ta name of sinhala-language and si name of tamil-language were "—" in the spec
  ol(["sinhala-language", "Sinhala Language & Literature", "සිංහල භාෂාව හා සාහිත්‍යය", "சிங்கள மொழியும் இலக்கியமும்"], "core", {
    mediums: ["si"],
  }),
  ol(["tamil-language", "Tamil Language & Literature", "දෙමළ භාෂාව හා සාහිත්‍යය", "தமிழ் மொழியும் இலக்கியமும்"], "core", {
    mediums: ["ta"],
  }),
  ol(BUDDHISM, "core"),
  ol(SAIVANERI, "core"),
  ol(ISLAM, "core"),
  ol(CATHOLICISM, "core"),
  ol(CHRISTIANITY, "core"),
  ol(ICT_SHORT, "basket", { shortNames: same("ICT") }),
  ol(
    ["business-accounting", "Business & Accounting Studies", "ව්‍යාපාර හා ගිණුම්කරණ අධ්‍යයනය", "வணிகமும் கணக்கீட்டுக் கல்வியும்"],
    "basket",
  ),
  ol(GEOGRAPHY, "basket"),
  ol(CIVIC, "basket"),
  ol(HEALTH, "basket"),
  ol(SECOND_TAMIL, "basket", { mediums: ["si", "en"] }),
  ol(SECOND_SINHALA, "basket", { mediums: ["ta", "en"] }),
  // REVIEW: everything below was listed by slug only in the spec
  ol(["english-literature", "English Literature", "ඉංග්‍රීසි සාහිත්‍යය", "ஆங்கில இலக்கியம்"], "basket"),
  ol(["tamil-literature", "Tamil Literature", "දෙමළ සාහිත්‍යය", "தமிழ் இலக்கிய நயம்"], "basket", { mediums: ["ta"] }),
  ol(["sinhala-literature", "Sinhala Literature", "සිංහල සාහිත්‍ය රසාස්වාදය", "சிங்கள இலக்கியம்"], "basket", {
    mediums: ["si"],
  }),
  ol(["entrepreneurship", "Entrepreneurship Studies", "ව්‍යවසායකත්ව අධ්‍යයනය", "தொழில்முனைவுக் கல்வி"], "basket"),
  ol(
    ["agriculture-food-tech", "Agriculture & Food Technology", "කෘෂිකර්මය හා ආහාර තාක්ෂණය", "விவசாயமும் உணவுத் தொழில்நுட்பமும்"],
    "basket",
  ),
  ol(["media-studies", "Communication & Media Studies", "සන්නිවේදනය හා මාධ්‍ය අධ්‍යයනය", "தொடர்பாடலும் ஊடகக் கல்வியும்"], "basket"),
  ol(["design-technology", "Design & Technology", "නිර්මාණකරණය හා තාක්ෂණවේදය", "வடிவமைப்பும் தொழில்நுட்பமும்"], "basket"),
  ol(["art", "Art", "චිත්‍ර", "சித்திரம்"], "basket"),
  ol(["eastern-music", "Music (Oriental)", "සංගීතය (පෙරදිග)", "சங்கீதம் (கீழைத்தேய)"], "basket", { mediums: ["si", "en"] }),
  ol(["carnatic-music", "Music (Carnatic)", "සංගීතය (කර්නාටක)", "சங்கீதம் (கர்நாடக)"], "basket", { mediums: ["ta", "en"] }),
  ol(["western-music", "Music (Western)", "සංගීතය (බටහිර)", "சங்கீதம் (மேலைத்தேய)"], "basket"),
  ol(["dancing", "Dancing", "නර්තනය", "நடனம்"], "basket"),
  ol(["drama-theatre", "Drama & Theatre", "නාට්‍ය හා රංග කලාව", "நாடகமும் அரங்கியலும்"], "basket"),
  ol(["home-economics", "Home Economics", "ගෘහ ආර්ථික විද්‍යාව", "மனைப்பொருளியல்"], "basket"),
];

const gr = (row: Row, extra: Partial<SubjectDef> = {}): SubjectDef => ({
  slug: row[0],
  level: "grade",
  names: l3(row),
  grades: ALL_GRADES,
  ...extra,
});

/** §2.6 — grades 6–10 unless noted. */
export const GRADE_SUBJECTS: SubjectDef[] = [
  gr(MATHS),
  gr(SCIENCE),
  gr(ENGLISH),
  gr(["tamil", "Tamil", "දෙමළ", "தமிழ்"], { mediums: ["ta"] }),
  gr(["sinhala", "Sinhala", "සිංහල", "சிங்களம்"], { mediums: ["si"] }),
  gr(HISTORY),
  gr(GEOGRAPHY),
  gr(CIVIC),
  gr(HEALTH),
  gr(ICT_SHORT, { shortNames: same("ICT") }),
  gr(["pts", "Practical & Technical Skills", "ප්‍රායෝගික හා තාක්ෂණික කුසලතා", "செய்முறையும் தொழில்நுட்பத் திறன்களும்"], {
    shortNames: same("PTS"),
  }),
  gr(BUDDHISM),
  gr(SAIVANERI),
  gr(ISLAM),
  gr(CATHOLICISM),
  gr(CHRISTIANITY),
  gr(SECOND_TAMIL, { mediums: ["si", "en"] }),
  gr(SECOND_SINHALA, { mediums: ["ta", "en"] }),
  gr(["commerce", "Commerce", "වාණිජ", "வர்த்தகம்"], { grades: [10] }), // REVIEW name
];

export const SUBJECTS: SubjectDef[] = [...AL_SUBJECTS, ...OL_SUBJECTS, ...GRADE_SUBJECTS];

// ── 1.5 Package presets ──────────────────────────────────────────────────────────────────

export type PresetDef = {
  slug: string;
  names: L3;
  level: Level;
  stream?: Stream;
  subjectSlugs: string[]; // resolved against SUBJECTS of the same level
};

// REVIEW: preset names in si/ta
export const PRESETS: PresetDef[] = [
  {
    slug: "maths-trio",
    names: { en: "Maths Trio", si: "ගණිත විෂය 3", ta: "கணிதம் – 3 பாடங்கள்" },
    level: "al",
    stream: "bio-maths",
    subjectSlugs: ["combined-maths", "physics", "chemistry"],
  },
  {
    slug: "bio-trio",
    names: { en: "Bio Trio", si: "ජීව විෂය 3", ta: "உயிரியல் – 3 பாடங்கள்" },
    level: "al",
    stream: "bio-maths",
    subjectSlugs: ["biology", "physics", "chemistry"],
  },
  {
    slug: "tech-et-trio",
    names: { en: "Tech – ET Trio", si: "තාක්ෂණ – ET විෂය 3", ta: "தொழில்நுட்பம் – ET 3 பாடங்கள்" },
    level: "al",
    stream: "tech",
    subjectSlugs: ["engineering-technology", "science-for-technology", "ict"],
  },
  {
    // Spec: "BST+SFT+ICT/Agri" — ICT chosen as the default third subject.
    slug: "tech-bst-trio",
    names: { en: "Tech – BST Trio", si: "තාක්ෂණ – BST විෂය 3", ta: "தொழில்நுட்பம் – BST 3 பாடங்கள்" },
    level: "al",
    stream: "tech",
    subjectSlugs: ["bio-systems-technology", "science-for-technology", "ict"],
  },
  {
    slug: "commerce-trio",
    names: { en: "Commerce Trio", si: "වාණිජ විෂය 3", ta: "வர்த்தகம் – 3 பாடங்கள்" },
    level: "al",
    stream: "commerce",
    subjectSlugs: ["accounting", "business-studies", "economics"],
  },
  {
    // Religion is left for the student to tick (it differs per family). The first-language
    // subjects are medium-specific, so the package builder only shows the one that applies.
    slug: "ol-core",
    names: { en: "O/L Core", si: "සා.පෙ. මූලික විෂය", ta: "சா.த முக்கிய பாடங்கள்" },
    level: "ol",
    subjectSlugs: ["maths", "science", "english", "history", "sinhala-language", "tamil-language"],
  },
];

// ── Lookups & DictionaryTerm export ──────────────────────────────────────────────────────

export const subjectKey = (level: Level, slug: string) => `${level}:${slug}`;

export const findSubject = (level: Level, slug: string): SubjectDef | undefined =>
  SUBJECTS.find((s) => s.level === level && s.slug === slug);
export const findCategory = (slug: string): CategoryDef | undefined => CATEGORIES.find((c) => c.slug === slug);
export const findSource = (slug: string): SourceDef | undefined => SOURCES.find((s) => s.slug === slug);

export type DictionaryEntry = { group: DictionaryGroup; key: string; value: L3 };

/** Every term as a flat list (seeded into DictionaryTerm so admins can edit spellings). */
export function dictionaryEntries(): DictionaryEntry[] {
  const out: DictionaryEntry[] = [];
  for (const [key, value] of Object.entries(LEVEL)) out.push({ group: "level", key, value });
  for (const [key, value] of Object.entries(STREAM)) out.push({ group: "stream", key, value });
  for (const [key, value] of Object.entries(TERM)) out.push({ group: "term", key: `term-${key}`, value });
  for (const [key, value] of Object.entries(PART)) out.push({ group: "part", key, value });
  for (const g of [...ALL_GRADES, 11]) out.push({ group: "misc", key: `grade-${g}`, value: GRADE_LABEL(g) });
  for (const c of CATEGORIES) {
    out.push({ group: "category", key: c.slug, value: c.names });
    out.push({ group: "category", key: `${c.slug}:singular`, value: c.singular });
  }
  for (const s of SOURCES) out.push({ group: "source", key: s.slug, value: s.names });
  for (const s of SUBJECTS) out.push({ group: "subject", key: subjectKey(s.level, s.slug), value: s.names });
  return out;
}
