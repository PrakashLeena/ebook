/**
 * Legal text for /[lang]/terms, /[lang]/privacy, /[lang]/refund-policy.
 * Matches the CURRENT model: student accounts, in-app Library reader (no paid downloads),
 * PayHere checkout on the website only, free past papers without an account.
 *
 * BUSINESS / OWNER / PHONE must match the PayHere application exactly; ADDRESS is the country only
 * (owner request, docs/12 §3). They are also
 * shown in the site footer and on the contact page (LEGAL_CONTACT).
 * Not legal advice — have it checked by a Sri Lankan lawyer when the business grows.
 * Written in English; the ta/si pages show a localized "English only" note above it.
 */
import { siteConfig } from "@/config/site";
import { SITE_NAME } from "@/shared/brand";
export const LEGAL_IS_DRAFT = false;
export const LEGAL_LAST_UPDATED = "2026-12-05";

const SITE = "www.slbook.website";
/** Single source: NEXT_PUBLIC_CONTACT_EMAIL, default info@annek.tech (src/lib/env.schema.ts). */
const CONTACT = siteConfig.contactEmail;
const BUSINESS = "Annek";
const OWNER = "Ganaprakash Lenai Kiboxson";
/** Owner request (docs/12 §3): country only, no street address. */
const ADDRESS = "Sri Lanka";
const PHONE = "0701269689";

/** Business details for the footer and contact page (PayHere / bank review). */
export const LEGAL_CONTACT = { business: BUSINESS, owner: OWNER, address: ADDRESS, phone: PHONE, email: CONTACT } as const;

export type LegalSection = { heading: string; paragraphs: string[] };
export type LegalDoc = { sections: LegalSection[] };

/* ─────────────────────────────── TERMS & CONDITIONS ─────────────────────────────── */

