CREATE VIRTUAL TABLE IF NOT EXISTS groups_fts USING fts5(
  entityId UNINDEXED,
  name,
  description,
  location,
  locationName,
  locationAddress,
  category,
  keywords,
  tokenize = 'unicode61'
);

CREATE VIRTUAL TABLE IF NOT EXISTS events_fts USING fts5(
  entityId UNINDEXED,
  name,
  description,
  location,
  locationName,
  locationAddress,
  keywords,
  tokenize = 'unicode61'
);

CREATE VIRTUAL TABLE IF NOT EXISTS polls_fts USING fts5(
  entityId UNINDEXED,
  title,
  description,
  options,
  tokenize = 'unicode61'
);

CREATE VIRTUAL TABLE IF NOT EXISTS posts_fts USING fts5(
  entityId UNINDEXED,
  title,
  body,
  tokenize = 'unicode61'
);
