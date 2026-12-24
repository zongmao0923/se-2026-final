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
