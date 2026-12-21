interface MintLogoProps {
  size?: number;
}

/**
 * Exact Mint v3 pixel "m" mark on a Sol Blaze (#f2412e) rounded tile.
 * Per DESIGN.md: Mint red #f2412e is reserved exclusively for this logo tile and the live dot.
 */
export function MintLogo({ size = 28 }: MintLogoProps) {
  const radius = Math.round(size * 0.22);
  const iconW = Math.round(size * 0.56);
  const iconH = Math.round((iconW * 12.2101) / 15.2626);

  return (
    <span
      className="inline-flex shrink-0 items-center justify-center bg-mint text-white select-none"
      style={{ width: size, height: size, borderRadius: radius }}
      aria-hidden="true"
    >
      <svg
        width={iconW}
        height={iconH}
        viewBox="0 0 15.2626 12.2101"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M0 9.15757H3.05252V12.2101H0V9.15757ZM0 6.10502H3.05252V9.15757H0V6.10502ZM0 3.05252H3.05252V6.10502H0V3.05252ZM0 0H3.05252V3.05252H0V0ZM3.05252 0H6.10505V3.05252H3.05252V0ZM6.10505 3.05252H9.15754V6.10502H6.10505V3.05252ZM6.10505 6.10502H9.15754V9.15757H6.10505V6.10502ZM6.10505 9.15757H9.15754V12.2101H6.10505V9.15757ZM9.15754 0H12.2101V3.05252H9.15754V0ZM12.2101 3.05252H15.2626V6.10502H12.2101V3.05252ZM12.2101 6.10502H15.2626V9.15757H12.2101V6.10502ZM12.2101 9.15757H15.2626V12.2101H12.2101V9.15757Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}
