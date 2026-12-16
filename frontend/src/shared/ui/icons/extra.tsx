import { Svg, type IconProps } from './base';

export const IconCheckCheck = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2.5 12.5 6 16l7.5-8" />
    <path d="m11.5 14.5 2.5 2.5 7.5-8" />
  </Svg>
);

export const IconArrowUpFromLine = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 18V6" />
    <path d="m6.5 11 5.5-5.5L17.5 11" />
    <path d="M4 21h16" />
  </Svg>
);

export const IconZap = (p: IconProps) => (
  <Svg {...p}>
    <path d="M13 2.5 4 14h6.5L11 21.5 20 10h-6.5Z" />
  </Svg>
);

export const IconTerminal = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2.5" y="4" width="19" height="16" rx="1.8" />
    <path d="m7 9.5 3 2.5-3 2.5" />
    <path d="M12.5 14.5h4.5" />
  </Svg>
);

export const IconGrid = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="1" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="1" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="1" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="1" />
  </Svg>
);

export const IconRows = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="4" width="17" height="4.5" rx="1" />
    <rect x="3.5" y="11" width="17" height="4.5" rx="1" />
    <rect x="3.5" y="18" width="17" height="2.5" rx="1" />
  </Svg>
);

export const IconArrowRight = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 12h16" />
    <path d="m14 6 6 6-6 6" />
  </Svg>
);

export const IconCornerDownRight = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 4v8a4 4 0 0 0 4 4h12" />
    <path d="m15 11 5 5-5 5" />
  </Svg>
);

export const IconPower = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3v9" />
    <path d="M6.4 6.6a8 8 0 1 0 11.2 0" />
  </Svg>
);

export const IconSunrise = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3v4" />
    <path d="m5.6 9.6 1.8 1.8" />
    <path d="m18.4 9.6-1.8 1.8" />
    <path d="M2.5 18h19" />
    <path d="m8 6 4-3 4 3" />
    <path d="M7 18a5 5 0 0 1 10 0" />
  </Svg>
);

export const IconHardDrive = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2.5" y="13" width="19" height="7" rx="1.6" />
    <path d="M5 13 7.5 5h9L19 13" />
    <path d="M6.5 16.5h.01" />
    <path d="M10 16.5h.01" />
  </Svg>
);
