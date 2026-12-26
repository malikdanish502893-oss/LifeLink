-- Run once as project owner after schema.sql, in a dedicated Supabase project.
-- Set a unique random password for this role privately before use.
BEGIN;
CREATE ROLE lifelink_api LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
GRANT USAGE ON SCHEMA life TO lifelink_api;
DO $$ DECLARE t text; BEGIN
FOREACH t IN ARRAY ARRAY['people','requests','responses','notices','donations','messages','events'] LOOP
 EXECUTE format('GRANT SELECT, INSERT ON life.%I TO lifelink_api',t);
 IF t IN ('people','requests','responses','notices') THEN
 EXECUTE format('GRANT UPDATE ON life.%I TO lifelink_api',t);
 END IF;
 EXECUTE format('CREATE POLICY trusted_api ON life.%I FOR ALL TO lifelink_api USING (true) WITH CHECK (true)',t);
END LOOP; END $$;
REVOKE UPDATE ON life.people FROM lifelink_api;
GRANT UPDATE(name,city,area,phone,state,bg,available,alerts) ON life.people TO lifelink_api;
REVOKE INSERT ON life.people FROM lifelink_api;
GRANT INSERT(id,name,city) ON life.people TO lifelink_api;
COMMIT;
