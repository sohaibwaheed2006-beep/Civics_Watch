"""Fill an empty local database with example accounts and reports.

Run through ``run-local.bat``, which points the app at ``.local/civicwatch.db``.
Refuses to touch anything but SQLite. The hospital accounts are added when they
are missing; the rest only when there are no reports yet.
"""

from __future__ import annotations

import random
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from sqlalchemy import func, select  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

import app.db.registry  # noqa: E402,F401  (loads every model)
from app.core.config import get_settings  # noqa: E402
from app.core.enums import (  # noqa: E402
    NotificationType,
    ReportCategory,
    ReportPriority,
    ReportStatus,
    UserRole,
)
from app.core.security import hash_password  # noqa: E402
from app.db.session import get_session_factory  # noqa: E402
from app.models.assignment import Assignment  # noqa: E402
from app.models.department import Department  # noqa: E402
from app.models.emergency import Hospital  # noqa: E402
from app.models.notification import Notification  # noqa: E402
from app.models.report import Report  # noqa: E402
from app.models.report_photo import ReportPhoto  # noqa: E402
from app.models.review import Review  # noqa: E402
from app.models.status_history import StatusHistory  # noqa: E402
from app.models.user import User  # noqa: E402
from app.models.vote import Vote  # noqa: E402
from app.services.accounts.demo_access import DEMO_PASSWORD as PASSWORD  # noqa: E402
from app.services.reports.image_storage_service import generate_storage_key, get_storage  # noqa: E402

PHOTOS = Path(__file__).parent / "photos"
NOW = datetime.now(UTC)
LAHORE = (31.5204, 74.3587)

S, C, P = ReportStatus, ReportCategory, ReportPriority
DEPARTMENT_FOR = {
    C.STREETLIGHT: "Electrical",
    C.WATER_LEAK: "Plumbing",
    C.DRAINAGE: "Plumbing",
}
PATH_TO = {
    S.SUBMITTED: [],
    S.UNDER_REVIEW: [S.UNDER_REVIEW],
    S.ASSIGNED: [S.UNDER_REVIEW, S.ASSIGNED],
    S.IN_PROGRESS: [S.UNDER_REVIEW, S.ASSIGNED, S.IN_PROGRESS],
    S.RESOLVED: [S.UNDER_REVIEW, S.ASSIGNED, S.IN_PROGRESS, S.RESOLVED],
    S.REJECTED: [S.UNDER_REVIEW, S.REJECTED],
    S.REOPENED: [S.UNDER_REVIEW, S.ASSIGNED, S.IN_PROGRESS, S.RESOLVED, S.REOPENED],
}

# title, description, category, status, priority, place, hours old, photo, owner
CURRENT = [
    ("Deep pothole outside the bakery", "Cars swerve into the other lane to miss it. It fills with water when it rains, so you cannot see how deep it is.", C.ROAD_DAMAGE, S.IN_PROGRESS, P.HIGH, "Main Boulevard, Gulberg III", 26, "pothole", 0),
    ("Water leaking from a pipe joint", "The joint drips all day and the ground below it never dries. It got worse this week.", C.WATER_LEAK, S.SUBMITTED, P.URGENT, "Canal Bank Road, near the footbridge", 2, "water_leak", 1),
    ("Storm drain blocked with leaves", "Water runs over the drain instead of into it. The corner floods after ten minutes of rain.", C.DRAINAGE, S.UNDER_REVIEW, P.HIGH, "Zahoor Elahi Road", 7, "drainage", 2),
    ("Streetlight out by the school", "The whole corner is dark from sunset. Children walk home here after evening classes.", C.STREETLIGHT, S.ASSIGNED, P.HIGH, "School Lane, Model Town", 20, "streetlights_dark", 0),
    ("Bags piling up behind the market", "Collection was missed twice. Dogs are pulling the bags apart.", C.GARBAGE, S.ASSIGNED, P.MEDIUM, "Liberty Market, back entrance", 96, "bags", 1),
    ("Bench wrecked by flood water", "The canal came over the bank and pushed branches and wire through the bench. Nobody can sit there now.", C.PUBLIC_PROPERTY, S.SUBMITTED, P.LOW, "Canal Bank Road, near Thokar", 5, "bench", 0),
    ("Tree down across the sidewalk", "It fell in last night's wind. People have to step into the road to get around it.", C.OTHER, S.SUBMITTED, P.HIGH, "Jail Road", 9, "tree", 3),
    ("Manhole cover missing", "Someone has put a branch in it as a warning, but you cannot see it at night.", C.ROAD_DAMAGE, S.UNDER_REVIEW, P.URGENT, "Ferozepur Road service lane", 11, None, 2),
    ("Flickering light at the crossing", "It goes off for a minute at a time, right over the crossing.", C.STREETLIGHT, S.IN_PROGRESS, P.MEDIUM, "Kalma Chowk", 30, "streetlight", 3),
    ("Patch on the road has sunk again", "This was filled two weeks ago and the hole is back, a bit bigger than before.", C.ROAD_DAMAGE, S.REOPENED, P.HIGH, "Garden Town, Block B", 340, "sunken_patch", 0),
    ("Bins overflowing at the bus stop", "No space left and wrappers are blowing into the road.", C.GARBAGE, S.RESOLVED, P.MEDIUM, "MM Alam Road", 120, "bins", 0),
    ("Pipe burst where they were digging", "Water is shooting out of the joint and filling the trench. The taps on our street barely run.", C.WATER_LEAK, S.IN_PROGRESS, P.HIGH, "Faisal Town, Block A", 60, "burst_pipe", 1),
    ("Advert board on private land", "The board outside the shop is ugly.", C.OTHER, S.REJECTED, P.LOW, "Mall Road", 200, None, 2),
    ("Boards missing on the footbridge", "Several boards are gone and the handrail moves when you hold it.", C.PUBLIC_PROPERTY, S.ASSIGNED, P.HIGH, "Jallo Park, lake path", 40, "footbridge", 3),
    ("Box open with wires hanging out", "The door has come off and the wires are at a height children can reach.", C.STREETLIGHT, S.UNDER_REVIEW, P.URGENT, "Davis Road, by the bus stop", 14, "open_wires", 0),
]

