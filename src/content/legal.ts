/**
 * ⚠️ DRAFT legal text — REVIEW BEFORE LAUNCH with a Sri Lankan lawyer / accountant.
 * Fill every [PLACEHOLDER], then set LEGAL_IS_DRAFT = false to hide the draft banner.
 * Written in English; the ta/si pages show a localized "English only" note above it.
 */
export const LEGAL_IS_DRAFT = true;
export const LEGAL_LAST_UPDATED = "2026-11-28";

const CONTACT = "info@ank.tech";
const BUSINESS = "[BUSINESS NAME]";
const ADDRESS = "[REGISTERED ADDRESS, Sri Lanka]";
const PHONE = "[PHONE NUMBER]";

export type LegalSection = { heading: string; paragraphs: string[] };
export type LegalDoc = { sections: LegalSection[] };

export const TERMS: LegalDoc = {
  sections: [
    {
      heading: "1. Who we are",
      paragraphs: [
        `This website ("e-book") is operated by ${BUSINESS}, ${ADDRESS}. Contact: ${CONTACT}, ${PHONE}.`,
        "By using the website you agree to these terms. If you do not agree, please do not use the website.",
      ],
    },
    {
      heading: "2. Free past papers",
      paragraphs: [
        "Free past papers, model papers and term test papers are provided for personal, non-commercial study only. Copyright in examination papers belongs to the Department of Examinations, provincial departments, schools or the original authors.",
        "You may download and print them for your own study or to help your own children or students. You may not sell them, re-publish them on another website, or remove any notices from them.",
        "If you own the copyright in any document on this website and want it removed, email us and we will act promptly.",
      ],
    },
    {
      heading: "3. No accounts needed",
      paragraphs: [
        "You do not need an account. When you buy, you give us your name, email and mobile number; we email you a private download link for that order. Keep the link and access to your email secure — anyone with the link can use its downloads.",
        "We may disable download links that are abused, used to bypass download limits, or shared.",
      ],
    },
    {
      heading: "4. Paid e-books and special papers",
      paragraphs: [
        "Prices are shown in Sri Lankan Rupees (LKR) and include any applicable taxes unless stated otherwise. Payments are processed by PayHere; we never see or store your full card details.",
        "After a successful payment you receive a personal, non-transferable licence to download the purchased file for your own study. Each purchase allows a limited number of downloads (shown on the product page) through the private link we email you. If you lose it, you can request a new link with your email and order number.",
        "Purchased files carry a personal watermark with your email and order number. Sharing, re-selling or uploading purchased files anywhere is not allowed and may lead to the link being disabled and legal action.",
      ],
    },
    {
      heading: "5. Accuracy and availability",
      paragraphs: [
        "We try to keep papers complete and correctly labelled, but we cannot guarantee that every document is error-free. Always check with your school or the official source when in doubt.",
        "The website may be unavailable at times for maintenance or for reasons outside our control.",
      ],
    },
    {
      heading: "6. Limitation of liability",
      paragraphs: [
        "To the extent permitted by law, our total liability for any claim related to a purchase is limited to the amount you paid for that purchase.",
      ],
    },
    {
      heading: "7. Governing law",
      paragraphs: ["These terms are governed by the laws of Sri Lanka. Courts in Sri Lanka have jurisdiction over any dispute."],
    },
    {
      heading: "8. Changes",
      paragraphs: ["We may update these terms. The date at the top of this page shows the latest version."],
    },
  ],
};

export const PRIVACY: LegalDoc = {
  sections: [
    {
      heading: "1. What we collect",
      paragraphs: [
        "Purchases: your name, email address and mobile number, which we use to deliver your download link and which are shared with PayHere to process the payment.",
        "Order details: order number, item, amount, payment status and the masked card details PayHere sends us (never full card numbers).",
        "Security and abuse prevention: a one-way hash of your IP address (we do not store raw IP addresses), browser type, download counts and timestamps.",
        "Messages you send through the contact form.",
      ],
    },
    {
      heading: "2. Why we use it",
      paragraphs: [
        "To deliver free and purchased files, email your download links, prevent abuse and fraud, answer your messages, and meet legal and accounting obligations.",
        "We do not sell your personal data and we do not use it for advertising.",
      ],
    },
    {
      heading: "3. Cookies",
      paragraphs: [
        "When you check out we set one short-lived essential cookie (HttpOnly, Secure, SameSite=Lax, about 2 hours) so only your browser can see your order after paying. We do not use advertising or tracking cookies.",
      ],
    },
    {
      heading: "4. Service providers",
      paragraphs: [
        "We use trusted providers to run the website: Vercel (hosting), MongoDB Atlas (database), Cloudflare (file storage, bot protection), Resend (email) and PayHere (payments). They process data only to provide their service to us.",
      ],
    },
    {
      heading: "5. How long we keep it",
      paragraphs: [
        "Purchase records are kept as long as required for accounting and to support your downloads. Download logs are deleted automatically after 180 days.",
      ],
    },
    {
      heading: "6. Children",
      paragraphs: [
        "Many of our users are students. If you are under 18, please use the website with a parent or guardian's permission, especially before making a purchase.",
      ],
    },
    {
      heading: "7. Your choices",
      paragraphs: [
        `You can ask us for a copy of your data, to correct it, or to delete it by emailing ${CONTACT}. Some purchase records must be kept for legal reasons.`,
      ],
    },
    {
      heading: "8. Contact",
      paragraphs: [`${BUSINESS}, ${ADDRESS}. Email: ${CONTACT}. Phone: ${PHONE}.`],
    },
  ],
};

export const REFUND: LegalDoc = {
  sections: [
    {
      heading: "1. Digital products",
      paragraphs: [
        "All paid products are digital files delivered instantly after payment. Because they can be downloaded immediately, purchases are generally non-refundable once the file has been downloaded.",
      ],
    },
    {
      heading: "2. When we will refund",
      paragraphs: [
        "You were charged but the file was never delivered and we cannot fix it.",
        "The file is damaged, incomplete, or clearly not what the product page described, and we cannot provide a corrected file.",
        "You were charged twice for the same item.",
        "Request within 7 days of purchase. Refunds are made to the original payment method through PayHere, usually within 5–10 working days depending on your bank.",
      ],
    },
    {
      heading: "3. How to ask",
      paragraphs: [
        `Email ${CONTACT} with your order number (starts with "EB-"), the email you used, and a short description of the problem.`,
      ],
    },
    {
      heading: "4. After a refund or chargeback",
      paragraphs: ["When a purchase is refunded or charged back, its download link stops working."],
    },
    {
      heading: "5. Free papers",
      paragraphs: ["Free past papers are free — no payment, so nothing to refund."],
    },
  ],
};
