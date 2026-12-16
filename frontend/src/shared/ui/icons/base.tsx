import type { SVGProps, ReactNode } from 'react';

export type IconProps = SVGProps<SVGSVGElement>;

/** Khung SVG chung: nét 1.75, màu theo currentColor, ẩn với trình đọc màn hình. */
export function Svg({ children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}
