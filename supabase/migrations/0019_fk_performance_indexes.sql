-- Index foreign keys used by cross-module joins, without duplicating existing covering indexes.
do $$
declare fk record; idx_name text;
begin
 for fk in
  select con.conrelid, con.conkey, n.nspname, c.relname, con.conname,
         (select string_agg(quote_ident(a.attname), ', ' order by k.ord)
          from unnest(con.conkey) with ordinality k(attnum,ord)
          join pg_attribute a on a.attrelid=con.conrelid and a.attnum=k.attnum) as columns_sql
  from pg_constraint con
  join pg_class c on c.oid=con.conrelid
  join pg_namespace n on n.oid=c.relnamespace
  where con.contype='f' and n.nspname='public'
 loop
  if not exists (
   select 1 from pg_index i
   where i.indrelid=fk.conrelid and i.indisvalid
     and (select array_agg(k.attnum order by k.ord)
          from unnest(i.indkey) with ordinality k(attnum,ord)
          where k.ord <= array_length(fk.conkey,1)) = fk.conkey
  ) then
   idx_name := left('tvplus_fk_' || fk.relname, 39) || '_' || substr(md5(fk.conname),1,12);
   execute format('create index if not exists %I on %I.%I (%s)',idx_name,fk.nspname,fk.relname,fk.columns_sql);
  end if;
 end loop;
end $$;
