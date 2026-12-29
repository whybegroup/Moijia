-- Keep FTS tables in sync with source rows. App-level rebuild still flattens keywords and strips HTML.

CREATE TRIGGER IF NOT EXISTS groups_fts_ai AFTER INSERT ON groups BEGIN
  DELETE FROM groups_fts WHERE entityId = NEW.id;
  INSERT INTO groups_fts (entityId, name, description, location, locationName, locationAddress, category, keywords)
  SELECT NEW.id, NEW.name, NEW.desc, IFNULL(NEW.location, ''), IFNULL(NEW.locationName, ''), IFNULL(NEW.locationAddress, ''), IFNULL(NEW.category, ''),
    REPLACE(REPLACE(REPLACE(IFNULL(NEW.keywordsJson, ''), '[', ' '), ']', ' '), '"', ' ')
  WHERE NEW.deletedAt IS NULL;
END;

CREATE TRIGGER IF NOT EXISTS groups_fts_au AFTER UPDATE ON groups BEGIN
  DELETE FROM groups_fts WHERE entityId = NEW.id;
  INSERT INTO groups_fts (entityId, name, description, location, locationName, locationAddress, category, keywords)
  SELECT NEW.id, NEW.name, NEW.desc, IFNULL(NEW.location, ''), IFNULL(NEW.locationName, ''), IFNULL(NEW.locationAddress, ''), IFNULL(NEW.category, ''),
    REPLACE(REPLACE(REPLACE(IFNULL(NEW.keywordsJson, ''), '[', ' '), ']', ' '), '"', ' ')
  WHERE NEW.deletedAt IS NULL;
END;

CREATE TRIGGER IF NOT EXISTS groups_fts_ad AFTER DELETE ON groups BEGIN
  DELETE FROM groups_fts WHERE entityId = OLD.id;
END;

CREATE TRIGGER IF NOT EXISTS events_fts_ai AFTER INSERT ON events BEGIN
  DELETE FROM events_fts WHERE entityId = NEW.id;
  INSERT INTO events_fts (entityId, name, description, location, locationName, locationAddress, keywords)
  SELECT NEW.id, NEW.name, IFNULL(NEW.description, ''), IFNULL(NEW.location, ''), IFNULL(NEW.locationName, ''), IFNULL(NEW.locationAddress, ''),
    REPLACE(REPLACE(REPLACE(IFNULL(NEW.keywordsJson, ''), '[', ' '), ']', ' '), '"', ' ')
  WHERE EXISTS (SELECT 1 FROM groups WHERE id = NEW.groupId AND deletedAt IS NULL);
END;

CREATE TRIGGER IF NOT EXISTS events_fts_au AFTER UPDATE ON events BEGIN
  DELETE FROM events_fts WHERE entityId = NEW.id;
  INSERT INTO events_fts (entityId, name, description, location, locationName, locationAddress, keywords)
  SELECT NEW.id, NEW.name, IFNULL(NEW.description, ''), IFNULL(NEW.location, ''), IFNULL(NEW.locationName, ''), IFNULL(NEW.locationAddress, ''),
    REPLACE(REPLACE(REPLACE(IFNULL(NEW.keywordsJson, ''), '[', ' '), ']', ' '), '"', ' ')
  WHERE EXISTS (SELECT 1 FROM groups WHERE id = NEW.groupId AND deletedAt IS NULL);
END;

CREATE TRIGGER IF NOT EXISTS events_fts_ad AFTER DELETE ON events BEGIN
  DELETE FROM events_fts WHERE entityId = OLD.id;
END;

CREATE TRIGGER IF NOT EXISTS polls_fts_ai AFTER INSERT ON polls BEGIN
  DELETE FROM polls_fts WHERE entityId = NEW.id;
  INSERT INTO polls_fts (entityId, title, description, options)
  SELECT NEW.id, NEW.title, IFNULL(NEW.description, ''),
    IFNULL((SELECT GROUP_CONCAT(REPLACE(REPLACE(IFNULL(textHtml, ''), '<', ' '), '>', ' '), ' ') FROM poll_options WHERE pollId = NEW.id), '')
  WHERE EXISTS (SELECT 1 FROM groups WHERE id = NEW.groupId AND deletedAt IS NULL);
