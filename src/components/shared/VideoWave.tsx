/** Decorative waveform. Does not load artwork or player scripts from YouTube. */
export function VideoWave() {
  return (
    <svg aria-hidden="true" className="pointer-events-none h-10 w-full min-w-0 text-accent opacity-40"
      viewBox="0 0 160 40" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M2 19v2 M7 17v6 M12 15v10 M17 18v4 M22 13v14 M27 9v22 M32 15v10 M37 11v18 M42 6v28 M47 13v14 M52 9v22 M57 17v6 M62 12v16 M67 16v8 M72 18v4 M77 13v14 M82 9v22 M87 14v12 M92 6v28 M97 3v34 M102 12v16 M107 7v26 M112 16v8 M117 12v16 M122 15v10 M127 18v4 M132 11v18 M137 14v12 M142 16v8 M147 18v4 M152 16v8 M157 19v2" />
    </svg>
  );
}
