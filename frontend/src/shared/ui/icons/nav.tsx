import { Svg, type IconProps } from './base';

export const IconDashboard = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="3" width="7.5" height="9" rx="1.2" />
    <rect x="13.5" y="3" width="7.5" height="5.5" rx="1.2" />
    <rect x="13.5" y="12" width="7.5" height="9" rx="1.2" />
    <rect x="3" y="15.5" width="7.5" height="5.5" rx="1.2" />
  </Svg>
);

export const IconMonitor = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2.5" y="4" width="19" height="12.5" rx="1.6" />
    <path d="M8 20.5h8" />
    <path d="M12 16.5v4" />
  </Svg>
);

export const IconMonitorPlay = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2.5" y="4" width="19" height="12.5" rx="1.6" />
    <path d="M8 20.5h8" />
    <path d="M12 16.5v4" />
    <path d="m10.5 7.8 5 2.7-5 2.7Z" />
  </Svg>
);

export const IconLink = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 15 15 9" />
    <path d="M10.5 6.5 12 5a4.24 4.24 0 0 1 6 6l-1.5 1.5" />
    <path d="M13.5 17.5 12 19a4.24 4.24 0 0 1-6-6l1.5-1.5" />
  </Svg>
);

export const IconFolder = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.2l2 2.4h8.8A1.5 1.5 0 0 1 21 9.9v8.6a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5Z" />
  </Svg>
);

export const IconListMusic = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 6h11" />
    <path d="M3 12h8" />
    <path d="M3 18h8" />
    <path d="M17 17.5a2 2 0 1 0 4 0V5.8a1 1 0 0 0-1.2-1L16 5.8" />
  </Svg>
);

export const IconCalendarClock = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="4.5" width="18" height="16.5" rx="1.8" />
    <path d="M8 2.5v4" />
    <path d="M16 2.5v4" />
    <path d="M3 9.5h18" />
    <path d="M12 13v3l2 1.2" />
  </Svg>
);

export const IconSend = (p: IconProps) => (
  <Svg {...p}>
    <path d="M21.5 2.5 10.8 13.2" />
    <path d="M21.5 2.5 14.8 21l-4-7.8-7.8-4Z" />
  </Svg>
);

export const IconMegaphone = (p: IconProps) => (
  <Svg {...p}>
    <path d="m3 11 15-6v14L3 13Z" />
    <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
  </Svg>
);

export const IconSliders = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 21v-7" />
    <path d="M4 10V3" />
    <path d="M12 21v-9" />
    <path d="M12 8V3" />
    <path d="M20 21v-5" />
    <path d="M20 12V3" />
    <path d="M1 14h6" />
    <path d="M9 8h6" />
    <path d="M17 16h6" />
  </Svg>
);

export const IconSiren = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 18v-6a5 5 0 0 1 10 0v6" />
    <path d="M5 21h14" />
    <path d="M12 2v2" />
    <path d="m4.9 4.9 1.4 1.4" />
    <path d="m19.1 4.9-1.4 1.4" />
    <path d="M2 14h2" />
    <path d="M20 14h2" />
  </Svg>
);

export const IconCrosshair = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M22 12h-4" />
    <path d="M6 12H2" />
    <path d="M12 6V2" />
    <path d="M12 22v-4" />
    <circle cx="12" cy="12" r="2" />
  </Svg>
);

export const IconBarChart = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 3v18h18" />
    <path d="M8 17v-5" />
    <path d="M13 17V8" />
    <path d="M18 17v-8" />
  </Svg>
);

export const IconDownloadCloud = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 13v8" />
    <path d="m8 17 4 4 4-4" />
    <path d="M4 14.9A5 5 0 1 1 13 5.5a5.5 5.5 0 0 1 7 5.2 4.6 4.6 0 0 1-.6 4.2" />
  </Svg>
);

export const IconNetwork = (p: IconProps) => (
  <Svg {...p}>
    <rect x="9" y="2.5" width="6" height="6" rx="1" />
    <rect x="2.5" y="15.5" width="6" height="6" rx="1" />
    <rect x="15.5" y="15.5" width="6" height="6" rx="1" />
    <path d="M12 8.5v3.5" />
    <path d="M5.5 15.5V12h13v3.5" />
  </Svg>
);

export const IconHistory = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 12a9 9 0 1 0 2.6-6.3L3 8" />
    <path d="M3 3v5h5" />
    <path d="M12 7.5V12l3 1.8" />
  </Svg>
);

export const IconBuilding = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4" y="2.5" width="16" height="19" rx="1.4" />
    <path d="M9 7h1" />
    <path d="M14 7h1" />
    <path d="M9 11h1" />
    <path d="M14 11h1" />
    <path d="M9 15h1" />
    <path d="M14 15h1" />
    <path d="M10 21.5v-3h4v3" />
  </Svg>
);

export const IconUsers = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="9" cy="8" r="3.4" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    <path d="M16 5a3.4 3.4 0 0 1 0 6.6" />
    <path d="M17.5 14.6a6 6 0 0 1 4 5.4" />
  </Svg>
);

export const IconSearch = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="7.5" />
    <path d="m21 21-4.9-4.9" />
  </Svg>
);