END;

CREATE TRIGGER IF NOT EXISTS polls_fts_au AFTER UPDATE ON polls BEGIN
  DELETE FROM polls_fts WHERE entityId = NEW.id;
  INSERT INTO polls_fts (entityId, title, description, options)
  SELECT NEW.id, NEW.title, IFNULL(NEW.description, ''),
    IFNULL((SELECT GROUP_CONCAT(REPLACE(REPLACE(IFNULL(textHtml, ''), '<', ' '), '>', ' '), ' ') FROM poll_options WHERE pollId = NEW.id), '')
  WHERE EXISTS (SELECT 1 FROM groups WHERE id = NEW.groupId AND deletedAt IS NULL);
END;

CREATE TRIGGER IF NOT EXISTS polls_fts_ad AFTER DELETE ON polls BEGIN
  DELETE FROM polls_fts WHERE entityId = OLD.id;
END;

CREATE TRIGGER IF NOT EXISTS poll_options_fts_ai AFTER INSERT ON poll_options BEGIN
  DELETE FROM polls_fts WHERE entityId = NEW.pollId;
  INSERT INTO polls_fts (entityId, title, description, options)
  SELECT p.id, p.title, IFNULL(p.description, ''),
    IFNULL((SELECT GROUP_CONCAT(REPLACE(REPLACE(IFNULL(textHtml, ''), '<', ' '), '>', ' '), ' ') FROM poll_options WHERE pollId = p.id), '')
  FROM polls p
  JOIN groups g ON g.id = p.groupId
  WHERE p.id = NEW.pollId AND g.deletedAt IS NULL;
END;

CREATE TRIGGER IF NOT EXISTS poll_options_fts_au AFTER UPDATE ON poll_options BEGIN
  DELETE FROM polls_fts WHERE entityId = NEW.pollId;
  INSERT INTO polls_fts (entityId, title, description, options)
  SELECT p.id, p.title, IFNULL(p.description, ''),
    IFNULL((SELECT GROUP_CONCAT(REPLACE(REPLACE(IFNULL(textHtml, ''), '<', ' '), '>', ' '), ' ') FROM poll_options WHERE pollId = p.id), '')
  FROM polls p
  JOIN groups g ON g.id = p.groupId
  WHERE p.id = NEW.pollId AND g.deletedAt IS NULL;
END;

CREATE TRIGGER IF NOT EXISTS poll_options_fts_ad AFTER DELETE ON poll_options BEGIN
  DELETE FROM polls_fts WHERE entityId = OLD.pollId;
  INSERT INTO polls_fts (entityId, title, description, options)
  SELECT p.id, p.title, IFNULL(p.description, ''),
    IFNULL((SELECT GROUP_CONCAT(REPLACE(REPLACE(IFNULL(textHtml, ''), '<', ' '), '>', ' '), ' ') FROM poll_options WHERE pollId = p.id), '')
  FROM polls p
  JOIN groups g ON g.id = p.groupId
  WHERE p.id = OLD.pollId AND g.deletedAt IS NULL;
END;

CREATE TRIGGER IF NOT EXISTS posts_fts_ai AFTER INSERT ON group_posts BEGIN
  DELETE FROM posts_fts WHERE entityId = NEW.id;
  INSERT INTO posts_fts (entityId, title, body)
  SELECT NEW.id, NEW.title, IFNULL(NEW.body, '')
  WHERE NEW.activityKey IS NULL
    AND EXISTS (SELECT 1 FROM groups WHERE id = NEW.groupId AND deletedAt IS NULL);
END;

CREATE TRIGGER IF NOT EXISTS posts_fts_au AFTER UPDATE ON group_posts BEGIN
  DELETE FROM posts_fts WHERE entityId = NEW.id;
  INSERT INTO posts_fts (entityId, title, body)
  SELECT NEW.id, NEW.title, IFNULL(NEW.body, '')
  WHERE NEW.activityKey IS NULL
    AND EXISTS (SELECT 1 FROM groups WHERE id = NEW.groupId AND deletedAt IS NULL);
END;

CREATE TRIGGER IF NOT EXISTS posts_fts_ad AFTER DELETE ON group_posts BEGIN
  DELETE FROM posts_fts WHERE entityId = OLD.id;
END;
