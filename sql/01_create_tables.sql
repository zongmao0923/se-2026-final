-- Turn on foreign key checking (SQLite leaves it off by default).
PRAGMA foreign_keys = ON;

-- Staging table: same 17 columns as data.tsv, all TEXT, dropped after the ETL.
CREATE TABLE raw_data (
    list TEXT, year TEXT, month TEXT, rank TEXT, system_id TEXT,
    manufacturer TEXT, computer TEXT, rmax TEXT, rpeak TEXT, country TEXT,
    year_appear TEXT, total_cores TEXT, segment TEXT, site_id TEXT, site TEXT,
    region TEXT, continent TEXT
);

-- Continents, for example Asia.
CREATE TABLE continent (
    continent_id INTEGER PRIMARY KEY,
    name         TEXT NOT NULL UNIQUE
);

-- UN SDG regions, for example Eastern and South-Eastern Asia.
CREATE TABLE region (
    region_id INTEGER PRIMARY KEY,
    name      TEXT NOT NULL UNIQUE
);

-- Countries. A country determines both its region and its continent.
CREATE TABLE country (
    country_id   INTEGER PRIMARY KEY,
    name         TEXT NOT NULL UNIQUE,
    region_id    INTEGER NOT NULL REFERENCES region (region_id),
    continent_id INTEGER NOT NULL REFERENCES continent (continent_id)
);

-- Sites that host supercomputers. site_id is the SiteID of the source.
-- The name is not unique: different sites can share one, such as "Government".
CREATE TABLE site (
    site_id    INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    country_id INTEGER NOT NULL REFERENCES country (country_id)
);

-- Segments (fields of use), for example Research.
CREATE TABLE segment (
    segment_id INTEGER PRIMARY KEY,
    name       TEXT NOT NULL UNIQUE
);

-- Manufacturers, for example Fujitsu.
CREATE TABLE manufacturer (
    manufacturer_id INTEGER PRIMARY KEY,
    name            TEXT NOT NULL UNIQUE
);

-- Computer models, stored as the full model description.
CREATE TABLE computer (
    computer_id INTEGER PRIMARY KEY,
    name        TEXT NOT NULL UNIQUE
);

-- TOP500 lists, published every June and November.
CREATE TABLE list (
    list_id INTEGER PRIMARY KEY,
    year    INTEGER NOT NULL,
    month   INTEGER NOT NULL CHECK (month IN (6, 11)),
    UNIQUE (year, month)
);

-- The segment of a site in one list. All computers of a site in the same list
-- have the same segment, but a site can change its segment in a later list.
CREATE TABLE site_segment (
    list_id    INTEGER NOT NULL REFERENCES list (list_id),
    site_id    INTEGER NOT NULL REFERENCES site (site_id),
    segment_id INTEGER NOT NULL REFERENCES segment (segment_id),
    PRIMARY KEY (list_id, site_id)
);

-- One row per position in a list. rmax and rpeak are in GFlop/s.
-- The list and the site together point to one row of site_segment.
CREATE TABLE ranking (
    list_id         INTEGER NOT NULL,
    rank            INTEGER NOT NULL CHECK (rank BETWEEN 1 AND 500),
    system_id       INTEGER NOT NULL,
    computer_id     INTEGER NOT NULL REFERENCES computer (computer_id),
    manufacturer_id INTEGER NOT NULL REFERENCES manufacturer (manufacturer_id),
    site_id         INTEGER NOT NULL,
    year_appear     INTEGER NOT NULL,
    total_cores     INTEGER NOT NULL,
    rmax            REAL NOT NULL,
    rpeak           REAL NOT NULL,
    PRIMARY KEY (list_id, rank),
    UNIQUE (list_id, system_id),
    FOREIGN KEY (list_id, site_id) REFERENCES site_segment (list_id, site_id)
);

-- Speed up finding the rankings of a site.
CREATE INDEX idx_ranking_site ON ranking (site_id);

-- Speed up finding the sites of a country.
CREATE INDEX idx_site_country ON site (country_id);
