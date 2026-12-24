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
