-- One row per real click. No IP addresses: `visitor` is a hash made with a
-- random salt that's thrown away each day, so it can't be traced or linked
-- from one day to the next.
create table clicks (
  id       integer primary key,
  slug     text not null,
  at       integer not null,          -- unix seconds
  visitor  text not null,
  country  text,                      -- two-letter code
  city     text,
  device   text not null,             -- phone, tablet or desktop
  browser  text not null,
  source   text,                      -- the site it came from, if the browser said
  qr       integer not null default 0
);
create index clicks_slug_at on clicks (slug, at);
create index clicks_at on clicks (at);

create table visitor_salts (
  day   text primary key,
  salt  text not null
);

-- Who did what. The app only ever adds rows here.
create table audit_log (
  id       integer primary key autoincrement,
  at       text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  actor    text not null,             -- email
  action   text not null,
  target   text,                      -- slug or email it was done to
  details  text                       -- JSON
);
