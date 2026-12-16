import { computeFit, type FitMode } from '@/features/screen-config/logic/fit';
import type { Pattern } from '@/features/simulator/types';
import { t } from '@/shared/i18n';
/** NT-05: cùng hình học cho preview cấu hình và simulator; SVG nguồn chứa vòng tròn và bốn góc. */
export function ScreenPreview({ frameWidth, frameHeight, x, y, width, height, fit, pattern }: { pattern?: Pattern; frameWidth: number; frameHeight: number; x: number; y: number; width: number; height: number; fit: FitMode }) {
  if (![frameWidth, frameHeight, width, height].every((n) => n > 0 && Number.isFinite(n))) return null;
  const { source, destination } = computeFit({ width: 1920, height: 1080 }, { width, height }, fit);
  return <svg role="img" aria-label={t('screenConfig.previewLabel')} viewBox={`0 0 ${frameWidth} ${frameHeight}`} className="w-full max-h-80 bg-black border border-line">
    <rect x={0} y={0} width={frameWidth} height={frameHeight} fill="#18181b" />
    <svg x={x} y={y} width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <rect width={width} height={height} fill="#000" />
      <svg x={destination.x} y={destination.y} width={destination.width} height={destination.height} viewBox={`${source.x} ${source.y} ${source.width} ${source.height}`} preserveAspectRatio="none">
        <rect width="1920" height="1080" fill={pattern === 'RED' ? '#f00' : pattern === 'GREEN' ? '#00d000' : pattern === 'BLUE' ? '#00f' : '#17385e'} />{(!pattern || pattern === 'CIRCLE') && <circle cx="960" cy="540" r="350" fill="none" stroke="white" strokeWidth="14" />}
        {(!pattern || pattern === 'GRID') && <g stroke="#7bbcf0" strokeWidth="4">{Array.from({length:19},(_,i)=><line key={`v${i}`} x1={(i+1)*96} y1={0} x2={(i+1)*96} y2={1080}/>)}{Array.from({length:10},(_,i)=><line key={`h${i}`} x1={0} y1={(i+1)*96} x2={1920} y2={(i+1)*96}/>)}</g>}
        {(!pattern || pattern === 'CORNERS') && [['1',40,110],['2',1800,110],['3',40,1040],['4',1800,1040]].map(([v, px, py]) => <text key={v} x={px} y={py} fontSize="100" fontWeight="bold" fill="white">{v}</text>)}
      </svg>
    </svg>
    <rect x={x} y={y} width={width} height={height} fill="none" stroke="#ffba42" strokeWidth={Math.max(frameWidth, frameHeight) / 300} />
  </svg>;
}
