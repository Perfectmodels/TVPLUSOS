do $$
begin
 if not exists(select 1 from vault.secrets where name='tvplus_guest_pass_v1') then
   perform vault.create_secret(encode(extensions.gen_random_bytes(48),'hex'),'tvplus_guest_pass_v1');
 end if;
end $$;
create or replace function public.tvplus_guest_pass_key() returns text language sql stable security definer set search_path='' as $$
 select decrypted_secret from vault.decrypted_secrets where name='tvplus_guest_pass_v1'
$$;
revoke all on function public.tvplus_guest_pass_key() from public,anon,authenticated;
grant execute on function public.tvplus_guest_pass_key() to service_role;
notify pgrst,'reload schema';