PAST = [
    ("Pothole at the bus stop", C.ROAD_DAMAGE), ("Cracked road near the clinic", C.ROAD_DAMAGE),
    ("Two streetlights out", C.STREETLIGHT), ("Light on all day", C.STREETLIGHT), ("Exposed wire on a pole", C.STREETLIGHT),
    ("Burst pipe at the corner", C.WATER_LEAK), ("Leaking valve cover", C.WATER_LEAK), ("Drain backing up", C.DRAINAGE),
    ("Drain grate missing", C.DRAINAGE), ("Rubble dumped on the verge", C.GARBAGE), ("Missed collection", C.GARBAGE),
    ("Broken swing in the park", C.PUBLIC_PROPERTY), ("Bus shelter glass smashed", C.PUBLIC_PROPERTY),
    ("Fallen branch on the path", C.OTHER),
]
PLACES = [
    "Shadman Market", "Wapda Town", "Johar Town, Block G", "Allama Iqbal Town", "Samanabad", "Cantt Station Road",
    "Davis Road", "Model Town Link Road", "Gulberg II", "Township, Sector A2", "Iqbal Avenue", "Queens Road",
]
FIXES = [
    "Cleared and made safe. Checked again the next morning.",
    "Replaced the damaged part and tested it.",
    "Repair finished. The surface needs a day before heavy traffic.",
    "Fixed on the first visit.",
]
MESSAGES = {
    S.ASSIGNED: (NotificationType.ASSIGNMENT, "Your report has been assigned", "A worker has been assigned to your report #{id}."),
    S.IN_PROGRESS: (NotificationType.STATUS_CHANGED, "Report status updated", 'Work has started on report #{id}, "{title}".'),
    S.RESOLVED: (NotificationType.RESOLVED, "Your report has been resolved", 'Report #{id}, "{title}", is marked as fixed. If it is not, open the report and tell us.'),
}

# Two hospitals near the demo location, so a call can be passed from one to the other.
HOSPITAL_STAFF = [
    ("Dr. Kamran Yousaf", "hospital@example.com", "osm:node/5254181765"),
    ("Dr. Faisal Qureshi", "hospital2@example.com", "osm:way/1564503959"),
]


def add_hospital_staff(db: Session) -> None:
    for name, email, source_ref in HOSPITAL_STAFF:
        if db.scalar(select(User.id).where(User.email == email)):
            continue
        hospital_id = db.scalar(select(Hospital.id).where(Hospital.source_ref == source_ref))
        db.add(User(
            full_name=name, email=email, role=UserRole.WORKER, is_active=True, is_verified=True,
            password_hash=hash_password(PASSWORD), phone="+92 300 0000000", hospital_id=hospital_id,
        ))
        print(f"Added hospital account {email}")


