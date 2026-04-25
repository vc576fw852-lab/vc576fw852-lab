import { memo } from "react";

/**
 * Renders a number where each digit smoothly rolls vertically when it changes,
 * resembling the iOS Wallet/Stocks rolling-digit treatment.
 */
function _RollingNumber({ value, minDigits = 1 }: { value: number; minDigits?: number }) {
  const safe = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  const str = String(safe).padStart(minDigits, "0");
  return (
    <span aria-label={String(safe)}>
      {str.split("").map((ch, i) => (
        <Digit key={i} char={ch} />
      ))}
    </span>
  );
}

export const RollingNumber = memo(_RollingNumber);

function Digit({ char }: { char: string }) {
  if (!/^[0-9]$/.test(char)) {
    return <span className="digit"><span className="digit-stack" style={{ transform: "translateY(0)" }}><span>{char}</span></span></span>;
  }
  const n = parseInt(char, 10);
  return (
    <span className="digit" aria-hidden="true">
      <span className="digit-stack" style={{ transform: `translateY(-${n * 1.1}em)` }}>
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i}>{i}</span>
        ))}
      </span>
    </span>
  );
}
