import type { Quote } from '@/lib/types/quote';

const money = (n: number) => `$${n.toLocaleString('en-US')}`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/**
 * Itemised fees with the timestamp each one was disclosed.
 *
 * The `volunteered` flag is the interesting column: a fee the company mentioned unprompted
 * is a trust signal, one it only admitted when named is the pattern the whole product
 * exists to expose.
 */
export function FeeBreakdown({
  quote,
  onCite,
}: {
  quote: Quote;
  onCite?: (companyId: string, atS: number) => void;
}) {
  const base = quote.final_total ?? quote.opening_total;
  const feeTotal = quote.fees.reduce((s, f) => s + f.amount, 0);

  return (
    <table className="w-full border-collapse font-sans text-sm">
      <tbody>
        <tr className="border-b border-rule/60">
          <td className="py-2 text-muted">Base rate</td>
          <td className="py-2 text-right tnum">{base === null ? '—' : money(base)}</td>
        </tr>

        {quote.fees.map((fee) => (
          <tr key={fee.name} className="border-b border-rule/60">
            <td className="py-2 text-muted">
              {fee.name.replace(/_/g, ' ')}
              {!fee.volunteered && (
                <span className="ml-2 text-[10px] uppercase tracking-wider text-accent">
                  · only after being asked
                </span>
              )}
            </td>
            <td className="py-2 text-right tnum">
              {money(fee.amount)}
              {onCite && (
                <button
                  type="button"
                  onClick={() => onCite(quote.company_id, fee.disclosed_at_s)}
                  className="cite ml-2 text-xs"
                  aria-label={`Play the moment the ${fee.name.replace(/_/g, ' ')} fee was disclosed`}
                >
                  ▶ {clock(fee.disclosed_at_s)}
                </button>
              )}
            </td>
          </tr>
        ))}

        <tr>
          <td className="py-3 font-serif text-base">
            All-in{' '}
            {quote.binding ? (
              <span className="text-xs uppercase tracking-wider text-muted">· binding</span>
            ) : (
              <span className="text-xs uppercase tracking-wider text-accent underline decoration-dotted">
                · not binding
              </span>
            )}
          </td>
          <td className="py-3 text-right font-serif text-xl tnum">
            {base === null ? '—' : money(base + feeTotal)}
          </td>
        </tr>
      </tbody>
    </table>
  );
}
