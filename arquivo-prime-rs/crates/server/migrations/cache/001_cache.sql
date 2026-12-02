CREATE TABLE api_cache (
    namespace TEXT NOT NULL,
    cache_key TEXT NOT NULL,
    payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
    etag TEXT,
    fetched_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL CHECK(expires_at >= fetched_at),
    PRIMARY KEY (namespace, cache_key)
);
