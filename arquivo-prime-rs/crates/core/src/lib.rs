pub mod backup;
pub mod catalog_domain;
pub mod catalog_importer;
pub mod catalog_query;
pub mod db;
pub mod domain;
pub mod paths;
pub mod services;

pub use catalog_domain::{
    build_wiki_url, normalize_icon_asset, normalize_kind_filter, normalize_lang,
    sanitize_json_control_chars, slugify, strip_diacritics_and_lower, CatalogAttribution,
    CatalogDropSource, CatalogExternalId, CatalogHoverCard, CatalogItemDetail, CatalogItemList,
    CatalogItemSummary, CatalogRecipe, CatalogRecipeIngredient, CatalogRelicReward,
    CatalogSearchResult, CatalogStatus, SyncResult, LANG_EN, LANG_PT_BR,
};
pub use catalog_importer::{
    descompactar_lzma, importar_catalogo_local, importar_public_export_en_pt,
    mapear_warframe_market_v2, resolve_default_dados_reais_json, resolve_default_warframe_json,
    sincronizar_catalogo_online_com_base, LocalSyncStats, PUBLIC_EXPORT_BASE_URL,
};
pub use db::DatabaseManager;
pub use domain::{
    ApiError, ImportarInventarioResultado, Inventario, InventarioExport, MigracaoCounts,
    MigracaoResultado, PecaPrimeEntrada, PecaPrimeSaida, ProblemDetail, Raridade,
    RecompensaEntrada, RecompensaSaida, RelicStock, ReliquiaEntrada, ReliquiaSaida, UserConfig,
    WarframePrimeEntrada, WarframePrimeSaida, EXPORT_FORMAT, EXPORT_VERSION, MAX_QTY,
};
pub use paths::{
    AppPaths, ENV_CACHE_DIR, ENV_CATALOG_DIR, ENV_CONFIG_DIR, ENV_DATA_DIR,
};
pub use services::CoreService;
