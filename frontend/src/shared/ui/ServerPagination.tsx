import { Button } from './Button';
import { t } from '@/shared/i18n';

/** Điều khiển trang cho API đã phân trang; không phân trang lại tại trình duyệt. */
export function ServerPagination({page,total,pageSize,onPageChange}:{page:number;total:number;pageSize:number;onPageChange:(page:number)=>void}) {
  const pages=Math.max(1,Math.ceil(total/pageSize));
  if(total<=pageSize && page<=1)return null;
  return <nav className="flex flex-wrap items-center gap-2" aria-label={t('pagination.label')}>
    <Button size="sm" disabled={page<=1} onClick={()=>onPageChange(page-1)}>{t('pagination.previous')}</Button>
    <span aria-live="polite">{t('pagination.page',{page,total:pages})}</span>
    <Button size="sm" disabled={page>=pages} onClick={()=>onPageChange(page+1)}>{t('pagination.next')}</Button>
  </nav>;
}
