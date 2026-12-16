import { render,screen,waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter,useLocation } from 'react-router-dom';
import { afterEach,describe,expect,it,vi } from 'vitest';
import { CommandPalette } from './CommandPalette';
import { usePaletteStore } from './palette-store';

vi.mock('./useVisibleNav',()=>({useVisibleNav:()=>({sections:[{id:'test',items:[{path:'/',labelKey:'nav.dashboard',icon:'dashboard'},{path:'/devices',labelKey:'nav.devices',icon:'monitor'}]}]})}));
function Harness(){const setOpen=usePaletteStore((s)=>s.setOpen);const location=useLocation();return <><button onClick={()=>setOpen(true)}>Mở tìm kiếm</button><span data-testid="path">{location.pathname}</span><CommandPalette/></>;}
function mount(){const qc=new QueryClient({defaultOptions:{queries:{retry:false}}});return render(<QueryClientProvider client={qc}><MemoryRouter><Harness/></MemoryRouter></QueryClientProvider>);}
afterEach(()=>usePaletteStore.setState({open:false}));
describe('Command Palette bằng bàn phím',()=>{
 it('Esc đóng và trả focus về nút mở',async()=>{const user=userEvent.setup();mount();await user.tab();const trigger=screen.getByRole('button',{name:'Mở tìm kiếm'});await user.keyboard('{Enter}');expect(await screen.findByRole('combobox')).toBeInTheDocument();await user.keyboard('{Escape}');await waitFor(()=>expect(trigger).toHaveFocus());});
 it('phím mũi tên và Enter chuyển trang',async()=>{const user=userEvent.setup();mount();await user.tab();await user.keyboard('{Enter}');const input=await screen.findByRole('combobox');await waitFor(()=>expect(input).toHaveFocus());await user.keyboard('{ArrowDown}{Enter}');expect(screen.getByTestId('path')).toHaveTextContent('/devices');});
});
