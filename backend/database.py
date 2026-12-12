"""PostgreSQL persistence for queue records, extracted trademark data, and users."""
import json
import os
import time
from datetime import datetime, timezone, timedelta

import bcrypt
import pandas as pd
from sqlalchemy import DateTime, Float, Integer, LargeBinary, String, Text, create_engine, func, select, JSON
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
    is_admin: Mapped[bool] = mapped_column(default=False)
    scrape_limit: Mapped[int] = mapped_column(Integer, default=100)  # 0 means unlimited
    scraped_count_at_reset: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(default=True)
    last_login: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class SystemAuthConfig(Base):
    __tablename__ = "system_auth_config"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(128), nullable=False)
    app_password: Mapped[str] = mapped_column(String(128), nullable=False)
    mobile: Mapped[str] = mapped_column(String(32), default="")
    is_active: Mapped[bool] = mapped_column(default=True)
    cooldown_until: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    last_used: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    updated_by: Mapped[str] = mapped_column(String(64), default="")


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


class TrademarkDocument(Base):
    """Stores authentic scraped PDF binaries permanently in PostgreSQL so container restarts don't lose them."""
    __tablename__ = "trademark_documents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    application_number: Mapped[str] = mapped_column(String(64), index=True)
    filename: Mapped[str] = mapped_column(String(256), index=True)
    doc_name: Mapped[str] = mapped_column(String(256), default="")
    file_size: Mapped[int] = mapped_column(Integer, default=0)
    pdf_data: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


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
    stop_requested: Mapped[bool] = mapped_column(default=False)
    current_app: Mapped[str] = mapped_column(String(64), default="")
    current_step: Mapped[str] = mapped_column(String(256), default="System Idle")
    step_number: Mapped[int] = mapped_column(Integer, default=0)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class PortalSession(Base):
    """Shared active IP India portal cookies & session metadata across Dashboard and API."""
    __tablename__ = "portal_sessions"

    session_key: Mapped[str] = mapped_column(String(32), primary_key=True, default="active")
    cookies: Mapped[dict] = mapped_column(JSON, nullable=False)
    user_agent: Mapped[str] = mapped_column(String(512), default="")
    account_email: Mapped[str] = mapped_column(String(128), default="")
    antiforgery_token: Mapped[str] = mapped_column(Text, nullable=True)
    public_key: Mapped[str] = mapped_column(Text, nullable=True)
    saved_at: Mapped[float] = mapped_column(Float, default=0.0)
    activated_at: Mapped[float] = mapped_column(Float, default=0.0)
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
            db_target = DATABASE_URL.split("@")[-1] if "@" in DATABASE_URL else "postgresql"
            print(f"[INFO] Connected to PostgreSQL database ({db_target}).")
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
    try:
        _sync_disk_documents_to_db()
    except Exception:
        pass


def _sync_disk_documents_to_db() -> None:
    """Sync existing scraped PDF documents from local data/ directory to database."""
    try:
        from backend.config import DATA_DIR
        if os.path.exists(DATA_DIR):
            for item in os.listdir(DATA_DIR):
                app_doc_dir = os.path.join(DATA_DIR, item, "documents")
                if os.path.isdir(app_doc_dir):
                    for fname in os.listdir(app_doc_dir):
                        if fname.lower().endswith(".pdf"):
                            fpath = os.path.join(app_doc_dir, fname)
                            if os.path.exists(fpath) and os.path.getsize(fpath) > 100:
                                with open(fpath, "rb") as fp:
                                    pdf_bytes = fp.read()
                                    save_scraped_document_binary(item, fname, fname.replace(".pdf", ""), pdf_bytes)
    except Exception:
        pass