def main() -> None:
    settings = get_settings()
    if not settings.is_sqlite:
        sys.exit("Refusing to add example data: DATABASE_URL is not a local SQLite file.")

    rng = random.Random(7)
    with get_session_factory().begin() as db:
        add_hospital_staff(db)
        if db.scalar(select(func.count(Report.id))):
            print("Example data is already there.")
            return

        def person(name: str, email: str, role: UserRole) -> User:
            user = User(
                full_name=name, email=email, role=role, is_active=True, is_verified=True,
                password_hash=password_hash, phone="+92 300 0000000",
            )
            db.add(user)
            return user

        password_hash = hash_password(PASSWORD)
        citizens = [
            person("Ahmed Khan", "citizen@example.com", UserRole.CITIZEN),
            person("Hamza Malik", "hamza@example.com", UserRole.CITIZEN),
            person("Salman Iqbal", "salman@example.com", UserRole.CITIZEN),
            person("Usman Tariq", "usman@example.com", UserRole.CITIZEN),
        ]
        admin = person("Nadeem Hussain", "admin@example.com", UserRole.ADMIN)
        db.flush()

        departments = {d.name: d for d in db.scalars(select(Department))}
        workers: dict[int, list[User]] = {}
        for worker in db.scalars(select(User).where(User.role == UserRole.WORKER).order_by(User.id)):
            workers.setdefault(worker.department_id, []).append(worker)
        storage = get_storage(settings)

        def photo(report: Report, name: str, at: datetime) -> None:
            data = (PHOTOS / f"{name}.jpg").read_bytes()
            key = generate_storage_key(report_id=report.id, extension="jpg")
            storage.save(key, data)
            db.add(ReportPhoto(
                report_id=report.id, storage_key=key, original_filename=f"{name}.jpg",
                content_type="image/jpeg", file_size=len(data), created_at=at, updated_at=at,
            ))

        def add(title, description, category, status, priority, place, hours, picture, owner, took=None, worker=None):
            created = NOW - timedelta(hours=hours)
            department = departments[DEPARTMENT_FOR.get(category, "General Works")]
            steps = PATH_TO[status]
            assigned = S.ASSIGNED in steps
            if assigned and worker is None:
                crew = workers[department.id]
                # The demo worker account gets the General Works jobs.
                worker = next((w for w in crew if w.email == "worker@example.com"), rng.choice(crew))
            spread = took if took is not None else hours * 0.85
            report = Report(
                title=title, description=description, category=category, status=status, priority=priority,
                latitude=LAHORE[0] + rng.uniform(-0.045, 0.045), longitude=LAHORE[1] + rng.uniform(-0.05, 0.05),
                location_text=f"{place}, Lahore", citizen_id=citizens[owner].id,
                department_id=department.id if steps else None,
                assigned_worker_id=worker.id if assigned else None,
                deadline_at=created + timedelta(hours=department.default_sla_hours) if steps else None,
                created_at=created, updated_at=created,
            )
            db.add(report)
            db.flush()
            db.add(StatusHistory(report_id=report.id, new_status=S.SUBMITTED, changed_by_id=report.citizen_id, created_at=created))
            db.add(Notification(
                user_id=report.citizen_id, report_id=report.id, notification_type=NotificationType.REPORT_SUBMITTED,
                title="Report submitted", message=f"Your report #{report.id} has been received.",
                created_at=created, is_read=hours > 12, read_at=created if hours > 12 else None,
            ))

            old = S.SUBMITTED
            for i, step in enumerate(steps, start=1):
                at = created + timedelta(hours=spread * i / len(steps))
                actor = worker if step in (S.IN_PROGRESS, S.RESOLVED) else admin
                note = None
                if step == S.RESOLVED:
                    note = rng.choice(FIXES)
                    report.resolved_at = at
                elif step == S.REJECTED:
                    note = "This is on private land, so the city cannot remove it."
                elif step == S.REOPENED:
                    actor, note = citizens[owner], "The patch did not hold."
                    report.resolved_at = None
                db.add(StatusHistory(report_id=report.id, old_status=old, new_status=step, changed_by_id=actor.id, note=note, created_at=at))
                if step == S.ASSIGNED:
                    db.add(Assignment(
                        report_id=report.id, worker_id=worker.id, assigned_by_id=admin.id, department_id=department.id,
                        assigned_at=at, active=status in (S.ASSIGNED, S.IN_PROGRESS),
                    ))
                    db.add(Notification(
                        user_id=worker.id, report_id=report.id, notification_type=NotificationType.ASSIGNMENT,
                        title="You have a new job", message=f'Report #{report.id}, "{title}", is now yours.',
                        created_at=at, is_read=NOW - at > timedelta(hours=30),
                    ))
                if step in MESSAGES:
                    kind, heading, text = MESSAGES[step]
                    db.add(Notification(
                        user_id=report.citizen_id, report_id=report.id, notification_type=kind, title=heading,
                        message=text.format(id=report.id, title=title), created_at=at, is_read=NOW - at > timedelta(hours=24),
                    ))
                report.updated_at = at
                old = step
            if picture:
                photo(report, picture, created)
            return report

        for row in CURRENT:
            report = add(*row)
            for voter in rng.sample([c for c in citizens if c.id != report.citizen_id], rng.randint(0, 3)):
                db.add(Vote(report_id=report.id, user_id=voter.id))

        for i in range(58):
            title, category = PAST[i % len(PAST)]
            department = departments[DEPARTMENT_FOR.get(category, "General Works")]
            took = department.default_sla_hours * rng.choice([0.2, 0.35, 0.5, 0.6, 0.75, 0.9, 1.3])
            hours = took + rng.uniform(8, 24 * 82)
            worker = rng.choice(workers[department.id])
            report = add(
                title, f"{title}. Reported by several people on this street.", category, S.RESOLVED,
                rng.choice([P.LOW, P.MEDIUM, P.MEDIUM, P.HIGH]), rng.choice(PLACES), hours, None,
                rng.randrange(4), took=took, worker=worker,
            )
            if rng.random() < 0.7:
                db.add(Review(
                    report_id=report.id, worker_id=worker.id, citizen_id=report.citizen_id,
                    rating=rng.choice([3, 4, 4, 5, 5]),
                ))

    print(f"Example data added. Sign in with citizen@, worker@, hospital@ or admin@example.com and {PASSWORD}")


if __name__ == "__main__":
    main()
