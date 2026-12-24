-- Sample links and clicks for local development. Run with `pnpm db:seed`.
-- It replaces your local links, clicks and audit log.
delete from links;
delete from clicks;
delete from audit_log;

insert into links (slug, target, created_by, created_at, updated_at, disabled) values
  ('dinner', 'https://forms.gle/SEESdinner2026', 'owner@example.com', '2026-10-02T09:00:00Z', '2026-10-02T09:00:00Z', 0),
  ('y3-group', 'https://chat.whatsapp.com/ExampleInviteForYearThree', 'owner@example.com', '2026-10-05T12:30:00Z', '2026-10-05T12:30:00Z', 0),
  ('hod-games', 'https://seesunilag.com/events/hod-games', 'ada@example.com', '2026-10-20T16:10:00Z', '2026-10-20T16:10:00Z', 0),
  ('past-questions', 'https://drive.google.com/drive/folders/example-past-questions?usp=sharing', 'ada@example.com', '2026-11-01T08:00:00Z', '2026-11-01T08:00:00Z', 0),
  ('kQzWbe', 'https://docs.google.com/spreadsheets/d/example/edit', 'ada@example.com', '2026-11-14T19:45:00Z', '2026-11-14T19:45:00Z', 0),
  ('orientation', 'https://seesunilag.com/events/orientation', 'owner@example.com', '2026-10-01T07:00:00Z', '2026-11-20T10:00:00Z', 1);

-- About 2,600 clicks over 75 days: busier on newer days and in the evening.
with recursive n(i) as (select 1 union all select i + 1 from n where i < 2600),
r as materialized (select i, abs(random()) % 1000 as a, abs(random()) % 1000 as b, abs(random()) % 1000 as c,
  abs(random()) % 1000 as d, abs(random()) % 1000 as e, abs(random()) % 1000 as f,
  abs(random()) % 1000 as g from n)
insert into clicks (slug, at, visitor, country, city, device, os, browser, source, qr)
select
  case when a < 420 then 'dinner' when a < 680 then 'y3-group' when a < 850 then 'hod-games'
       when a < 960 then 'past-questions' when a < 985 then 'kQzWbe' else 'orientation' end,
  min(unixepoch() - 1900 - i, unixepoch('now', 'start of day') - (min(b, g) * 75 / 1000) * 86400
    + (case when c < 650 then 15 + c % 7 else 7 + c % 9 end) * 3600 + d * 3),
  'v' || (e % 700),
  case when d < 930 then 'NG' when d < 960 then 'GB' when d < 980 then 'US' else 'GH' end,
  case when d < 800 then 'Lagos' when d < 870 then 'Ibadan' when d < 930 then 'Abuja'
       when d < 960 then 'London' when d < 980 then 'Houston' else 'Accra' end,
  case when e < 860 then 'phone' when e < 980 then 'desktop' else 'tablet' end,
  case when e < 560 then 'Android' when e < 860 then 'iPhone' when e < 950 then 'Windows'
       when e < 980 then 'Mac' else 'iPad' end,
  case when f < 610 then 'Chrome' when f < 790 then 'Safari' when f < 870 then 'Samsung Internet'
       when f < 930 then 'Instagram' when f < 970 then 'Opera' else 'Edge' end,
  case when f < 560 then null when f < 760 then 'com.whatsapp' when f < 870 then 'instagram.com'
       when f < 930 then 't.co' when f < 975 then 'google.com' else 'seesunilag.com' end,
  b % 9 = 0
from r;

-- A few in the last half hour, so the live numbers have something to show.
insert into clicks (slug, at, visitor, country, city, device, os, browser, source, qr) values
  ('dinner', unixepoch() - 70, 'n1', 'NG', 'Lagos', 'phone', 'iPhone', 'Safari', 'com.whatsapp', 0),
  ('y3-group', unixepoch() - 260, 'n2', 'NG', 'Lagos', 'phone', 'Android', 'Chrome', null, 0),
  ('dinner', unixepoch() - 420, 'n3', 'NG', 'Ibadan', 'phone', 'Android', 'Chrome', null, 1),
  ('hod-games', unixepoch() - 800, 'n4', 'NG', 'Lagos', 'desktop', 'Windows', 'Edge', 'google.com', 0),
  ('past-questions', unixepoch() - 1500, 'n5', 'NG', 'Abuja', 'tablet', 'iPad', 'Safari', 'instagram.com', 0);

update links set
  clicks = (select count(*) from clicks where clicks.slug = links.slug),
  last_click = (select strftime('%Y-%m-%dT%H:%M:%SZ', max(at), 'unixepoch') from clicks where clicks.slug = links.slug);

insert into audit_log (at, actor, action, target, details) values
  ('2026-12-20T09:00:00Z', 'owner@example.com', 'login', null, '{"country":"NG"}'),
  ('2026-12-20T09:04:00Z', 'owner@example.com', 'person_added', 'ada@example.com', null),
  ('2026-12-21T17:20:00Z', 'ada@example.com', 'login', null, '{"country":"NG"}'),
  ('2026-12-21T17:25:00Z', 'ada@example.com', 'link_edited', 'hod-games', '{"from":"https://forms.gle/old","to":"https://seesunilag.com/events/hod-games"}'),
  ('2026-12-22T21:02:00Z', 'unknown', 'login_failed', null, '{"country":"US"}'),
  ('2026-12-22T21:30:00Z', 'owner@example.com', 'link_disabled', 'orientation', null);
