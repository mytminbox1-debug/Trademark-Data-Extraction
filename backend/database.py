"""PostgreSQL persistence for queue records, extracted trademark data, and users."""
import json
import os
from datetime import datetime, timezone

import bcrypt
import pandas as pd
from sqlalchemy import DateTime, Integer, String, create_engine, func, select, JSON
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

from backend.config import DATABASE_URL, INPUT_EXCEL_PATH, OUTPUT_JSON_PATH


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    full_name: Mapped[str] = mapped_column(String(128), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class QueueItem(Base):
    __tablename__ = "scrape_queue"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    application_number: Mapped[str] = mapped_column(String(64), index=True)
    status: Mapped[str] = mapped_column(String(32), default="Pending")
    requested_by: Mapped[str] = mapped_column(String(64), default="", server_default="", index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class TrademarkRecord(Base):
    __tablename__ = "trademark_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    application_number: Mapped[str] = mapped_column(String(64), index=True)
    requested_by: Mapped[str] = mapped_column(String(64), default="", server_default="", index=True)
    data: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(64), default="", index=True)
    message: Mapped[str] = mapped_column(String(512), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), index=True)


class ScraperStatus(Base):
    __tablename__ = "scraper_status"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    is_running: Mapped[bool] = mapped_column(default=False)
    current_app: Mapped[str] = mapped_column(String(64), default="")
    current_step: Mapped[str] = mapped_column(String(256), default="System Idle")
    step_number: Mapped[int] = mapped_column(Integer, default=0)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


# Configure SQLAlchemy Engine
if DATABASE_URL.startswith("sqlite"):
    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
else:
    engine = create_engine(DATABASE_URL, pool_pre_ping=True)

SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def init_db() -> None:
    global engine, SessionLocal
    if not DATABASE_URL.startswith("sqlite"):
        try:
            with engine.connect() as conn:
                pass
        except Exception as e:
            print(f"[WARN] Database connection failed ({e}). Falling back to local SQLite database.")
            from backend.config import PROJECT_ROOT
            sqlite_url = f"sqlite:///{os.path.join(PROJECT_ROOT, 'trademark.db')}"
            engine = create_engine(sqlite_url, connect_args={"check_same_thread": False})
            SessionLocal.configure(bind=engine)

    Base.metadata.create_all(engine)
    try:
        _auto_migrate()
    except Exception as e:
        print(f"[WARN] Auto-migrate warning: {e}")
    _seed_env_users()


def _auto_migrate() -> None:
    """Add missing tables and columns for existing databases."""
    from sqlalchemy import inspect as sa_inspect, text
    insp = sa_inspect(engine)

    # Create users table if it doesn't exist
    if "users" not in insp.get_table_names():
        User.__table__.create(engine)

    # Add requested_by column to scrape_queue if missing
    if "scrape_queue" in insp.get_table_names():
        cols = [c["name"] for c in insp.get_columns("scrape_queue")]
        if "requested_by" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE scrape_queue ADD COLUMN requested_by VARCHAR(64) DEFAULT ''"))

    # Add requested_by column to trademark_records if missing
    if "trademark_records" in insp.get_table_names():
        cols = [c["name"] for c in insp.get_columns("trademark_records")]
        if "requested_by" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE trademark_records ADD COLUMN requested_by VARCHAR(64) DEFAULT ''"))

    # Remove unique constraint AND unique indexes on application_number
    # (same app can be scraped by different users now)
    for table_name in ("scrape_queue", "trademark_records"):
        if table_name in insp.get_table_names():
            # Drop unique constraints
            unique_constraints = insp.get_unique_constraints(table_name)
            for uc in unique_constraints:
                if "application_number" in uc.get("column_names", []):
                    with engine.begin() as conn:
                        conn.execute(text(f"ALTER TABLE {table_name} DROP CONSTRAINT IF EXISTS {uc['name']}"))
            # Drop unique indexes (get_unique_constraints misses these)
            indexes = insp.get_indexes(table_name)
            for idx in indexes:
                if idx.get("unique") and "application_number" in idx.get("column_names", []):
                    idx_name = idx["name"]
                    with engine.begin() as conn:
                        conn.execute(text(f"DROP INDEX IF EXISTS {idx_name}"))
                    # Recreate as non-unique index
                    with engine.begin() as conn:
                        conn.execute(text(f"CREATE INDEX IF NOT EXISTS ix_{table_name}_app_number ON {table_name} (application_number)"))


