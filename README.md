# TOP500 Supercomputers: Final Exam

A three-tier web application (HTML + CSS + HTMX, Express, SQLite) for exploring the
TOP500 supercomputer lists from June 2018 to November 2026.

The source data is [`data/data.tsv`](data/data.tsv): 9,000 rows (18 lists x 500 ranks) and 17 columns.

## 1. Database design

### E-R model

```mermaid
erDiagram
    continent    ||--o{ country : contains
    region       ||--o{ country : contains
    country      ||--o{ site : hosts
    list         ||--o{ ranking : has
    site         ||--o{ ranking : "is location of"
    segment      ||--o{ ranking : classifies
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
    ranking {
        INTEGER list_id PK, FK
        INTEGER rank PK "1 to 500"
        INTEGER system_id "unique within a list"
        INTEGER computer_id FK
        INTEGER manufacturer_id FK
        INTEGER site_id FK
        INTEGER segment_id FK
        INTEGER year_appear
        INTEGER total_cores
        REAL rmax "GFlop/s"
        REAL rpeak "GFlop/s"
    }
```

There are no many-to-many relationships. `ranking` holds one row per position in a list.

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

`region` does not determine `continent` (the region "Europe and Northern America" covers two
continents), so both are attributes of `country`.

`segment`, `manufacturer` and `computer` are lookup tables that store each name only once.

**Why there is no `system` table.** `system_id` does not determine the other columns.
Across the lists, the same system can change its manufacturer label (146 systems),
Rmax (122), total cores (98), model description (72), first year (13), site (5)
and segment (5). These values describe a system *in one list*, so they belong to `ranking`.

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
