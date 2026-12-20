"""Delete old conversation memory (opt-in: set RETENTION_DAYS > 0). Safe to run on a schedule.

    cd backend && python -m scripts.purge_old_data
"""
from app.core.config import settings
from app.db import database
from app.repositories import retention


def main() -> None:
    if settings.retention_days <= 0:
        print("Retention is off (RETENTION_DAYS=0). Nothing deleted.")
        return
    database.pool.open()
    print("Deleted:", retention.purge(settings.retention_days))
    database.pool.close()


if __name__ == "__main__":
    main()
