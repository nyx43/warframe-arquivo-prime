CREATE TABLE catalog_snapshot (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    payload BLOB NOT NULL,
    digest TEXT NOT NULL,
    source TEXT NOT NULL CHECK(source IN ('integrado', 'atualizado'))
);
