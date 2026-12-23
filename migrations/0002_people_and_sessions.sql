-- Everyone who can log in, except the owner (OWNER_EMAIL and OWNER_PASSWORD).
create table people (
  email          text primary key collate nocase,  -- max 254 characters
  password_hash  text not null,
  added_by       text not null,
  added_at       text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

create table sessions (
  token_hash  text primary key,  -- hash of the cookie, never the cookie itself
  email       text not null collate nocase,
  expires_at  integer not null   -- unix seconds
);
create index sessions_email on sessions (email);