def _seed_env_users() -> None:
    """Create users from .env USER_1, USER_2, etc."""
    for key in ("USER_1", "USER_2", "USER_3", "USER_4", "USER_5"):
        raw = os.getenv(key, "")
        if not raw:
            continue
        parts = raw.split(":", 2)
        if len(parts) < 2:
            continue
        username = parts[0].strip()
        password = parts[1].strip()
        full_name = parts[2].strip() if len(parts) > 2 else username

        with SessionLocal() as session:
            existing = session.scalar(select(User).where(User.username == username))
        if existing:
            continue

        hashed = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
        with SessionLocal.begin() as session:
            session.add(User(username=username, password_hash=hashed, full_name=full_name))
        print(f"[INFO] Created user '{username}' ({full_name})")

    # If database has 0 users, create a default admin user
    with SessionLocal() as session:
        user_count = session.scalar(select(func.count(User.id)))
        if user_count == 0:
            default_user = os.getenv("ADMIN_USERNAME", "admin")
            default_pass = os.getenv("ADMIN_PASSWORD", "admin123")
            hashed = bcrypt.hashpw(default_pass.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
            session.add(User(username=default_user, password_hash=hashed, full_name="Admin User"))
            session.commit()
            print(f"[INFO] Created default user '{default_user}'")


def verify_user(username: str, password: str):
    """Verify credentials. Returns user dict on success, None on failure."""
    with SessionLocal() as session:
        user = session.scalar(select(User).where(User.username == username))
    if not user:
        return None
    if bcrypt.checkpw(password.encode("utf-8"), user.password_hash.encode("utf-8")):
        return {"id": user.id, "username": user.username, "full_name": user.full_name}
    return None


def create_user(username: str, password: str, full_name: str = "") -> dict | None:
    """Create a new user. Returns user dict or None if username already taken."""
    with SessionLocal() as session:
        existing = session.scalar(select(User).where(User.username == username))
        if existing:
            return None

    hashed = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
    with SessionLocal.begin() as session:
        user = User(username=username, password_hash=hashed, full_name=full_name or username)
        session.add(user)
        session.flush()
        return {"id": user.id, "username": user.username, "full_name": user.full_name}


# ---- User-Scoped Queue Operations ----

def load_queue_dataframe(username: str = "") -> pd.DataFrame:
    with SessionLocal() as session:
        query = select(QueueItem).order_by(QueueItem.id)
        if username:
            query = query.where(QueueItem.requested_by == username)
        rows = session.scalars(query).all()
    return pd.DataFrame([
        {"trademark Numbers": row.application_number, "status": row.status, "requested_by": row.requested_by or ""}
        for row in rows
    ], columns=["trademark Numbers", "status", "requested_by"])


def get_queue_counts(username: str = "") -> tuple[int, int]:
    with SessionLocal() as session:
        query = select(
            func.count(QueueItem.id),
            func.count(QueueItem.id).filter(QueueItem.status == "Done"),
        )
        if username:
            query = query.where(QueueItem.requested_by == username)
        total, completed = session.execute(query).one()
    return total, completed


def save_queue_dataframe(dataframe: pd.DataFrame, username: str = "") -> None:
    with SessionLocal.begin() as session:
        if username:
            session.query(QueueItem).filter(QueueItem.requested_by == username).delete()
        else:
            session.query(QueueItem).delete()
        session.flush()  # Ensure deletes are applied before inserts
        for _, row in dataframe.iterrows():
            number = str(row.get("trademark Numbers", "")).strip()
            if number and number.lower() != "nan":
                # Check if this application_number already exists (from another user)
                existing = session.scalar(
                    select(QueueItem).where(
                        QueueItem.application_number == number,
                        QueueItem.requested_by == username
                    )
                )
                if existing:
                    existing.status = str(row.get("status", "Pending"))
                else:
                    session.add(QueueItem(
                        application_number=number,
                        status=str(row.get("status", "Pending")),
                        requested_by=str(row.get("requested_by", username))
                    ))


# ---- User-Scoped Trademark Records ----

def load_trademark_records(username: str = "") -> list:
    with SessionLocal() as session:
        query = select(TrademarkRecord).order_by(TrademarkRecord.id)
        if username:
            query = query.where(TrademarkRecord.requested_by == username)
        rows = session.scalars(query).all()
    return [row.data for row in rows]


def get_record_counts(username: str = "") -> tuple[int, int]:
    with SessionLocal() as session:
        query = select(TrademarkRecord.data)
        if username:
            query = query.where(TrademarkRecord.requested_by == username)
        records = session.scalars(query).all()
    document_count = sum(
        len(record.get("Document Info", []))
        for record in records
        if isinstance(record, dict) and isinstance(record.get("Document Info"), list)
    )
    return len(records), document_count


def save_trademark_records(records: list, username: str = "") -> None:
    with SessionLocal.begin() as session:
        for record in records:
            if not isinstance(record, dict):
                continue
            application_number = str(record.get("Application Number", "")).strip()
            owner = record.get("Requested By", username) or username
            if not application_number:
                continue
            # Find existing record for this app + this user
            existing = session.scalar(
                select(TrademarkRecord).where(
                    TrademarkRecord.application_number == application_number,
                    TrademarkRecord.requested_by == owner
                )
            )
            if existing:
                existing.data = record
            else:
                session.add(TrademarkRecord(
                    application_number=application_number,
                    requested_by=owner,
                    data=record
                ))


def clear_user_data(username: str) -> None:
    """Permanently delete all queue items, trademark records, and logs for a specific user."""
    with SessionLocal.begin() as session:
        session.query(QueueItem).filter(QueueItem.requested_by == username).delete()
        session.query(TrademarkRecord).filter(TrademarkRecord.requested_by == username).delete()
        session.query(ActivityLog).filter(ActivityLog.username == username).delete()


def clear_all_data() -> None:
    """Permanently delete all queue items and trademark records."""
    with SessionLocal.begin() as session:
        session.query(QueueItem).delete()
        session.query(TrademarkRecord).delete()
        session.query(ActivityLog).delete()


def add_activity_log(username: str, message: str) -> None:
    """Persist an activity log message to the database for this user."""
    if not username or not message:
        return
    try:
        with SessionLocal.begin() as session:
            session.add(ActivityLog(username=username, message=str(message)[:510]))
    except Exception:
        pass


def get_activity_logs(username: str, limit: int = 50) -> list[str]:
    """Retrieve the most recent activity logs for this user in chronological order."""
    if not username:
        return []
    try:
        with SessionLocal() as session:
            query = (
                select(ActivityLog.message)
                .where(ActivityLog.username == username)
                .order_by(ActivityLog.id.desc())
                .limit(limit)
            )
            rows = session.scalars(query).all()
            return list(reversed(rows))
    except Exception:
        return []


def clear_activity_logs(username: str) -> None:
    """Clear all activity logs for a specific user."""
    if not username:
        return
    try:
        with SessionLocal.begin() as session:
            session.query(ActivityLog).filter(ActivityLog.username == username).delete()
    except Exception:
        pass


def update_scraper_status_db(username: str, is_running: bool, current_app: str = "", current_step: str = "", step_number: int = 0) -> None:
    """Persist the scraper running state to database for cross-process synchronization."""
    if not username:
        return
    try:
        with SessionLocal.begin() as session:
            row = session.query(ScraperStatus).filter(ScraperStatus.username == username).first()
            if row:
                row.is_running = is_running
                if current_app:
                    row.current_app = str(current_app)
                if current_step:
                    row.current_step = str(current_step)
                if step_number > 0:
                    row.step_number = step_number
                row.updated_at = datetime.now(timezone.utc)
            else:
                session.add(ScraperStatus(
                    username=username,
                    is_running=is_running,
                    current_app=str(current_app),
                    current_step=str(current_step) or "System Idle",
                    step_number=step_number,
                    updated_at=datetime.now(timezone.utc)
                ))
    except Exception:
        pass


def get_scraper_status_db(username: str) -> dict:
    """Retrieve the shared scraper status from database."""
    if not username:
        return {"is_running": False, "current_app": "", "current_step": "System Idle", "step_number": 0}
    try:
        with SessionLocal() as session:
            row = session.query(ScraperStatus).filter(ScraperStatus.username == username).first()
            if row:
                return {
                    "is_running": bool(row.is_running),
                    "current_app": str(row.current_app or ""),
                    "current_step": str(row.current_step or "System Idle"),
                    "step_number": int(row.step_number or 0),
                    "updated_at": row.updated_at
                }
    except Exception:
        pass
    return {"is_running": False, "current_app": "", "current_step": "System Idle", "step_number": 0}


def _migrate_file_data_once() -> None:
    """Legacy migration — not used for user-scoped data."""
    pass
