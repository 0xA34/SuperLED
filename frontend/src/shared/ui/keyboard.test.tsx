import { useState } from 'react';
import { render,screen,waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe,expect,it,vi } from 'vitest';
import { Dialog } from './Dialog';
import { Drawer } from './Drawer';
import { OtpInput } from './OtpInput';

function ModalHarness({drawer=false}:{drawer?:boolean}) {
 const [open,setOpen]=useState(false);
 return <><button onClick={()=>setOpen(true)}>Mở</button>{drawer?<Drawer open={open} onOpenChange={setOpen} title="Chi tiết"><button>Trong ngăn</button></Drawer>:<Dialog open={open} onOpenChange={setOpen} title="Xác nhận"><button>Trong hộp thoại</button></Dialog>}</>;
}
function OtpHarness({submit}:{submit:()=>void}){const [value,setValue]=useState('');return <OtpInput label="Mã" value={value} onChange={setValue} onSubmit={submit}/>;}
describe('Điều hướng bàn phím',()=>{
 it.each([false,true])('Esc đóng modal và trả focus về nút mở (drawer=%s)',async(drawer)=>{
  const user=userEvent.setup();render(<ModalHarness drawer={drawer}/>);await user.tab();const trigger=screen.getByRole('button',{name:'Mở'});expect(trigger).toHaveFocus();await user.keyboard('{Enter}');expect(await screen.findByRole('dialog')).toBeInTheDocument();await user.keyboard('{Escape}');await waitFor(()=>expect(trigger).toHaveFocus());
 });
 it('gõ OTP, điều hướng, xóa và Enter bằng bàn phím',async()=>{
  const submit=vi.fn();const user=userEvent.setup();render(<OtpHarness submit={submit}/>);await user.tab();await user.keyboard('123456');expect(screen.getByLabelText('Mã — chữ số 6')).toHaveValue('6');await user.keyboard('{ArrowLeft}{Backspace}');expect(screen.getByLabelText('Mã — chữ số 5')).toHaveValue('6');await user.keyboard('{Enter}');expect(submit).toHaveBeenCalledOnce();
 });
});