export const TERMS: LegalDoc = {
  sections: [
    {
      heading: "1. About us",
      paragraphs: [
        `The website ${SITE} and the ${SITE_NAME} mobile app (together, "${SITE_NAME}", "we", "us") are operated by ${BUSINESS} (proprietor: ${OWNER}), ${ADDRESS}. Email: ${CONTACT}. Phone: ${PHONE}.`,
        `${SITE_NAME} is an independent educational platform. It is not affiliated with, or endorsed by, the Department of Examinations, the Ministry of Education or any school or provincial department of Sri Lanka.`,
        `By using ${SITE_NAME} you agree to these Terms and Conditions, our Privacy Policy and our Refund & Return Policy. If you do not agree, please do not use ${SITE_NAME}.`,
      ],
    },
    {
      heading: "2. Students under 18",
      paragraphs: [
        `Many of our users are school students. If you are under 18, you may use ${SITE_NAME} only with the permission of a parent or guardian. Purchases by anyone under 18 must be made by, or with the permission of, a parent or guardian, who accepts these terms on the student's behalf.`,
      ],
    },
    {
      heading: "3. Free past papers",
      paragraphs: [
        "Free past papers, model papers, marking schemes and term test papers can be viewed and downloaded without an account, for personal, non-commercial study only.",
        "Copyright in examination papers belongs to the Department of Examinations, provincial departments, schools or the original authors. You may not sell them, re-publish them on another website or app, or remove any notices from them.",
        `If you own the rights to any document on ${SITE_NAME} and want it removed or credited, email ${CONTACT} and we will act promptly.`,
      ],
    },
    {
      heading: "4. Student accounts",
      paragraphs: [
        "An account is needed only to buy paid items and to read them in your Library. You can sign in with Google or with a one-time code sent to your email.",
        "Your account is personal. Keep access to your email and Google account secure, and do not share your account with others.",
        "For content protection, an account can be signed in on at most 2 devices at the same time. Signing in on a third device signs out the device that signed in earliest. You can see and sign out your devices on your Account page.",
        "You can delete your account at any time from your Account page. This deletes your profile and signs you out on every device. Purchase records are kept as required by law; if you later sign in again with the same email address, those purchases are linked to your new account and reappear in your Library.",
      ],
    },
    {
      heading: `5. Paid books, notes and special papers`,
      paragraphs: [
        `When you buy a paid item you receive a personal, non-transferable, non-exclusive licence to read it inside your ${SITE_NAME} Library, on our website or in our mobile app, while signed in to your account. You do not receive a downloadable PDF file, and the item cannot be printed or downloaded.`,
        "Every page you open shows a personal watermark with your name, email address and order number.",
        `Your access continues for as long as your account is active and the ${SITE_NAME} service operates. If we ever have to close the service, we will make reasonable efforts to give you advance notice by email.`,
      ],
    },
    {
      heading: "6. Prices and payment",
      paragraphs: [
        "All prices are shown in Sri Lankan Rupees (LKR) and are the full amount you pay for the item. Prices may change at any time, but a change never affects an order you have already paid for.",
        "Payments are made on our website only and are processed securely by PayHere (PayHere (Pvt) Ltd), using the payment methods PayHere offers (such as Visa, Mastercard, American Express, eZ Cash, mCash, Genie and internet banking). We never see or store your full card details.",
        "Purchases cannot be made inside the mobile app. Items you buy on the website appear in the app's Library automatically when you sign in with the same account.",
        "We may cancel an order that was placed at an obviously wrong price or that we reasonably believe is fraudulent. If we cancel a paid order, we refund the full amount.",
      ],
    },
    {
      heading: "7. Delivery",
      paragraphs: [
        "All paid items are digital. Nothing is shipped and there are no delivery charges.",
        "Delivery is immediate: as soon as PayHere confirms your payment (usually within a few minutes), the item appears in your Library and we email you a receipt.",
        `If a paid item does not appear in your Library within 24 hours of a successful payment, contact ${CONTACT} with your order number and we will fix it or refund you.`,
      ],
    },
    {
      heading: "8. Refunds and returns",
      paragraphs: [
        `Refunds are handled under our Refund & Return Policy at https://${SITE}/en/refund-policy.`,
      ],
    },
    {
      heading: "9. Acceptable use",
      paragraphs: [
        `You must not: copy, photograph, screen-record, screenshot or otherwise reproduce paid content to share it; re-sell, upload or distribute any paid content; share your account; try to bypass watermarks, device limits or other protections; use bots, scrapers or automated tools on ${SITE_NAME}; or use ${SITE_NAME} for anything unlawful.`,
        "If we find misuse, we may suspend or close the account involved without a refund, and we may take legal action for copyright infringement.",
      ],
    },
    {
      heading: "10. Intellectual property",
      paragraphs: [
        `The ${SITE_NAME} name, logo, website and app design, and all paid books and notes are owned by us or by the authors and publishers who license them to us. Nothing in these terms transfers ownership of any content to you.`,
      ],
    },
    {
      heading: "11. Accuracy and availability",
      paragraphs: [
        "We try to keep every paper complete and correctly labelled, but we cannot guarantee that every document is free of errors. If in doubt, check with your school or the official source.",
        `${SITE_NAME} may sometimes be unavailable for maintenance or for reasons outside our control.`,
      ],
    },
    {
      heading: "12. Limitation of liability",
      paragraphs: [
        "To the extent permitted by Sri Lankan law, our total liability for any claim related to a purchase is limited to the amount you paid for that purchase, and we are not liable for indirect or consequential loss, including exam results. Nothing in these terms limits any right you have under the Consumer Affairs Authority Act or other laws that cannot be excluded.",
      ],
    },
    {
      heading: "13. Governing law",
      paragraphs: ["These terms are governed by the laws of the Democratic Socialist Republic of Sri Lanka, and the courts of Sri Lanka have jurisdiction over any dispute."],
    },
    {
      heading: "14. Changes to these terms",
      paragraphs: ["We may update these terms. The date at the top of this page shows the latest version. Changes do not affect orders already paid for."],
    },
    {
      heading: "15. Contact",
      paragraphs: [`${BUSINESS}, ${ADDRESS}. Email: ${CONTACT}. Phone: ${PHONE}.`],
    },
  ],
};

/* ─────────────────────────────── PRIVACY POLICY ─────────────────────────────── */

