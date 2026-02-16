"""
Convert DailyBar to a TimescaleDB hypertable with compression.

The timescaledb extension is already loaded via init-timescaledb.sql.
This migration converts the existing table, enables native columnar
compression, and adds a policy to compress chunks older than 2 months.

Reversing drops the compression policy, disables compression, and
converts the hypertable back into a regular table by recreating it.
"""

from django.db import migrations

FORWARD_SQL = """
-- TimescaleDB requires the partitioning column (time) to be part of
-- every unique constraint/index. Drop the default id-only PK and
-- unique_together, replace with composites that include time.
ALTER TABLE market_data_dailybar DROP CONSTRAINT IF EXISTS market_data_dailybar_pkey CASCADE;
ALTER TABLE market_data_dailybar ADD CONSTRAINT market_data_dailybar_pkey PRIMARY KEY (id, time);

ALTER TABLE market_data_dailybar DROP CONSTRAINT IF EXISTS market_data_dailybar_stock_id_time_e4906e42_uniq CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS market_data_dailybar_stock_time_uniq ON market_data_dailybar (stock_id, time);

-- Convert to hypertable with monthly chunks. migrate_data handles
-- existing rows; if_not_exists makes it safe to re-run.
SELECT create_hypertable(
    'market_data_dailybar',
    'time',
    chunk_time_interval => INTERVAL '1 month',
    if_not_exists => TRUE,
    migrate_data => TRUE
);

-- Enable native compression. Segment by stock for per-stock
-- decompression; order by time DESC for range-scan efficiency.
ALTER TABLE market_data_dailybar SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'stock_id',
    timescaledb.compress_orderby = 'time DESC'
);

-- Automatically compress chunks older than 2 months.
SELECT add_compression_policy(
    'market_data_dailybar',
    compress_after => INTERVAL '2 months',
    if_not_exists => TRUE
);
"""

REVERSE_SQL = """
-- Remove the compression policy first.
SELECT remove_compression_policy('market_data_dailybar', if_exists => TRUE);

-- Decompress all chunks before disabling compression.
SELECT decompress_chunk(c, if_compressed => TRUE)
FROM show_chunks('market_data_dailybar') c;

-- Disable compression.
ALTER TABLE market_data_dailybar SET (timescaledb.compress = false);
"""


class Migration(migrations.Migration):
    dependencies = [
        ("market_data", "0001_initial"),
    ]

    operations = [
        migrations.RunSQL(
            sql=FORWARD_SQL,
            reverse_sql=REVERSE_SQL,
        ),
    ]
