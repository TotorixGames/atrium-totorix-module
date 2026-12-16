-- Discord: last message per changelog entry, so an edit can update it instead of posting again
ALTER TABLE changelogs ADD COLUMN discord_message_id text;
ALTER TABLE changelogs ADD COLUMN discord_sent_at timestamptz;
