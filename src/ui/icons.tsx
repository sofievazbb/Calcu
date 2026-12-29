import type { SVGProps } from 'react';

const P: Record<string, string> = {
  home: 'M4 11.5 12 4l8 7.5M6 10v9.5h12V10M10 19.5v-5h4v5',
  learn: 'M4 5.5c3-1 5.5-.6 8 1.2 2.500-1.800 5-2.200 8-1.200v13c-3-1-5.500-.6-8 1.200-2.500-1.800-5-2.200-8-1.200zM12 6.700v13',
  train: 'M4 9v6M7 6.500v11M17 6.500v11M20 9v6M7 12h10',
  compete: 'M8 4h8v5a4 4 0 0 1-8 0zM8 5.500H4.500c0 3 1.300 4.700 3.800 5M16 5.500h3.500c0 3-1.300 4.700-3.800 5M12 13v4M8.500 20h7M10 17h4',
  exam: 'M6 4.500h12v16H6zM9 3h6v3H9zM9 11h6M9 15h4',
  progress: 'M4 20h16M6.500 16.500v-5M11 16.500V7M15.500 16.500v-7M20 16.500V4',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M18.400 5.600l-1.800 1.800M7.400 16.600l-1.800 1.800',
  back: 'M14.500 5 8 12l6.500 7',
  next: 'M9.500 5 16 12l-6.500 7',
  check: 'M5 12.500 10 17.500 19.500 7',
  x: 'M6 6l12 12M18 6 6 18',
  clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.500l3 2',
  lock: 'M6.500 11h11v9h-11zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  heart: 'M12 19.500C6 15.500 4 12.500 4 9.500A4 4 0 0 1 12 7.500a4 4 0 0 1 8 2c0 3-2 6-8 10z',
  bulb: 'M9 17h6M10 20h4M8.500 14.500a5.500 5.500 0 1 1 7 0c-.6.5-.9 1.300-1 2.500h-5c-.1-1.200-.4-2-1-2.500z',
  del: 'M8.500 6H20v12H8.500L3.500 12zM11.500 9.500l5 5M16.500 9.500l-5 5',
  star: 'M12 4l2.400 5 5.600.7-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.700 9.600 9z',
  repeat: 'M5 11a7 7 0 0 1 12.500-3.500L19 9M19 4.500V9h-4.500M19 13a7 7 0 0 1-12.500 3.500L5 15M5 19.500V15h4.500',
  down: 'M12 4v11M7.500 11 12 15.500 16.500 11M5 19.500h14',
  up: 'M12 15.500V4.500M7.500 9 12 4.500 16.500 9M5 19.500h14',
  grid: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
  play: 'M8 5.500v13l10.500-6.500z',
  share: 'M12 14V3.500M8.500 7 12 3.500 15.500 7M7 10.500H5.500v10h13v-10H17',
};
export function Icon({ n, ...p }: { n: keyof typeof P | string } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
      <path d={P[n]} />
    </svg>
  );
}
/** Cuenta de soroban (perfil bicónico): el motivo gráfico de Numa. */
export const BEAD = 'M1 15 L11 2.500 H23 L33 15 L23 27.500 H11 Z';
export function Bead({ fill = 'var(--bead)', edge = 'var(--bead2)', children, className }: { fill?: string; edge?: string; children?: React.ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 34 30" className={className} aria-hidden="true">
      <path d={BEAD} fill={fill} stroke={edge} strokeWidth="1.2" strokeLinejoin="round" />
      {children}
    </svg>
  );
}
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="#0f4a3a" />
      <path d="M20 9v46M44 9v46" stroke="#e9d9bd" strokeWidth="3" />
      <path d="M8 25h48" stroke="#e9d9bd" strokeWidth="4" />
      <path d="M8 17.500 15 11h10l7 6.500-7 6H15zM32 35l7-6.500h10L56 35l-7 6.500H39zM32 49l7-6.500h10L56 49l-7 6.500H39z" fill="#e9b355" />
    </svg>
  );
}
