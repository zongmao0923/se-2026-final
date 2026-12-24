# TOP500 Supercomputers: Final Exam

A three-tier web application (HTML + CSS + HTMX, Express, SQLite) for exploring the
TOP500 supercomputer lists from June 2018 to November 2026.

The source data is [`data/data.tsv`](data/data.tsv): 9,000 rows (18 lists x 500 ranks) and 17 columns.

## Run the application

You need Git and Docker with Docker Compose. The first start needs an internet connection.

```bash
git clone https://github.com/zongmao0923/se-2026-final.git
cd se-2026-final
docker compose up
```

Then open <http://localhost:3000>. Press `Ctrl+C` to stop.

The database is created while the image is built, so no other setup is needed.
After changing any file, use `docker compose up --build`.

If port 3000 is already in use, change `"3000:3000"` in `compose.yaml` to, for example,
`"8080:3000"` and open <http://localhost:8080>.

## 1. Database design

### E-R model

```mermaid
erDiagram
    continent    ||--o{ country : contains
    region       ||--o{ country : contains
    country      ||--o{ site : hosts
    list         ||--o{ site_segment : includes
    site         ||--o{ site_segment : "appears in"
    segment      ||--o{ site_segment : classifies
    site_segment ||--|{ ranking : contains
    manufacturer ||--o{ ranking : builds
    computer     ||--o{ ranking : "is model of"

    continent {
        INTEGER continent_id PK
        TEXT name UK
    }
    region {
        INTEGER region_id PK
        TEXT name UK
    }
    country {
        INTEGER country_id PK
        TEXT name UK
        INTEGER region_id FK
        INTEGER continent_id FK
    }
    site {
        INTEGER site_id PK "SiteID in the source"
        TEXT name "latest name of the site"
        INTEGER country_id FK
    }
    segment {
        INTEGER segment_id PK
        TEXT name UK
    }
    manufacturer {
        INTEGER manufacturer_id PK
        TEXT name UK
    }
    computer {
        INTEGER computer_id PK
        TEXT name UK "model description"
    }
    list {
        INTEGER list_id PK "List in the source"
        INTEGER year "unique with month"
        INTEGER month "6 or 11"
    }
    site_segment {
        INTEGER list_id PK, FK
        INTEGER site_id PK, FK
        INTEGER segment_id FK
    }
    ranking {
        INTEGER list_id PK, FK "FK with site_id"
        INTEGER rank PK "1 to 500"
        INTEGER system_id "unique within a list"
        INTEGER computer_id FK
        INTEGER manufacturer_id FK
        INTEGER site_id FK "FK with list_id"
        INTEGER year_appear
        INTEGER total_cores
        REAL rmax "GFlop/s"
        REAL rpeak "GFlop/s"
    }
```

There are no many-to-many relationships. `ranking` holds one row per position in a list.
Its columns `list_id` and `site_id` together refer to one row of `site_segment`.

### Normalization

**1NF.** Every column holds a single value and every table has a primary key.
`ranking` is identified by (`list_id`, `rank`). A joint vendor label such as `IBM/Lenovo`
is stored as published, as one manufacturer name.

**2NF.** `year` and `month` depend only on `List`, which is part of the key of the source
data, so they are moved to `list`. All other columns of `ranking` depend on the whole key.

**3NF.** Transitive dependencies are moved to their own tables:

| Dependency | Table |
|---|---|
| site_id -> site name, country | `site` |
| country -> region, continent | `country` |
| list_id, site_id -> segment | `site_segment` |

`region` does not determine `continent` (the region "Europe and Northern America" covers two
continents), so both are attributes of `country`.

All computers of a site in the same list have the same segment, so the segment depends on the
list and the site, not on the rank. It cannot be a column of `site`, because a site can change
its segment: NVIDIA Corporation is in Industry until June 2020 and in Vendor from November 2020.

`segment`, `manufacturer` and `computer` are lookup tables that store each name only once.

**Why there is no `system` table.** `system_id` does not determine the other columns.
Across the lists, the same system can change its manufacturer label (143 systems),
Rmax (122), total cores (98), model description (72), first year (13)
and site (5). These values describe a system *in one list*, so they belong to `ranking`.

### Data problems found and how they are handled

| Problem in the source | Handling |
|---|---|
| The four lists of 2018 and 2019 store `Segment` as a code (1, 3, 4, 5, 6, 7), later lists store a name | Codes are converted to names. The mapping was derived from systems that appear in both kinds of list: 1 Academic, 3 Government, 4 Industry, 5 Others, 6 Research, 7 Vendor |
| `Korea, South` / `South Korea` and `Czech Republic` / `Czechia` | Merged into `South Korea` and `Czechia` |
| Taiwan's region has no `(UN SDG)` suffix, all others do | Suffix removed everywhere, so Taiwan is in the same region as its neighbours |
| `DELL EMC` / `Dell EMC` | Merged into `Dell EMC` |
| Trailing spaces in `Computer` and `Site` | Trimmed |
| 15 sites were renamed over time under the same `SiteID` | The most recent name is kept |
| The `Rmax` and `Rpeak` headers say TFlop/s, but the values are in GFlop/s | Values are stored unchanged and treated as GFlop/s |