def _auto_migrate() -> None:
    """Add missing tables and columns for existing databases."""
    from sqlalchemy import inspect as sa_inspect, text
    insp = sa_inspect(engine)

    # Create users table if it doesn't exist
    if "users" not in insp.get_table_names():
        User.__table__.create(engine)
    else:
        user_cols = [c["name"] for c in insp.get_columns("users")]
        with engine.begin() as conn:
            if "is_admin" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN is_admin BOOLEAN DEFAULT FALSE"))
            if "scrape_limit" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN scrape_limit INTEGER DEFAULT 100"))
            if "scraped_count_at_reset" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN scraped_count_at_reset INTEGER DEFAULT 0"))
            if "is_active" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN is_active BOOLEAN DEFAULT TRUE"))
            if "last_login" not in user_cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN last_login TIMESTAMP WITH TIME ZONE"))

    # Create system_auth_config table if it doesn't exist or add missing columns
    if "system_auth_config" not in insp.get_table_names():
        SystemAuthConfig.__table__.create(engine)
    else:
        auth_cols = [c["name"] for c in insp.get_columns("system_auth_config")]
        with engine.begin() as conn:
            if "is_active" not in auth_cols:
                conn.execute(text("ALTER TABLE system_auth_config ADD COLUMN is_active BOOLEAN DEFAULT TRUE"))
            if "cooldown_until" not in auth_cols:
                conn.execute(text("ALTER TABLE system_auth_config ADD COLUMN cooldown_until TIMESTAMP WITH TIME ZONE"))
            if "last_used" not in auth_cols:
                conn.execute(text("ALTER TABLE system_auth_config ADD COLUMN last_used TIMESTAMP WITH TIME ZONE"))
            if "updated_by" not in auth_cols:
                conn.execute(text("ALTER TABLE system_auth_config ADD COLUMN updated_by VARCHAR(64) DEFAULT ''"))

    if "portal_sessions" not in insp.get_table_names():
        PortalSession.__table__.create(engine)

    # Add stop_requested column to scraper_status if missing
    if "scraper_status" in insp.get_table_names():
        cols = [c["name"] for c in insp.get_columns("scraper_status")]
        if "stop_requested" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE scraper_status ADD COLUMN stop_requested BOOLEAN DEFAULT FALSE"))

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
    # Create trademark_documents table if it doesn't exist
    if "trademark_documents" not in insp.get_table_names():
        TrademarkDocument.__table__.create(engine)
    else:
        # Purge any corrupt non-PDF records (e.g., HTML error responses saved during earlier runs)
        try:
            with engine.begin() as conn:
                conn.execute(text("DELETE FROM trademark_documents WHERE pdf_data IS NULL OR length(pdf_data) < 100"))
        except Exception:
            pass


def is_valid_pdf_bytes(data: bytes) -> bool:
    """Checks if raw binary data starts with or contains PDF magic header."""
    if not data or len(data) < 100:
        return False
    return data.startswith(b"%PDF-") or b"%PDF-" in data[:1024]


def save_scraped_document_binary(application_number: str, filename: str, doc_name: str, pdf_data: bytes) -> None:
    """Stores the authentic scraped PDF binary into persistent database storage."""
    if not is_valid_pdf_bytes(pdf_data):
        return
    app_no_str = str(application_number).strip()
    clean_fname = str(filename).strip()
    with SessionLocal.begin() as session:
        existing = session.scalar(
            select(TrademarkDocument).where(
                TrademarkDocument.application_number == app_no_str,
                TrademarkDocument.filename == clean_fname
            )
        )
        if existing:
            existing.pdf_data = pdf_data
            existing.file_size = len(pdf_data)
            existing.doc_name = str(doc_name).strip()
            existing.created_at = datetime.now(timezone.utc)
        else:
            doc = TrademarkDocument(
                application_number=app_no_str,
                filename=clean_fname,
                doc_name=str(doc_name).strip(),
                pdf_data=pdf_data,
                file_size=len(pdf_data),
            )
            session.add(doc)


def get_scraped_document_binary(application_number: str, filename_query: str) -> tuple[str, bytes] | None:
    """Returns (filename, pdf_bytes) for the requested scraped PDF from database storage."""
    app_no_str = str(application_number).strip()
    with SessionLocal() as session:
        docs = session.scalars(
            select(TrademarkDocument).where(TrademarkDocument.application_number == app_no_str)
        ).all()
        if not docs:
            return None

        # Filter to only valid PDF records
        valid_docs = [d for d in docs if is_valid_pdf_bytes(d.pdf_data)]
        if not valid_docs:
            return None

        def _norm_str(s):
            import re
            return re.sub(r'[^a-zA-Z0-9]', '', str(s)).lower().replace('pdf', '')

        target_norm = _norm_str(filename_query)
        for d in valid_docs:
            if d.filename == filename_query or _norm_str(d.filename) == target_norm or (target_norm and target_norm in _norm_str(d.filename)):
                return (d.filename, d.pdf_data)
            if d.doc_name and (_norm_str(d.doc_name) == target_norm or target_norm in _norm_str(d.doc_name)):
                return (d.filename, d.pdf_data)

        # If index matching
        import re
        m = re.search(r"(\d+)", filename_query)
        if m:
            idx = int(m.group(1)) - 1
            if 0 <= idx < len(valid_docs):
                return (valid_docs[idx].filename, valid_docs[idx].pdf_data)

        if valid_docs:
            return (valid_docs[0].filename, valid_docs[0].pdf_data)

    return None


def get_all_scraped_documents_for_app(application_number: str) -> list[tuple[str, bytes]]:
    """Returns all stored scraped documents for an application as [(filename, pdf_bytes), ...]."""
    app_no_str = str(application_number).strip()
    with SessionLocal() as session:
        docs = session.scalars(
            select(TrademarkDocument).where(TrademarkDocument.application_number == app_no_str)
        ).all()
        return [(d.filename, d.pdf_data) for d in docs if d.pdf_data]


