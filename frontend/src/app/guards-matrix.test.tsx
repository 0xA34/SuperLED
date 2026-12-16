import { render,screen,cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach,describe,expect,it,vi } from 'vitest';
import { Guarded } from './guards';
import { ALL_NAV_ITEMS } from './navigation';
import { useVisibleNav } from './layout/useVisibleNav';
import { hasPermission,ROLE_ORDER,type AuthUser } from '@/shared/auth/permissions';
import { useSessionStore } from '@/shared/auth/session-store';

const mockScope = vi.hoisted(()=>({features:{reports:true,contentExpiry:true,announcements:true,approvalWorkflow:true,downloadPolicy:true},isLoading:false}));
vi.mock('@/shared/hooks/useUnits',()=>({useScope:()=>mockScope}));
function Menu(){const {sections}=useVisibleNav();return <ul>{sections.flatMap((s)=>s.items).map((item)=><li key={item.path}>{item.path}</li>)}</ul>;}
const user:AuthUser={id:'user',username:'test',fullName:'Test',role:'OPERATOR',unitId:'unit',isActive:true,scopeGrants:[],assignedDeviceIds:[],fullUnitAccess:false};
afterEach(()=>{cleanup();useSessionStore.setState({user:null});});
describe('Ma trận menu và guard theo vai trò/cờ',()=>{
 it('mỗi route menu tuân theo permission và cờ khi bật/tắt',()=>{
  for(const role of ROLE_ORDER) for(const enabled of [false,true]) {
   useSessionStore.setState({user:{...user,role}});
   for(const key of Object.keys(mockScope.features) as (keyof typeof mockScope.features)[])mockScope.features[key]=enabled;
   const menu=render(<Menu/>);
   for(const item of ALL_NAV_ITEMS){
    const allowed=hasPermission(role,item.permission)&&(!item.feature||enabled);
    expect(screen.queryByText(item.path)!==null,`${role} ${item.path} menu`).toBe(allowed);
   }
   menu.unmount();
   for(const item of ALL_NAV_ITEMS){
    const allowed=hasPermission(role,item.permission)&&(!item.feature||enabled);
    const page=render(<MemoryRouter><Guarded permission={item.permission} feature={item.feature}><span>TRUY CẬP ĐƯỢC</span></Guarded></MemoryRouter>);
    expect(screen.queryByText('TRUY CẬP ĐƯỢC')!==null,`${role} ${item.path} guard`).toBe(allowed);
    if(!allowed)expect(screen.getByText('Bạn không có quyền truy cập trang này')).toBeInTheDocument();
    page.unmount();
   }
  }
 });
});