## 2. Database preparation and ETL

The database is SQLite. The statements below are also saved in [`sql/`](sql) and run in this order
from the root folder of the project, starting without an existing `top500.db`:

```bash
sqlite3 top500.db < sql/01_create_tables.sql
sqlite3 top500.db < sql/02_etl.sql
sqlite3 top500.db < sql/03_verify.sql
```

1. **Extract:** `data.tsv` is copied unchanged into the staging table `raw_data`.
2. **Transform:** the problems listed above are fixed in `raw_data`. The file itself is never changed.
3. **Load:** the clean rows are split into the ten tables of the E-R model.

Lines that start with a dot, such as `.import`, are commands of the `sqlite3` tool, not SQL.
`.import` is used because SQLite has no SQL statement that reads a file.

### 2.1 Create the tables

```sql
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
```

### 2.2 Extract, transform and load

```sql
-- Turn on foreign key checking for this connection.
PRAGMA foreign_keys = ON;

-- ---------- EXTRACT ----------

-- Tell the sqlite3 tool that the input is tab-separated.
.mode tabs

-- Copy data.tsv unchanged into the staging table, skipping the header line.
.import --skip 1 data/data.tsv raw_data

-- ---------- TRANSFORM ----------

-- Run all the changes below as one transaction: all of them succeed or none do.
BEGIN;

-- Remove spaces at the start and end of the model and site names.
UPDATE raw_data SET computer = TRIM(computer), site = TRIM(site);

-- Remove the "(UN SDG)" suffix, which every country except Taiwan has.
UPDATE raw_data SET region = TRIM(REPLACE(region, '(UN SDG)', ''));

-- Use one name for South Korea.
UPDATE raw_data SET country = 'South Korea' WHERE country = 'Korea, South';

-- Use one name for Czechia.
UPDATE raw_data SET country = 'Czechia' WHERE country = 'Czech Republic';

-- Use one spelling for Dell EMC.
UPDATE raw_data SET manufacturer = 'Dell EMC' WHERE manufacturer = 'DELL EMC';

-- Replace the segment codes of the 2018 and 2019 lists with the names used since 2020.
UPDATE raw_data
SET segment = CASE segment
        WHEN '1' THEN 'Academic'
        WHEN '3' THEN 'Government'
        WHEN '4' THEN 'Industry'
        WHEN '5' THEN 'Others'
        WHEN '6' THEN 'Research'
        WHEN '7' THEN 'Vendor'
    END
WHERE segment IN ('1', '3', '4', '5', '6', '7');

-- ---------- LOAD ----------
-- Tables that others refer to are loaded first.

-- Load each continent once.
INSERT INTO continent (name)
SELECT DISTINCT continent FROM raw_data ORDER BY continent;

-- Load each region once.
INSERT INTO region (name)
SELECT DISTINCT region FROM raw_data ORDER BY region;

-- Load each country once, looking up the ids of its region and continent.
INSERT INTO country (name, region_id, continent_id)
SELECT DISTINCT r.country, g.region_id, c.continent_id
FROM raw_data r
JOIN region g    ON g.name = r.region
JOIN continent c ON c.name = r.continent
ORDER BY r.country;

-- Load each site once. Some sites were renamed, so number the rows of each site
-- from the newest list to the oldest and keep only the newest (n = 1).
INSERT INTO site (site_id, name, country_id)
SELECT CAST(s.site_id AS INTEGER), s.site, c.country_id
FROM (
    SELECT site_id, site, country,
           ROW_NUMBER() OVER (
               PARTITION BY site_id
               ORDER BY CAST(year AS INTEGER) DESC,
                        CAST(month AS INTEGER) DESC,
                        CAST(rank AS INTEGER)
           ) AS n
    FROM raw_data
) s
JOIN country c ON c.name = s.country
WHERE s.n = 1;

-- Load each segment once.
INSERT INTO segment (name)
SELECT DISTINCT segment FROM raw_data ORDER BY segment;

-- Load each manufacturer once.
INSERT INTO manufacturer (name)
SELECT DISTINCT manufacturer FROM raw_data ORDER BY manufacturer;

-- Load each computer model once.
INSERT INTO computer (name)
SELECT DISTINCT computer FROM raw_data ORDER BY computer;

-- Load each list once, converting the text to numbers.
INSERT INTO list (list_id, year, month)
SELECT DISTINCT CAST(list AS INTEGER), CAST(year AS INTEGER), CAST(month AS INTEGER)
FROM raw_data;

-- Load the segment of each site in each list once. If a site had two segments in
-- one list, the primary key would stop the ETL with an error.
INSERT INTO site_segment (list_id, site_id, segment_id)
SELECT DISTINCT CAST(r.list AS INTEGER), CAST(r.site_id AS INTEGER), s.segment_id
FROM raw_data r
JOIN segment s ON s.name = r.segment;

-- Load all 9,000 ranking rows, replacing names with ids and text with numbers.
INSERT INTO ranking (list_id, rank, system_id, computer_id, manufacturer_id,
                     site_id, year_appear, total_cores, rmax, rpeak)
SELECT CAST(r.list AS INTEGER), CAST(r.rank AS INTEGER), CAST(r.system_id AS INTEGER),
       c.computer_id, m.manufacturer_id, CAST(r.site_id AS INTEGER),
       CAST(r.year_appear AS INTEGER), CAST(r.total_cores AS INTEGER),
       CAST(r.rmax AS REAL), CAST(r.rpeak AS REAL)
FROM raw_data r
JOIN computer c     ON c.name = r.computer
JOIN manufacturer m ON m.name = r.manufacturer;

-- Save all the changes.
COMMIT;
```

