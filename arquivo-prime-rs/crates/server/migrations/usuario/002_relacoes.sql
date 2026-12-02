CREATE TABLE pecas_prime (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    warframe_id INTEGER NOT NULL REFERENCES warframes_prime(id),
    UNIQUE(warframe_id, nome)
);
CREATE TABLE recompensas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    peca_id INTEGER NOT NULL REFERENCES pecas_prime(id),
    reliquia_id INTEGER NOT NULL REFERENCES reliquias(id),
    raridade TEXT NOT NULL CHECK(raridade IN ('COMUM', 'INCOMUM', 'RARA')),
    chance INTEGER NOT NULL CHECK(chance BETWEEN 1 AND 10000),
    UNIQUE(peca_id, reliquia_id)
);
CREATE INDEX recompensas_reliquia ON recompensas(reliquia_id);
