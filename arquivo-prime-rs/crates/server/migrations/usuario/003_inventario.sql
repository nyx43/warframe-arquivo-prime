CREATE TABLE user_inventory (
    kind TEXT NOT NULL CHECK(kind IN ('peca','item','reliquia')),
    canonical_id TEXT NOT NULL,
    legacy_id TEXT NOT NULL,
    variant TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 9999),
    PRIMARY KEY (kind, canonical_id, variant)
);
CREATE TABLE unmapped_archive (
    kind TEXT NOT NULL CHECK(kind IN ('peca','item','reliquia')),
    legacy_id TEXT NOT NULL,
    variant TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 9999),
    PRIMARY KEY (kind, legacy_id, variant)
);
CREATE TABLE user_migrations (
    fingerprint TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    report TEXT NOT NULL CHECK(json_valid(report)),
    backup_file TEXT NOT NULL,
    migrated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE user_state (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    inventory_revision INTEGER NOT NULL DEFAULT 0 CHECK(inventory_revision >= 0),
    config TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(config))
);
INSERT INTO user_state(id) VALUES (1);
