-- What the visitor's device runs: Android, iPhone, iPad, Windows, Mac, Linux
-- or Other. Null for clicks recorded before this column existed.
alter table clicks add column os text;
