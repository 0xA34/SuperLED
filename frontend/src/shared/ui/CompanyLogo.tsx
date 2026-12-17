/** Logo SVG đã duyệt; màu lấy từ design tokens theo giao diện hiện tại. */
export function CompanyLogo({ compact = false }: { compact?: boolean }) {
  return (
    <svg viewBox={compact ? '0 0 80 80' : '0 0 620 112'} fill="none" aria-hidden="true" focusable="false" className="block h-auto w-full">
      {compact ? (
        <>
          <g fill="var(--brand-ink)" transform="translate(13 17) skewX(-12)">
            <path d="M0 0H29V10H20V44H9V10H0Z" />
            <path d="M33 0H62V10H53V44H42V10H33Z" />
          </g>
          <path d="M7 67H68L66 71H6Z" fill="var(--brand-line)" />
        </>
      ) : (
        <>
          <g fill="var(--brand-ink)" transform="translate(27 16) skewX(-12)">
            <path d="M0 0H52V13H33V62H19V13H0Z" />
            <path fillRule="evenodd" d="M72 0H98L110 12V50L98 62H72L60 50V12ZM77 14L74 17V45L77 48H93L96 45V17L93 14Z" />
            <path fillRule="evenodd" d="M136 0H154L175 62H160L156 49H134L130 62H115ZM138 36H152L145 14Z" />
            <path d="M182 62V0H196L220 37V0H234V62H220L196 25V62Z" />
            <path d="M136-14H150L158-5H146Z" />
            <path d="M267 0H319V13H300V62H286V13H267Z" />
            <path fillRule="evenodd" d="M329 0H363L377 13V30L367 40L382 62H364L351 42H343V62H329ZM343 13V29H358L363 25V18L358 13Z" />
            <path d="M390 0H404V44L409 49H422L427 44V0H441V49L428 62H403L390 49Z" />
            <path d="M453 62V0H467L491 37V0H505V62H491L467 25V62Z" />
            <path d="M528 0H555L567 12V19H553V17L550 14H533L529 18V44L533 48H550L554 44V38H541V25H568V50L556 62H528L515 49V13Z" />
          </g>
          <path d="M13 90H387L386 94H12Z" fill="var(--brand-line)" />
          <text x="405" y="100" fill="var(--brand-detail)" fontFamily="Arial, Helvetica, sans-serif" fontSize="19" fontWeight="700" letterSpacing="2.2">SINCE 2006</text>
        </>
      )}
    </svg>
  );
}