### 2.3 Verify the result

```sql
-- Show results as a table.
.mode column

-- Show the column names above the results.
.headers on

-- Compare the source with the database: both rows must show the same numbers.
SELECT 'source' AS data, COUNT(*) AS row_count, SUM(CAST(total_cores AS INTEGER)) AS cores,
       ROUND(SUM(CAST(rmax AS REAL))) AS rmax, ROUND(SUM(CAST(rpeak AS REAL))) AS rpeak
FROM raw_data
UNION ALL
SELECT 'database', COUNT(*), SUM(total_cores), ROUND(SUM(rmax)), ROUND(SUM(rpeak))
FROM ranking;

-- Count rows that differ from the cleaned source after joining all tables back
-- together. Must be 0. Site names are left out because only the newest is kept.
SELECT COUNT(*) AS different_rows
FROM (
    SELECT CAST(list AS INTEGER), CAST(year AS INTEGER), CAST(month AS INTEGER),
           CAST(rank AS INTEGER), CAST(system_id AS INTEGER), manufacturer, computer,
           CAST(rmax AS REAL), CAST(rpeak AS REAL), country, CAST(year_appear AS INTEGER),
           CAST(total_cores AS INTEGER), segment, CAST(site_id AS INTEGER), region, continent
    FROM raw_data
    EXCEPT
    SELECT l.list_id, l.year, l.month, r.rank, r.system_id, m.name, p.name,
           r.rmax, r.rpeak, c.name, r.year_appear,
           r.total_cores, s.name, r.site_id, g.name, t.name
    FROM ranking r
    JOIN list l         ON l.list_id = r.list_id
    JOIN manufacturer m ON m.manufacturer_id = r.manufacturer_id
    JOIN computer p     ON p.computer_id = r.computer_id
    JOIN site_segment e ON e.list_id = r.list_id AND e.site_id = r.site_id
    JOIN segment s      ON s.segment_id = e.segment_id
    JOIN site i         ON i.site_id = r.site_id
    JOIN country c      ON c.country_id = i.country_id
    JOIN region g       ON g.region_id = c.region_id
    JOIN continent t    ON t.continent_id = c.continent_id
);

-- List broken foreign keys. Must show nothing.
PRAGMA foreign_key_check;

-- The staging table is no longer needed.
DROP TABLE raw_data;
```

Result: the totals match, no row differs and no foreign key is broken.

| data | row_count | cores | rmax | rpeak |
|---|---|---|---|---|
| source | 9000 | 1755839992 | 125039314574 | 187276166615 |
| database | 9000 | 1755839992 | 125039314574 | 187276166615 |

| Table | Rows |
|---|---|
| continent | 6 |
| region | 7 |
| country | 49 |
| site | 522 |
| segment | 6 |
| manufacturer | 80 |
| computer | 917 |
| list | 18 |
| site_segment | 4162 |
| ranking | 9000 |

## 3. Web application

### Features

| Menu | What it does | Requirement |
|---|---|---|
| Average Rmax | Average Rmax of each region in each list, highest first | 1 |
| Segments | Number of supercomputers in each segment of a list, largest first | 2 |
| Sites | Sites in a country | 3 |
| Segments by country | Number of supercomputers in each segment of a country and a list, largest first | 4 |
| Search by rank | Computers of a list with a rank between a minimum and a maximum | 5 |
| Country trend | Number of supercomputers and total Rmax of a country in every list, as charts | Extra |
| Manufacturers | Manufacturers of a list, ordered by number of computers | Extra |

### Three tiers

| Tier | Technology | Files |
|---|---|---|
| Presentation | HTML, CSS, HTMX | `app/public/` |
| Application | Express on Node.js | `app/server.js`, `app/html.js`, `app/routes/` |
| Data | SQLite | `app/db.js`, `sql/` |

A menu button or form sends a request with HTMX. Express runs an SQL query and returns a piece
of HTML, and HTMX puts it in the page without loading the whole page again.

Values from the user are passed to SQL as parameters, which prevents SQL injection.
The database is opened read-only.

### Project structure

```text
.
├── compose.yaml        starts the application
├── Dockerfile          creates the database and installs the application
├── data/data.tsv       source data
├── sql/                table creation, ETL and verification
└── app/                web application, copied to /app in the container
    ├── server.js       connects URLs to routes
    ├── db.js           opens the database
    ├── html.js         helpers shared by the routes
    ├── public/         page, style and header picture
    └── routes/         one file per feature
```
