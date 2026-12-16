import type { ComponentType } from 'react';
import type { IconProps } from './base';
import * as Nav from './nav';
import * as Act from './actions';
import * as Media from './media';
import * as St from './status';

/**
 * Icon registry — tra cứu icon theo tên chuỗi (dùng cho menu, Command Palette, cột cấu hình).
 * Component cụ thể vẫn import trực tiếp để tree-shaking tốt; `Icon` dùng nơi tên icon là dữ liệu.
 */
export const ICONS = {
  dashboard: Nav.IconDashboard,
  monitor: Nav.IconMonitor,
  monitorPlay: Nav.IconMonitorPlay,
  link: Nav.IconLink,
  folder: Nav.IconFolder,
  listMusic: Nav.IconListMusic,
  calendarClock: Nav.IconCalendarClock,
  send: Nav.IconSend,
  megaphone: Nav.IconMegaphone,
  sliders: Nav.IconSliders,
  siren: Nav.IconSiren,
  crosshair: Nav.IconCrosshair,
  barChart: Nav.IconBarChart,
  downloadCloud: Nav.IconDownloadCloud,
  network: Nav.IconNetwork,
  history: Nav.IconHistory,
  building: Nav.IconBuilding,
  users: Nav.IconUsers,
  search: Nav.IconSearch,
  plus: Act.IconPlus,
  minus: Act.IconMinus,
  pencil: Act.IconPencil,
  trash: Act.IconTrash,
  refresh: Act.IconRefreshCw,
  upload: Act.IconUpload,
  download: Act.IconDownload,
  filter: Act.IconFilter,
  chevronDown: Act.IconChevronDown,
  chevronRight: Act.IconChevronRight,
  chevronLeft: Act.IconChevronLeft,
  more: Act.IconMore,
  menu: Act.IconMenu,
  panelLeftClose: Act.IconPanelLeftClose,
  panelLeftOpen: Act.IconPanelLeftOpen,
  sun: Act.IconSun,
  moon: Act.IconMoon,
  laptop: Act.IconLaptop,
  logout: Act.IconLogout,
  user: Act.IconUser,
  lock: Act.IconLock,
  unlock: Act.IconUnlock,
  eye: Act.IconEye,
  eyeOff: Act.IconEyeOff,
  grip: Act.IconGrip,
  external: Act.IconExternal,
  play: Act.IconPlay,
  pause: Act.IconPause,
  stop: Act.IconStop,
  copy: Act.IconCopy,
  video: Media.IconVideo,
  image: Media.IconImage,
  file: Media.IconFile,
  bell: Media.IconBell,
  tag: Media.IconTag,
  link2: Media.IconLink2,
  unlink: Media.IconUnlink,
  check: St.IconCheck,
  x: St.IconX,
  circleCheck: St.IconCircleCheck,
  circleX: St.IconCircleX,
  circleAlert: St.IconCircleAlert,
  triangleAlert: St.IconTriangleAlert,
  info: St.IconInfo,
  clock: St.IconClock,
  hourglass: St.IconHourglass,
  wifi: St.IconWifi,
  wifiOff: St.IconWifiOff,
  loader: St.IconLoader,
  circleDot: St.IconCircleDot,
  circlePause: St.IconCirclePause,
} satisfies Record<string, ComponentType<IconProps>>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, ...rest }: { name: IconName } & IconProps) {
  const Cmp = ICONS[name];
  return <Cmp {...rest} />;
}
