BEGIN;
CREATE SCHEMA IF NOT EXISTS life;
REVOKE ALL ON SCHEMA life FROM PUBLIC;
SET LOCAL search_path=life;
CREATE TABLE IF NOT EXISTS people(
 id uuid PRIMARY KEY, name text NOT NULL, city text NOT NULL, area text DEFAULT '', phone text,
 admin boolean DEFAULT false, state text DEFAULT 'active' CHECK(state IN ('active','suspended','deactivated')),
 bg text CHECK(bg IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')), available boolean DEFAULT false, alerts boolean DEFAULT true);
CREATE TABLE IF NOT EXISTS requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid REFERENCES people NOT NULL, hospital text NOT NULL, city text NOT NULL, area text NOT NULL,
 bg text CHECK(bg IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')) NOT NULL, units int CHECK(units>0) NOT NULL, urgency text CHECK(urgency IN ('Critical','High','Normal')) NOT NULL,
 status text DEFAULT 'Pending' CHECK(status IN ('Pending','Active','In progress','Fulfilled','Expired','Cancelled','Rejected')), reason text, deadline timestamptz NOT NULL, created timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS responses(
 request uuid REFERENCES requests, donor uuid REFERENCES people, decision text CHECK(decision IN ('Accepted','Declined','Withdrawn')), consent boolean DEFAULT false, updated timestamptz DEFAULT now(), PRIMARY KEY(request,donor));
CREATE TABLE IF NOT EXISTS notices(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), recipient uuid REFERENCES people, request uuid REFERENCES requests, kind text,message text,seen boolean DEFAULT false,created timestamptz DEFAULT now(), UNIQUE(recipient,request,kind));
CREATE TABLE IF NOT EXISTS donations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), donor uuid REFERENCES people, place text, donated date NOT NULL);
CREATE TABLE IF NOT EXISTS messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), author uuid REFERENCES people, request uuid REFERENCES requests, message text,created timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor uuid REFERENCES people, action text,target uuid,created timestamptz DEFAULT now());
CREATE INDEX IF NOT EXISTS matching ON people(lower(city),bg) WHERE available;
CREATE INDEX IF NOT EXISTS deadlines ON requests(status,deadline);
CREATE INDEX IF NOT EXISTS inbox ON notices(recipient,created);
DO $$ DECLARE t text; BEGIN
FOREACH t IN ARRAY ARRAY['people','requests','responses','notices','donations','messages','events'] LOOP
 EXECUTE format('ALTER TABLE life.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON life.%I FROM PUBLIC',t);
END LOOP; END $$;
-- Upgrading never expands an old phone-only permission to include names.
ALTER TABLE responses ADD COLUMN IF NOT EXISTS allow_intro boolean NOT NULL DEFAULT false;
ALTER TABLE responses ADD COLUMN IF NOT EXISTS shared_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS one_coordinator ON people(admin) WHERE admin;
COMMIT;