def _seed_env_users() -> None:
    """Ensure dedicated admin user and seed any .env users."""
    # 1. Guarantee dedicated admin account
    default_admin_user = os.getenv("ADMIN_USERNAME", "admin").strip()
    default_admin_pass = os.getenv("ADMIN_PASSWORD", "admin@1234").strip()
    admin_hashed = bcrypt.hashpw(default_admin_pass.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

    try:
        with SessionLocal.begin() as session:
            admin_user = session.scalar(select(User).where(User.username == default_admin_user))
            if admin_user:
                admin_user.is_admin = True
                admin_user.scrape_limit = 0
                admin_user.is_active = True
                admin_user.password_hash = admin_hashed
                admin_user.full_name = "System Administrator"
            else:
                session.add(User(
                    username=default_admin_user,
                    password_hash=admin_hashed,
                    full_name="System Administrator",
                    is_admin=True,
                    scrape_limit=0,
                    is_active=True
                ))
            print(f"[INFO] Guaranteed dedicated admin user '{default_admin_user}'")
    except Exception as e:
        print(f"[WARN] Error creating/updating admin user: {e}")

    # 2. Also promote any existing first user / 'aman' to admin
    try:
        with SessionLocal.begin() as session:
            first_user = session.scalar(select(User).order_by(User.id).limit(1))
            if first_user:
                first_user.is_admin = True
                first_user.scrape_limit = 0
            aman_user = session.scalar(select(User).where(User.username.ilike("aman%")))
            if aman_user:
                aman_user.is_admin = True
                aman_user.scrape_limit = 0
    except Exception:
        pass

    # 3. Seed users from .env USER_1, USER_2, etc.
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
            session.add(User(
                username=username,
                password_hash=hashed,
                full_name=full_name,
                is_admin=(key == "USER_1"),
                scrape_limit=0 if key == "USER_1" else 100,
                is_active=True
            ))
        print(f"[INFO] Created user '{username}' ({full_name})")

    # 4. Seed any env-configured Gmail OTP accounts (EMAIL, EMAIL_1..15) missing from system_auth_config
    try:
        env_accounts = _collect_env_auth_accounts()
        if env_accounts:
            with SessionLocal.begin() as session:
                existing_emails = {
                    (e or "").strip().lower()
                    for e in session.scalars(select(SystemAuthConfig.email)).all()
                }
                for acc in env_accounts:
                    clean_e = acc["email"].strip().lower()
                    if clean_e in existing_emails:
                        continue
                    session.add(SystemAuthConfig(
                        email=acc["email"],
                        app_password=acc["app_password"],
                        mobile=acc["mobile"],
                        is_active=True,
                        updated_by="env_seed",
                        updated_at=datetime.now(timezone.utc)
                    ))
                    existing_emails.add(clean_e)
                    print(f"[INFO] Seeded OTP auth credentials in database for '{acc['email']}'")
    except Exception as e:
        print(f"[WARN] Error seeding system_auth_config: {e}")

    # 5. Automatically backfill and sync any local disk downloaded PDFs into persistent PostgreSQL database
    try:
        sync_local_disk_pdfs_to_db()
    except Exception as e:
        print(f"[WARN] Error in initial disk PDF sync: {e}")


def sync_local_disk_pdfs_to_db() -> int:
    """Scans local DATA_DIR for all downloaded authentic PDFs and saves them into the persistent database table."""
    from backend.config import DATA_DIR
    if not os.path.exists(DATA_DIR) or not os.path.isdir(DATA_DIR):
        return 0
    count = 0
    try:
        for app_folder in os.listdir(DATA_DIR):
            app_dir = os.path.join(DATA_DIR, app_folder)
            if os.path.isdir(app_dir):
                doc_dir = os.path.join(app_dir, "documents")
                if os.path.exists(doc_dir) and os.path.isdir(doc_dir):
                    for fname in os.listdir(doc_dir):
                        if fname.lower().endswith(".pdf"):
                            fpath = os.path.join(doc_dir, fname)
                            if os.path.isfile(fpath) and os.path.getsize(fpath) > 100:
                                with open(fpath, "rb") as fp:
                                    pdf_data = fp.read()
                                if is_valid_pdf_bytes(pdf_data):
                                    doc_name = fname.replace(".pdf", "").replace("_", " ")
                                    save_scraped_document_binary(app_folder, fname, doc_name, pdf_data)
                                    count += 1
        if count > 0:
            print(f"[INFO] Synced {count} local authentic PDFs into persistent database table.")
    except Exception as e:
        print(f"[WARN] Error scanning local disk PDFs: {e}")
    return count


def verify_user(username: str, password: str):
    """Verify credentials. Returns user dict on success, None on failure."""
    with SessionLocal() as session:
        user = session.scalar(select(User).where(User.username == username))
        if not user:
            return None
        if not user.is_active:
            return {"error": "account_disabled", "message": "This account has been disabled by administrator."}
        if bcrypt.checkpw(password.encode("utf-8"), user.password_hash.encode("utf-8")):
            try:
                with SessionLocal.begin() as update_session:
                    u = update_session.get(User, user.id)
                    if u:
                        u.last_login = datetime.now(timezone.utc)
            except Exception:
                pass
            return {
                "id": user.id,
                "username": user.username,
                "full_name": user.full_name,
                "is_admin": bool(user.is_admin),
                "scrape_limit": int(user.scrape_limit or 0),
                "is_active": bool(user.is_active)
            }
    return None


def create_user(username: str, password: str, full_name: str = "", scrape_limit: int = 100, is_admin: bool = False) -> dict | None:
    """Create a new user. Returns user dict or None if username already taken."""
    with SessionLocal() as session:
        existing = session.scalar(select(User).where(User.username == username))
        if existing:
            return None

    hashed = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
    with SessionLocal.begin() as session:
        user = User(
            username=username,
            password_hash=hashed,
            full_name=full_name or username,
            scrape_limit=scrape_limit,
            is_admin=is_admin,
            is_active=True
        )
        session.add(user)
        session.flush()
        return {
            "id": user.id,
            "username": user.username,
            "full_name": user.full_name,
            "is_admin": bool(user.is_admin),
            "scrape_limit": int(user.scrape_limit or 0),
            "is_active": bool(user.is_active)
        }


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


def update_scraper_status_db(username: str, is_running: bool, current_app: str = "", current_step: str = "", step_number: int = 0, stop_requested: bool = None) -> None:
    """Persist the scraper running state and pause signal to database for cross-process synchronization."""
    if not username:
        return
    try:
        with SessionLocal.begin() as session:
            row = session.query(ScraperStatus).filter(ScraperStatus.username == username).first()
            if row:
                row.is_running = is_running
                if stop_requested is not None:
                    row.stop_requested = stop_requested
                if current_app:
                    row.current_app = str(current_app)
                elif not is_running:
                    row.current_app = ""
                if current_step:
                    row.current_step = str(current_step)
                if step_number >= 0:
                    row.step_number = step_number
                row.updated_at = datetime.now(timezone.utc)
            else:
                session.add(ScraperStatus(
                    username=username,
                    is_running=is_running,
                    stop_requested=bool(stop_requested) if stop_requested is not None else False,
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
        return {"is_running": False, "stop_requested": False, "current_app": "", "current_step": "System Idle", "step_number": 0}
    try:
        with SessionLocal() as session:
            row = session.query(ScraperStatus).filter(ScraperStatus.username == username).first()
            if row:
                return {
                    "is_running": bool(row.is_running),
                    "stop_requested": bool(row.stop_requested),
                    "current_app": str(row.current_app or ""),
                    "current_step": str(row.current_step or "System Idle"),
                    "step_number": int(row.step_number or 0),
                    "updated_at": row.updated_at
                }
    except Exception:
        pass
    return {"is_running": False, "stop_requested": False, "current_app": "", "current_step": "System Idle", "step_number": 0}


def _migrate_file_data_once() -> None:
    """Legacy migration — not used for user-scoped data."""
    pass


# ---- Admin User Management & Quota Functions ----

def get_all_users_admin() -> list[dict]:
    """Retrieve all users with detailed usage statistics for the admin dashboard."""
    with SessionLocal() as session:
        users = session.scalars(select(User).order_by(User.id)).all()
        result = []
        for u in users:
            total_scraped = session.scalar(
                select(func.count(TrademarkRecord.id)).where(TrademarkRecord.requested_by == u.username)
            ) or 0
            reset_offset = int(u.scraped_count_at_reset or 0)
            used_quota = max(0, total_scraped - reset_offset)

            pending_count = session.scalar(
                select(func.count(QueueItem.id)).where(
                    QueueItem.requested_by == u.username,
                    QueueItem.status != "Done"
                )
            ) or 0
            total_queue = session.scalar(
                select(func.count(QueueItem.id)).where(QueueItem.requested_by == u.username)
            ) or 0

            result.append({
                "id": u.id,
                "username": u.username,
                "full_name": u.full_name or u.username,
                "is_admin": bool(u.is_admin),
                "scrape_limit": int(u.scrape_limit or 0),
                "used_quota": used_quota,
                "total_scraped": total_scraped,
                "scraped_count_at_reset": reset_offset,
                "is_active": bool(u.is_active),
                "last_login": u.last_login.isoformat() if u.last_login else None,
                "created_at": u.created_at.isoformat() if u.created_at else None,
                "pending_queue": pending_count,
                "total_queue": total_queue,
            })
        return result


def update_user_admin(user_id: int, full_name: str = None, password: str = None, scrape_limit: int = None, is_active: bool = None, is_admin: bool = None, reset_usage: bool = None) -> dict | None:
    """Update user properties from admin dashboard and optionally reset quota counter."""
    with SessionLocal.begin() as session:
        user = session.get(User, user_id)
        if not user:
            return None
        if full_name is not None:
            user.full_name = str(full_name).strip()
        if password and str(password).strip():
            user.password_hash = bcrypt.hashpw(str(password).strip().encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
        if scrape_limit is not None:
            user.scrape_limit = max(0, int(scrape_limit))
            # Automatically reset quota baseline when limit is modified (unless explicitly disabled)
            if reset_usage is not False:
                current_total = session.scalar(
                    select(func.count(TrademarkRecord.id)).where(TrademarkRecord.requested_by == user.username)
                ) or 0
                user.scraped_count_at_reset = current_total
        elif reset_usage is True:
            current_total = session.scalar(
                select(func.count(TrademarkRecord.id)).where(TrademarkRecord.requested_by == user.username)
            ) or 0
            user.scraped_count_at_reset = current_total

        if is_active is not None:
            user.is_active = bool(is_active)
        if is_admin is not None:
            user.is_admin = bool(is_admin)

        session.flush()
        return {
            "id": user.id,
            "username": user.username,
            "full_name": user.full_name,
            "is_admin": bool(user.is_admin),
            "scrape_limit": int(user.scrape_limit or 0),
            "scraped_count_at_reset": int(user.scraped_count_at_reset or 0),
            "is_active": bool(user.is_active)
        }


def reset_user_quota_usage(user_id: int) -> dict | None:
    """Explicitly reset a user's active quota usage counter to 0."""
    with SessionLocal.begin() as session:
        user = session.get(User, user_id)
        if not user:
            return None
        current_total = session.scalar(
            select(func.count(TrademarkRecord.id)).where(TrademarkRecord.requested_by == user.username)
        ) or 0
        user.scraped_count_at_reset = current_total
        session.flush()
        return {
            "id": user.id,
            "username": user.username,
            "used_quota": 0,
            "total_scraped": current_total,
            "scrape_limit": int(user.scrape_limit or 0)
        }


def delete_user_admin(user_id: int) -> bool:
    """Permanently delete a user and their user-scoped data."""
    with SessionLocal.begin() as session:
        user = session.get(User, user_id)
        if not user:
            return False
        username = user.username
        session.query(QueueItem).filter(QueueItem.requested_by == username).delete()
        session.query(TrademarkRecord).filter(TrademarkRecord.requested_by == username).delete()
        session.query(ActivityLog).filter(ActivityLog.username == username).delete()
        session.query(ScraperStatus).filter(ScraperStatus.username == username).delete()
        session.delete(user)
        return True


def get_user_scrape_quota_info(username: str) -> dict:
    """Check a user's scrape quota and remaining usage capacity."""
    if not username:
        return {"used": 0, "limit": 0, "is_unlimited": True, "can_scrape": True, "remaining": 999999, "total_scraped": 0}
    with SessionLocal() as session:
        user = session.scalar(select(User).where(User.username == username))
        if not user:
            return {"used": 0, "limit": 0, "is_unlimited": True, "can_scrape": True, "remaining": 999999, "total_scraped": 0}

        total_scraped = session.scalar(
            select(func.count(TrademarkRecord.id)).where(TrademarkRecord.requested_by == username)
        ) or 0

        reset_offset = int(user.scraped_count_at_reset or 0)
        used = max(0, total_scraped - reset_offset)

        is_admin = bool(user.is_admin)
        limit = int(user.scrape_limit or 0)
        is_unlimited = is_admin or (limit == 0)
        can_scrape = is_unlimited or (used < limit)
        remaining = max(0, limit - used) if not is_unlimited else 999999

        return {
            "used": used,
            "limit": limit,
            "is_unlimited": is_unlimited,
            "can_scrape": can_scrape,
            "remaining": remaining,
            "total_scraped": total_scraped,
            "is_admin": is_admin,
            "is_active": bool(user.is_active)
        }


# ---- Dynamic Gmail OTP Multi-Account Pool & Rotation ----

def _get_env_val_flexible(candidate_keys: list[str]) -> str:
    """Return the first non-empty environment variable matching any candidate key."""
    for key in candidate_keys:
        val = os.getenv(key)
        if val is not None and str(val).strip():
            return str(val).strip().strip("\"' \t\r\n")
        for env_k, env_v in os.environ.items():
            if env_k.strip().upper() == key.strip().upper() and env_v is not None and str(env_v).strip():
                return str(env_v).strip().strip("\"' \t\r\n")
    return ""


def _collect_env_auth_accounts() -> list[dict]:
    """Collect configured Gmail OTP accounts from env (EMAIL, EMAIL_1..15) with non-empty passwords."""
    from backend.config import EMAIL, APP_PASSWORD, MOBILE
    collected = []
    seen = set()

    for idx in [None] + list(range(1, 16)):
        if idx is None:
            em = _get_env_val_flexible(["EMAIL", "GMAIL", "MAIL"]) or (EMAIL or "").strip()
            pw = _get_env_val_flexible(["APP_PASSWORD", "APP_PASSCODE", "PASSCODE", "PASSWORD", "APP_PASS", "PASS"]) or (APP_PASSWORD or "").strip()
            mob = _get_env_val_flexible(["MOBILE", "PHONE"]) or (MOBILE or "").strip()
        else:
            em = _get_env_val_flexible([f"EMAIL_{idx}", f"EMAIL{idx}", f"GMAIL_{idx}", f"GMAIL{idx}", f"MAIL_{idx}"])
            pw = _get_env_val_flexible([
                f"APP_PASSWORD_{idx}", f"APP_PASSWORD{idx}",
                f"APP_PASSCODE_{idx}", f"APP_PASSCODE{idx}",
                f"PASSCODE_{idx}", f"PASSCODE{idx}",
                f"PASSWORD_{idx}", f"PASSWORD{idx}",
                f"APP_PASS_{idx}", f"APP_PASS{idx}",
                f"PASS_{idx}", f"PASS{idx}",
            ])
            mob = _get_env_val_flexible([f"MOBILE_{idx}", f"MOBILE{idx}", f"PHONE_{idx}"])

        clean_e = em.strip().lower()
        clean_p = pw.strip()
        if clean_e and clean_p and clean_e not in seen:
            seen.add(clean_e)
            collected.append({
                "email": em.strip(),
                "app_password": clean_p,
                "mobile": mob.strip(),
            })

    return collected


def get_all_auth_configs() -> list[dict]:
    """Retrieve all Gmail OTP credentials with cooldown status and masked passwords."""
    now = datetime.now(timezone.utc)
    results = []
    try:
        with SessionLocal() as session:
            rows = session.scalars(select(SystemAuthConfig).order_by(SystemAuthConfig.id.asc())).all()
            for r in rows:
                raw_pass = r.app_password or ""
                masked_pass = f"•••• •••• •••• {raw_pass[-4:]}" if len(raw_pass) >= 4 else "••••••••"

                cooldown_sec = 0
                if r.cooldown_until:
                    cd_time = r.cooldown_until if r.cooldown_until.tzinfo else r.cooldown_until.replace(tzinfo=timezone.utc)
                    diff = (cd_time - now).total_seconds()
                    if diff > 0:
                        cooldown_sec = int(diff)

                results.append({
                    "id": r.id,
                    "email": r.email,
                    "mobile": r.mobile or "",
                    "app_password_masked": masked_pass,
                    "is_active": bool(r.is_active),
                    "cooldown_until": r.cooldown_until.isoformat() if r.cooldown_until else None,
                    "cooldown_remaining_sec": cooldown_sec,
                    "last_used": r.last_used.isoformat() if r.last_used else None,
                    "updated_at": r.updated_at.isoformat() if r.updated_at else None,
                    "updated_by": r.updated_by or ""
                })
    except Exception as e:
        print(f"[WARN] Error fetching auth configs: {e}")

    # Fallback to .env representation if database pool is empty
    if not results:
        for acc in _collect_env_auth_accounts():
            raw_pass = acc["app_password"]
            masked_pass = f"•••• •••• •••• {raw_pass[-4:]}" if len(raw_pass) >= 4 else "••••••••"
            results.append({
                "id": 0,
                "email": acc["email"],
                "mobile": acc["mobile"],
                "app_password_masked": masked_pass,
                "is_active": True,
                "cooldown_until": None,
                "cooldown_remaining_sec": 0,
                "last_used": None,
                "updated_at": None,
                "updated_by": "env"
            })

    return results


def get_available_auth_configs() -> list[dict]:
    """
    Retrieve active Gmail credentials sorted for rotation.
    Accounts ready right now (0s cooldown) are prioritized first (sorted by least recently used),
    followed by accounts currently cooling down (sorted by nearest cooldown expiry).
    """
    now = datetime.now(timezone.utc)
    accounts = []
    db_has_any_rows = False

    try:
        with SessionLocal() as session:
            db_has_any_rows = (session.scalar(select(func.count(SystemAuthConfig.id))) or 0) > 0
            rows = session.scalars(
                select(SystemAuthConfig).where(SystemAuthConfig.is_active == True)
            ).all()

            for r in rows:
                if not r.email or not r.app_password:
                    continue
                cooldown_sec = 0
                if r.cooldown_until:
                    cd_time = r.cooldown_until if r.cooldown_until.tzinfo else r.cooldown_until.replace(tzinfo=timezone.utc)
                    diff = (cd_time - now).total_seconds()
                    if diff > 0:
                        cooldown_sec = int(diff)

                last_used_val = r.last_used
                if last_used_val and not last_used_val.tzinfo:
                    last_used_val = last_used_val.replace(tzinfo=timezone.utc)

                accounts.append({
                    "id": r.id,
                    "email": r.email.strip(),
                    "app_password": r.app_password.strip(),
                    "mobile": (r.mobile or "").strip(),
                    "cooldown_remaining_sec": cooldown_sec,
                    "last_used": last_used_val or datetime.min.replace(tzinfo=timezone.utc),
                    "is_custom": True
                })
    except Exception as e:
        print(f"[WARN] Error loading available auth configs: {e}")

    if not accounts and not db_has_any_rows:
        for acc in _collect_env_auth_accounts():
            accounts.append({
                "id": 0,
                "email": acc["email"],
                "app_password": acc["app_password"],
                "mobile": acc["mobile"],
                "cooldown_remaining_sec": 0,
                "last_used": datetime.min.replace(tzinfo=timezone.utc),
                "is_custom": False
            })

    ready_accounts = [a for a in accounts if a["cooldown_remaining_sec"] == 0]
    cooling_accounts = [a for a in accounts if a["cooldown_remaining_sec"] > 0]

    ready_accounts.sort(key=lambda a: a["last_used"])
    cooling_accounts.sort(key=lambda a: a["cooldown_remaining_sec"])

    return ready_accounts + cooling_accounts


def mark_auth_config_cooldown(email: str, cooldown_seconds: int) -> None:
    """Mark an account as cooling down in the database."""
    if not email or cooldown_seconds <= 0:
        return
    now = datetime.now(timezone.utc)
    until = now + timedelta(seconds=cooldown_seconds)
    try:
        with SessionLocal.begin() as session:
            rows = session.scalars(select(SystemAuthConfig).where(SystemAuthConfig.email == email.strip())).all()
            for r in rows:
                r.cooldown_until = until
    except Exception as e:
        print(f"[WARN] Error marking cooldown for {email}: {e}")


def mark_auth_config_used(email: str) -> None:
    """Record that an account was successfully used for authentication."""
    if not email:
        return
    now = datetime.now(timezone.utc)
    try:
        with SessionLocal.begin() as session:
            rows = session.scalars(select(SystemAuthConfig).where(SystemAuthConfig.email == email.strip())).all()
            for r in rows:
                r.last_used = now
                r.cooldown_until = None
    except Exception:
        pass


def add_or_update_auth_config(email: str, app_password: str, mobile: str = "", updated_by: str = "") -> dict:
    """Add a new Gmail OTP account to the pool or update an existing one."""
    clean_email = str(email).strip()
    clean_pass = str(app_password).replace(" ", "").strip()
    clean_mobile = str(mobile).strip()

    with SessionLocal.begin() as session:
        existing = session.scalar(select(SystemAuthConfig).where(SystemAuthConfig.email == clean_email))
        if existing:
            existing.app_password = clean_pass
            if clean_mobile:
                existing.mobile = clean_mobile
            existing.is_active = True
            existing.cooldown_until = None
            existing.updated_at = datetime.now(timezone.utc)
            existing.updated_by = str(updated_by).strip()
            session.flush()
            return {
                "id": existing.id,
                "email": existing.email,
                "mobile": existing.mobile,
                "is_active": existing.is_active,
                "updated_at": existing.updated_at.isoformat(),
                "updated_by": existing.updated_by
            }
        else:
            new_row = SystemAuthConfig(
                email=clean_email,
                app_password=clean_pass,
                mobile=clean_mobile,
                is_active=True,
                cooldown_until=None,
                updated_at=datetime.now(timezone.utc),
                updated_by=str(updated_by).strip()
            )
            session.add(new_row)
            session.flush()
            return {
                "id": new_row.id,
                "email": new_row.email,
                "mobile": new_row.mobile,
                "is_active": new_row.is_active,
                "updated_at": new_row.updated_at.isoformat(),
                "updated_by": new_row.updated_by
            }


def delete_auth_config(config_id: int) -> bool:
    """Remove a Gmail account from the authentication pool."""
    with SessionLocal.begin() as session:
        row = session.get(SystemAuthConfig, config_id)
        if not row:
            return False
        session.delete(row)
        return True


def toggle_auth_config(config_id: int, is_active: bool) -> bool:
    """Enable or disable an account in the authentication pool."""
    with SessionLocal.begin() as session:
        row = session.get(SystemAuthConfig, config_id)
        if not row:
            return False
        row.is_active = is_active
        row.updated_at = datetime.now(timezone.utc)
        return True


def get_active_auth_config() -> dict:
    """Compatibility wrapper: Retrieve the top available Gmail credentials."""
    configs = get_available_auth_configs()
    if configs:
        primary = configs[0]
        return {
            "email": primary["email"],
            "app_password": primary["app_password"],
            "mobile": primary.get("mobile", ""),
            "is_custom": primary.get("is_custom", True),
            "updated_at": None,
            "updated_by": ""
        }
    from backend.config import EMAIL, APP_PASSWORD, MOBILE
    return {
        "email": EMAIL,
        "app_password": APP_PASSWORD,
        "mobile": MOBILE or "",
        "is_custom": False,
        "updated_at": None,
        "updated_by": "env"
    }


def set_active_auth_config(email: str, app_password: str, mobile: str = "", updated_by: str = "") -> dict:
    """Compatibility wrapper: Add or update account and make it active."""
    return add_or_update_auth_config(email=email, app_password=app_password, mobile=mobile, updated_by=updated_by)


def get_system_stats_admin() -> dict:
    """Summary statistics for admin dashboard."""
    with SessionLocal() as session:
        total_users = session.scalar(select(func.count(User.id))) or 0
        active_users = session.scalar(select(func.count(User.id)).where(User.is_active == True)) or 0
        total_scraped = session.scalar(select(func.count(TrademarkRecord.id))) or 0
        total_queued = session.scalar(select(func.count(QueueItem.id))) or 0
        
        all_cfgs = get_all_auth_configs()
        active_cfgs = [c for c in all_cfgs if c.get("is_active")]
        otp_email = f"{len(active_cfgs)} Accounts in Pool ({active_cfgs[0]['email'] if active_cfgs else 'None'})"

        return {
            "total_users": total_users,
            "active_users": active_users,
            "total_scraped": total_scraped,
            "total_queued": total_queued,
            "otp_email": otp_email,
            "auth_source": f"{len(active_cfgs)} Active Gmail Accounts (Pool)"
        }


# ---- Shared IP India Portal Session Store (Syncs Dashboard UI & API) ----

def get_shared_portal_session(max_age_seconds: float, session_key: str = "active") -> dict | None:
    """Retrieve the shared active IP India portal session from PostgreSQL if not expired."""
    try:
        with SessionLocal() as session:
            row = session.get(PortalSession, session_key)
            if not row or not row.cookies:
                return None
            saved_at = float(row.saved_at or 0.0)
            if saved_at <= 0 or (time.time() - saved_at) >= max_age_seconds:
                return None
            return {
                "cookies": dict(row.cookies),
                "user_agent": row.user_agent or "",
                "account_email": row.account_email or "",
                "email": row.account_email or "",
                "antiforgery_token": row.antiforgery_token or "",
                "public_key": row.public_key or "",
                "saved_at": saved_at,
                "created_at": saved_at,
                "activated_at": float(row.activated_at or saved_at),
            }
    except Exception as e:
        print(f"[WARN] Error reading shared portal session: {e}")
        return None


def save_shared_portal_session(cookies_data: dict, session_key: str = "active") -> None:
    """Persist active IP India portal cookies & metadata to PostgreSQL for both Dashboard and API."""
    cookies = cookies_data.get("cookies") or {}
    if not cookies:
        return
    saved_at = float(cookies_data.get("saved_at") or cookies_data.get("created_at") or time.time())
    activated_at = float(cookies_data.get("activated_at") or time.time())
    user_agent = str(cookies_data.get("user_agent") or "")[:512]
    account_email = str(cookies_data.get("account_email") or cookies_data.get("email") or "")[:128]
    antiforgery_token = cookies_data.get("antiforgery_token") or None
    public_key = cookies_data.get("public_key") or None
    try:
        with SessionLocal.begin() as session:
            row = session.get(PortalSession, session_key)
            if row:
                row.cookies = cookies
                row.user_agent = user_agent
                row.account_email = account_email
                row.antiforgery_token = antiforgery_token
                row.public_key = public_key
                row.saved_at = saved_at
                row.activated_at = activated_at
                row.updated_at = datetime.now(timezone.utc)
            else:
                session.add(PortalSession(
                    session_key=session_key,
                    cookies=cookies,
                    user_agent=user_agent,
                    account_email=account_email,
                    antiforgery_token=antiforgery_token,
                    public_key=public_key,
                    saved_at=saved_at,
                    activated_at=activated_at,
                    updated_at=datetime.now(timezone.utc),
                ))
        print(f"[INFO] [SharedSession] Saved active IP India session ('{account_email or 'unknown'}') to PostgreSQL.")
    except Exception as e:
        print(f"[WARN] Error saving shared portal session: {e}")


def clear_shared_portal_session(force: bool = False, min_guard_seconds: float = 25.0, session_key: str = "active") -> bool:
    """Clear shared active portal session unless it was freshly activated within min_guard_seconds."""
    try:
        with SessionLocal.begin() as session:
            row = session.get(PortalSession, session_key)
            if not row:
                return True
            activated_at = float(row.activated_at or row.saved_at or 0.0)
            if not force and activated_at > 0 and (time.time() - activated_at) < min_guard_seconds:
                return False
            session.delete(row)
            return True
    except Exception as e:
        print(f"[WARN] Error clearing shared portal session: {e}")
        return True
