import { render,screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe,expect,it,vi } from 'vitest';
import { ServerPagination } from './ServerPagination';

describe('Phân trang phía server',()=>{
 it('chọn trang kế tiếp và thể hiện số trang',async()=>{const user=userEvent.setup();const onPageChange=vi.fn();render(<ServerPagination page={1} total={101} pageSize={50} onPageChange={onPageChange}/>);expect(screen.getByText('Trang 1 / 3')).toBeInTheDocument();await user.click(screen.getByRole('button',{name:'Trang sau'}));expect(onPageChange).toHaveBeenCalledWith(2);});
 it('vẫn cho quay lại nếu dữ liệu đã giảm và trang hiện tại vượt tổng trang',async()=>{const user=userEvent.setup();const onPageChange=vi.fn();render(<ServerPagination page={3} total={10} pageSize={50} onPageChange={onPageChange}/>);await user.click(screen.getByRole('button',{name:'Trang trước'}));expect(onPageChange).toHaveBeenCalledWith(2);});
});