export const PRIVACY: LegalDoc = {
  sections: [
    {
      heading: "1. Who we are",
      paragraphs: [
        `${BUSINESS} (proprietor: ${OWNER}), ${ADDRESS}, operates ${SITE} and the ${SITE_NAME} mobile app and is responsible for your personal data. Contact: ${CONTACT}, ${PHONE}.`,
        "We follow the Personal Data Protection Act, No. 9 of 2022, of Sri Lanka.",
      ],
    },
    {
      heading: "2. What we collect",
      paragraphs: [
        "Browsing and free downloads (no account): a one-way hash of your IP address (we do not store the raw IP address for this), browser type, pages and files requested, and timestamps. Your chosen language is remembered in a cookie.",
        "Your account: your name and email address (from Google if you sign in with Google), your preferred medium, your mobile number (asked for at your first purchase, or if you add it) and, if you add it, your grade or level.",
        "Purchases: your name, email address and mobile number (needed by PayHere), order number, item, amount, payment status and the masked card details PayHere sends us. We never receive or store full card numbers.",
        "Library use: which items you open, your reading position, and the devices and browsers signed in to your account (browser and device type, sign-in time and IP address). You can see this list on your Account page.",
        "Messages you send through the contact form (delivered to our email inbox) or by email.",
      ],
    },
    {
      heading: "3. How we use it",
      paragraphs: [
        `To run ${SITE_NAME}: show and deliver free papers, create and secure your account, process payments, put purchases in your Library, send receipts and sign-in codes, and answer your messages.`,
        "To protect content and prevent abuse: watermark pages with your name, email and order number, enforce the 2-device limit and page-view limits, and detect fraud, scraping and account sharing.",
        "To meet legal, tax and accounting obligations.",
        "We do not sell your personal data, we do not show advertising, and we do not use your data for advertising or profiling.",
      ],
    },
    {
      heading: "4. Legal basis",
      paragraphs: [
        `We process your data to perform our contract with you (your account and purchases), for our legitimate interests in keeping ${SITE_NAME} secure and preventing piracy, to comply with the law, and, where needed, with your consent (or a parent's or guardian's consent for students under 18).`,
      ],
    },
    {
      heading: "5. Cookies",
      paragraphs: [
        "We only use essential cookies: a sign-in session cookie (HttpOnly, Secure), a short-lived checkout cookie (about 2 hours) that links a payment to your browser, and a language cookie. Cloudflare Turnstile, our bot-protection check, may set its own essential cookie.",
        "We do not use advertising, tracking or social-media cookies.",
      ],
    },
    {
      heading: "6. Who we share it with",
      paragraphs: [
        `Only with the service providers we need to run ${SITE_NAME}, who process it on our behalf: PayHere (payments), Vercel (website hosting), MongoDB Atlas (database), Cloudflare (file storage and bot protection), Resend (emails) and Google (only if you choose Google sign-in).`,
        "Some of these providers store data outside Sri Lanka (for example in Singapore or the USA). They are well-established companies that protect data with industry-standard security.",
        "We may also disclose data if required by Sri Lankan law, a court order or a lawful request from a public authority.",
      ],
    },
    {
      heading: "7. How long we keep it",
      paragraphs: [
        "Account data: until you delete your account. Purchase records: as long as required by Sri Lankan tax and accounting law, even after an account is deleted. Sign-in sessions (with each device's IP address and browser): deleted when you sign out, when the device is signed out by the 2-device limit, or after 30 days without use. Download logs (hashed IP only): deleted automatically after 180 days. Rate-limit counters: deleted automatically within a day. Security and administration audit records (hashed IP only): kept as long as needed to protect the service and investigate misuse. Contact messages: up to 2 years.",
      ],
    },
    {
      heading: "8. Security",
      paragraphs: [
        "We use HTTPS everywhere, secure HttpOnly cookies, hashed IP addresses in our logs, role-based access for administrators, and private storage for paid content. No system is 100% secure, but we work to protect your data and will tell you and the authorities about any serious breach as the law requires.",
      ],
    },
    {
      heading: "9. Children",
      paragraphs: [
        `Many of our users are under 18. Students under 18 should use ${SITE_NAME} and make purchases with a parent's or guardian's permission. We collect only the data needed to provide the service. A parent or guardian can contact us to review or delete a student's data.`,
      ],
    },
    {
      heading: "10. Your rights",
      paragraphs: [
        `You can ask to access, correct or delete your personal data, withdraw consent, or object to processing by emailing ${CONTACT}. You can delete your account yourself from your Account page. We reply within 21 days. Some purchase records must be kept for legal reasons.`,
        "If you are unhappy with how we handle your data, you can complain to the Data Protection Authority of Sri Lanka.",
      ],
    },
    {
      heading: "11. Mobile app",
      paragraphs: [
        `The ${SITE_NAME} app uses the same account and the same data as the website. It blocks screenshots and screen recording on reader screens, where the phone's operating system allows this, to protect paid content. It does not contain advertising or third-party tracking SDKs.`,
      ],
    },
    {
      heading: "12. Changes and contact",
      paragraphs: [
        "We may update this policy. The date at the top of this page shows the latest version.",
        `${BUSINESS}, ${ADDRESS}. Email: ${CONTACT}. Phone: ${PHONE}.`,
      ],
    },
  ],
};

