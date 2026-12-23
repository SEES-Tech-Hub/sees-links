create table links (
  slug        text primary key,                      -- custom: [a-z0-9-] 1–64 · random: [A-Za-z]{6} · case-sensitive
  target      text not null,                         -- http(s) only, max 2048 characters
  created_by  text not null,                         -- email from the Access token
  created_at  text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at  text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  disabled    integer not null default 0,
  clicks      integer not null default 0,
  last_click  text
);
