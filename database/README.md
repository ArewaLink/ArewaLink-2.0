# ArewaLink 2.0 Database Architecture

## PostgreSQL Foundation
This directory contains SQL migration scripts and relational schema definitions for the ArewaLink 2.0 PostgreSQL database.

### Guidelines:
1. All tables include UUID primary keys and UTC `TIMESTAMPTZ` audit timestamps.
2. Migrations are strictly sequential and version-controlled.
3. Foreign keys enforce referential integrity with appropriate cascading rules.
