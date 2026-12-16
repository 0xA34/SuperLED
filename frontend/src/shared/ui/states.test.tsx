import { render,screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe,expect,it,vi } from 'vitest';
import { ApiError } from '@/shared/lib/api';
import { DataTable,type Column } from './DataTable';
import { ErrorState } from './States';

describe('Trạng thái dữ liệu dùng chung',()=>{
 const columns:Column<{id:string}>[]=[{key:'id',header:'ID',cell:(row)=>row.id}];
 it('bảng có skeleton, rỗng, lỗi và dữ liệu',()=>{
  const {rerender}=render(<DataTable columns={columns} rows={[]} rowKey={(r)=>r.id} loading/>);
  expect(screen.getByRole('status')).toBeInTheDocument();
  rerender(<DataTable columns={columns} rows={[]} rowKey={(r)=>r.id}/>);expect(screen.getByText('Không có bản ghi phù hợp bộ lọc')).toBeInTheDocument();
  rerender(<DataTable columns={columns} rows={[]} rowKey={(r)=>r.id} error={new ApiError(403,'FORBIDDEN','chi tiết nội bộ')}/>);expect(screen.getByRole('alert')).toHaveTextContent('Bạn không có quyền');expect(screen.queryByText('chi tiết nội bộ')).not.toBeInTheDocument();
  rerender(<DataTable columns={columns} rows={[{id:'abc'}]} rowKey={(r)=>r.id}/>);expect(screen.getByText('abc')).toBeInTheDocument();
 });
 it.each([401,403,404,409,422,429,503])('lỗi %i có thông báo riêng và nút thử lại',async(status)=>{
  const retry=vi.fn();const user=userEvent.setup();render(<ErrorState error={new ApiError(status,'TEST','không hiển thị')} onRetry={retry}/>);
  expect(screen.getByRole('alert')).not.toHaveTextContent('không hiển thị');await user.click(screen.getByRole('button',{name:'Thử lại'}));expect(retry).toHaveBeenCalledOnce();
 });
});
