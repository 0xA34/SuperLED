import { Svg, type IconProps } from './base';

export const IconVideo = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2.5" y="6" width="13" height="12" rx="1.6" />
    <path d="m15.5 10.5 6-3.5v10l-6-3.5" />
  </Svg>
);

export const IconImage = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="16" rx="1.8" />
    <circle cx="8.5" cy="9.5" r="1.5" />
    <path d="m21 15.5-4.5-4.5L6 21.5" />
  </Svg>
);

export const IconFile = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14 2.5H6.5A1.5 1.5 0 0 0 5 4v16a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 20V7.5Z" />
    <path d="M14 2.5v5h5" />
  </Svg>
);

export const IconImageOff = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2 2l20 20" />
    <path d="M9.5 4H19a1.8 1.8 0 0 1 1.8 1.8V17" />
    <path d="M20.8 20.2a1.8 1.8 0 0 1-1.8 1.8H5a1.8 1.8 0 0 1-1.8-1.8V5.8c0-.7.4-1.3 1-1.6" />
    <path d="m3.5 16.5 5-5 3 3 2-2 4.5 4.5" />
  </Svg>
);

export const IconBell = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 8.5a6 6 0 0 1 12 0c0 6.5 2.5 8 2.5 8h-17S6 15 6 8.5" />
    <path d="M10.3 20a2 2 0 0 0 3.4 0" />
  </Svg>
);

export const IconTag = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 3h8.6L21 12.4 12.4 21 3 11.6Z" />
    <circle cx="7.5" cy="7.5" r="1.4" />
  </Svg>
);

export const IconLink2 = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10 13a5 5 0 0 0 7.1 0l2.4-2.4a5 5 0 0 0-7.1-7.1L11 4.9" />
    <path d="M14 11a5 5 0 0 0-7.1 0l-2.4 2.4a5 5 0 0 0 7.1 7.1l1.4-1.4" />
  </Svg>
);

export const IconUnlink = (p: IconProps) => (
  <Svg {...p}>
    <path d="m18.8 13.4 1.7-1.7a4.6 4.6 0 0 0-6.5-6.5l-1.7 1.7" />
    <path d="M5.2 10.6 3.5 12.3a4.6 4.6 0 0 0 6.5 6.5l1.7-1.7" />
    <path d="m8 8 8 8" />
  </Svg>
);

export const IconArrowsUpDown = (p: IconProps) => (
  <Svg {...p}>
    <path d="m7 15 5 5 5-5" />
    <path d="m7 9 5-5 5 5" />
  </Svg>
);
