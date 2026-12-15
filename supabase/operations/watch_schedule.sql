-- Existing Supabase scheduler, reinstall only on the intended project.
-- Secret stays in the service-only watch_collection_state table.
select cron.schedule('tvplus-watch-30min','*/30 * * * *',$job$
select net.http_post(url:='https://kzlmailirktuweacllgn.supabase.co/functions/v1/tvplus-watch-collector',
headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select secret from public.watch_collection_state where id=1)),
body:='{}'::jsonb,timeout_milliseconds:=30000);
$job$);
