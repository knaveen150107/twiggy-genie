import { useEffect, useState } from 'react';

interface PaintSplashOverlayProps {
  triggerKey: number;
}

export function PaintSplashOverlay({ triggerKey }: PaintSplashOverlayProps) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (triggerKey === 0) return;
    setActive(true);
    const t = window.setTimeout(() => setActive(false), 980);
    return () => window.clearTimeout(t);
  }, [triggerKey]);

  if (!active) return null;

  return (
    <div
      key={triggerKey}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[100] overflow-hidden"
    >
      {/* Layer 1: Warm amber leading curved paint sheet (100% full-page body) */}
      <svg
        viewBox="0 0 1440 1200"
        preserveAspectRatio="none"
        className="paint-wave paint-wave-back fixed top-[-15vh] left-0 h-[130vh] w-screen"
      >
        <path
          d="M0,120
             C200,20 380,210 580,100
             C780,-10 960,200 1160,90
             C1300,15 1380,120 1440,80
             L1440,1080
             C1260,1190 1080,990 880,1110
             C680,1220 500,990 300,1100
             C160,1180 60,1080 0,1060 Z"
          fill="#ff9233"
        />
      </svg>

      {/* Layer 2: Rich glossy orange liquid paint sheet (100% full-page body) */}
      <svg
        viewBox="0 0 1440 1200"
        preserveAspectRatio="none"
        className="paint-wave paint-wave-main fixed top-[-15vh] left-0 h-[130vh] w-screen"
      >
        <defs>
          <linearGradient id="twiggyPaintWave" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ff7a18" />
            <stop offset="50%" stopColor="#ff5a00" />
            <stop offset="100%" stopColor="#e04300" />
          </linearGradient>
        </defs>
        <path
          d="M0,110
             C190,10 390,215 600,95
             C810,-15 990,210 1190,95
             C1320,20 1390,125 1440,85
             L1440,1090
             C1250,1200 1060,985 860,1110
             C660,1225 480,985 280,1105
             C140,1185 50,1090 0,1070 Z"
          fill="url(#twiggyPaintWave)"
        />
      </svg>
    </div>
  );
}