/* ─────────────────────────────── REFUND & RETURN POLICY ─────────────────────────────── */

export const REFUND: LegalDoc = {
  sections: [
    {
      heading: "1. Overview",
      paragraphs: [
        `Everything we sell is digital (books, notes and special papers read inside your ${SITE_NAME} Library). There are no physical products, so nothing is posted back to us. This policy explains when we refund a digital purchase.`,
      ],
    },
    {
      heading: "2. Full refund — not yet opened",
      paragraphs: [
        "If you have not opened the item in your Library, you can ask for a full refund within 7 days of purchase for any reason.",
      ],
    },
    {
      heading: "3. Full refund — problems on our side",
      paragraphs: [
        "Even after you have opened an item, you get a full refund if, within 14 days of purchase:",
        "• you were charged but the item never appeared in your Library and we cannot fix it within 3 working days;",
        "• the item is damaged, has missing or unreadable pages, or is clearly different from its description, and we cannot provide a corrected version within 3 working days;",
        "• you cannot read the item because of a technical fault on our side that we cannot fix within 3 working days;",
        "• you were charged more than once for the same item.",
      ],
    },
    {
      heading: "4. Exchanges",
      paragraphs: [
        "If you bought the wrong item (for example the wrong medium, subject or year) and have not opened it, we can swap it for the correct item of the same or lower price within 7 days of purchase. Contact us before opening it.",
      ],
    },
    {
      heading: "5. When we cannot refund",
      paragraphs: [
        "• after an item has been opened, except in the cases in section 3;",
        "• requests made after the time limits above;",
        "• accounts suspended for breaking our Terms and Conditions (for example sharing an account or copying content);",
        "• free past papers, which cost nothing.",
      ],
    },
    {
      heading: "6. How to request a refund",
      paragraphs: [
        `Email ${CONTACT} (or call ${PHONE}) with your order number (it starts with "EB-"), the email address of your ${SITE_NAME} account, and the reason. We reply within 3 working days.`,
      ],
    },
    {
      heading: "7. How refunds are paid",
      paragraphs: [
        "Approved refunds are made in full, without any fee, to the original payment method through PayHere. We start the refund within 3 working days of approval; it usually reaches your account within 5–14 working days, depending on your bank or wallet provider.",
        "When a purchase is refunded, the item is removed from your Library.",
      ],
    },
    {
      heading: "8. Cancellations",
      paragraphs: [
        "An order that is started but not paid is cancelled automatically after 2 hours and nothing is charged. A paid order cannot be cancelled, but sections 2–4 above still apply.",
      ],
    },
    {
      heading: "9. Chargebacks",
      paragraphs: [
        "Please contact us before disputing a payment with your bank — we usually resolve problems faster. If a payment is charged back, access to the item is removed while the dispute is open.",
      ],
    },
    {
      heading: "10. Contact",
      paragraphs: [`${BUSINESS}, ${ADDRESS}. Email: ${CONTACT}. Phone: ${PHONE}.`],
    },
  ],
};
