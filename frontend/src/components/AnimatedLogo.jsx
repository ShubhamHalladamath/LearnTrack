import React from 'react';
import bookLogoMask from '../assets/learntrack-logo-book.png';
import wordmarkLogoMask from '../assets/learntrack-logo-wordmark.png';

/**
 * Large animated LearnTrack logo rendered via CSS alpha masks so the ink
 * adapts natively to both the vintage cream light theme and AMOLED Green dark theme.
 */
export default function AnimatedLogo({ className = '' }) {
  const bookMaskStyle = {
    aspectRatio: '403 / 292',
    WebkitMaskImage: `url(${bookLogoMask})`,
    maskImage: `url(${bookLogoMask})`,
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
  };

  const wordmarkMaskStyle = {
    aspectRatio: '1376 / 228',
    WebkitMaskImage: `url(${wordmarkLogoMask})`,
    maskImage: `url(${wordmarkLogoMask})`,
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
  };

  return (
    <div
      className={`lt-hero-logo group relative inline-flex flex-col items-center select-none ${className}`}
      aria-label="LearnTrack"
      role="img"
    >
      {/* Subtle botanical desk glow behind the logo (very gentle, never neon) */}
      <div
        aria-hidden="true"
        className="lt-logo-aura pointer-events-none absolute -inset-x-8 -inset-y-6 rounded-full"
      />

      {/* Big lockup: open book mark + sweeping LearnTrack wordmark */}
      <div className="relative flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-5 w-full">
        {/* Book mark icon */}
        <div className="lt-logo-book-wrap relative shrink-0 w-28 sm:w-32 md:w-36 lg:w-40 transition-transform duration-500 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.04]">
          <div className="lt-logo-book-float">
            <div className="lt-logo-book relative w-full" style={bookMaskStyle}>
              <div className="lt-logo-sheen" aria-hidden="true" />
            </div>
          </div>
        </div>

        {/* Italic serif LearnTrack wordmark */}
        <div className="lt-logo-wordmark-wrap relative w-[290px] sm:w-[360px] md:w-[420px] lg:w-[460px] max-w-[88vw] transition-transform duration-500 ease-out group-hover:translate-x-0.5">
          <div className="lt-logo-wordmark relative w-full" style={wordmarkMaskStyle}>
            <div className="lt-logo-sheen lt-logo-sheen-delay" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Vintage hand-inked botanical rule drawing outward from center */}
      <div
        aria-hidden="true"
        className="mt-5 flex items-center justify-center gap-3 w-full max-w-[360px] sm:max-w-[460px]"
      >
        <span className="lt-rule-line lt-rule-left h-px flex-1" />
        <span className="lt-rule-diamond w-2 h-2 rotate-45 border border-primary/80 bg-primary/25 shrink-0" />
        <span className="lt-rule-line lt-rule-right h-px flex-1" />
      </div>
    </div>
  );
}
