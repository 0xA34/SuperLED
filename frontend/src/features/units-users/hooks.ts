import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/shared/ui/toast-store';
import { t } from '@/shared/i18n';
import { createUnit, createUser, deleteUnit, fetchUsers, updateUnit, updateUser } from './api';
export function useUsersQuery() { return useQuery({ queryKey: ['users'], queryFn: ({signal}) => fetchUsers(signal) }); }
export function useManagementMutations() {
 const qc = useQueryClient();
 const done = () => { toast.ok(t('unitUsers.saved')); void qc.invalidateQueries({queryKey:['units']}); void qc.invalidateQueries({queryKey:['users']}); };
 const fail = (e: Error) => toast.error(t('unitUsers.failed'), e.message);
 return {
  createUser: useMutation({mutationFn:createUser,onSuccess:done,onError:fail}),
  createUnit: useMutation({mutationFn:createUnit,onSuccess:done,onError:fail}),
  updateUnit: useMutation({mutationFn:({id,changes}:Parameters<typeof updateUnit> extends [infer A,infer B] ? {id:A;changes:B}:never)=>updateUnit(id,changes),onSuccess:done,onError:fail}),
  deleteUnit: useMutation({mutationFn:deleteUnit,onSuccess:done,onError:fail}),
  updateUser: useMutation({mutationFn:({id,changes}:Parameters<typeof updateUser> extends [infer A,infer B] ? {id:A;changes:B}:never)=>updateUser(id,changes),onSuccess:done,onError:fail}),
 };
}
