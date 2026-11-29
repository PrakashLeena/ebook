export type PaidActionStrings = { buy: string; download: string; owned: string; downloadsLeft: string };

/**
 * Paid rows always show Buy: there are no public accounts, so pages never know who owns what.
 * Buyers download through the private link emailed after payment (/[lang]/download/[orderId]?t=…).
 */
export function PaidAction({ id, lang, strings }: { id: string; label: string; lang: string; strings: PaidActionStrings }) {
  return (
    <a
      href={`/${lang}/checkout/${id}`}
      rel="nofollow"
      className="grid min-h-11 shrink-0 place-items-center rounded-[10px] bg-paid px-3 text-[13px] font-bold text-white transition-transform duration-150 active:scale-[0.96]"
    >
      {strings.buy}
    </a>
  );
}
