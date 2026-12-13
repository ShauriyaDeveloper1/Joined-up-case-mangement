"""
Synthetic demo data seeder for OneStory Case Management Backend.
Includes the full sample case for Aarav and exports backend/sample_data/aarav_case.json.
Run: python seed.py
"""
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import select

from app.core.security import hash_password
from app.database.connection import Base, SessionLocal, engine
from app.database.models.case import Case, CaseOwner, CasePriority, CaseStatus, CaseTimeline
from app.database.models.consent import (
    AccessAuditLog,
    ConsentHistory,
    ConsentPermission,
    ConsentRecord,
    ConsentScope,
    ConsentStatus,
)
from app.database.models.handoff import Appointment, AppointmentStatus, Handoff, HandoffStatus
from app.database.models.story import SummaryDocument, SummaryStatus, Transcript
from app.database.models.swarm import (
    Swarm,
    SwarmActivity,
    SwarmMember,
    SwarmStatus,
    SwarmTask,
    SwarmTaskStatus,
)
from app.database.models.user import Department, Staff, Student, SupportTeam, User, UserRole
from app.database.models.workflow import Notification, ProgressEvent, ProgressStage
from app.services.routing_service import routing_service


def seed() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        departments_data = [
            ("Counselling", "COUN", "Student wellbeing and counselling services", "counselling@onestory.edu"),
            ("Financial Aid", "FINA", "Emergency bursaries and tuition support", "finaid@onestory.edu"),
            ("Accommodation Services", "ACCOM", "University housing and emergency placement", "housing@onestory.edu"),
            ("Academic Advising", "ACAD", "Course extensions and academic adjustments", "advising@onestory.edu"),
        ]
        depts = {}
        for name, code, desc, email in departments_data:
            dept = db.scalar(select(Department).where(Department.code == code))
            if not dept:
                dept = Department(name=name, code=code, description=desc, contact_email=email)
                db.add(dept)
                db.flush()
            depts[code] = dept

        demo_users = [
            ("maya.student@onestory.edu", "DemoPass123!", "Maya Lin", UserRole.STUDENT, None, "STU-2026-001"),
            ("aarav.student@onestory.edu", "DemoPass123!", "Aarav Sharma", UserRole.STUDENT, None, "STU-2026-002"),
            ("olivia.owner@onestory.edu", "DemoPass123!", "Olivia Vance", UserRole.CASE_OWNER, None, "STF-OWN-001"),
            ("rita.referrer@onestory.edu", "DemoPass123!", "Rita Patel", UserRole.REFERRER, depts["ACAD"].id, "STF-REF-001"),
            ("coun.lead@onestory.edu", "DemoPass123!", "Dr. Marcus Cole", UserRole.SUPPORT_TEAM, depts["COUN"].id, "STF-COUN-001"),
            ("finaid.lead@onestory.edu", "DemoPass123!", "Priya Sharma", UserRole.SUPPORT_TEAM, depts["FINA"].id, "STF-FINA-001"),
            ("housing.lead@onestory.edu", "DemoPass123!", "Liam O'Connor", UserRole.SUPPORT_TEAM, depts["ACCOM"].id, "STF-ACCOM-001"),
        ]

        users = {}
        for email, pwd, full_name, role, dept_id, profile_num in demo_users:
            user = db.scalar(select(User).where(User.email == email))
            if not user:
                user = User(
                    email=email,
                    password_hash=hash_password(pwd),
                    full_name=full_name,
                    role=role,
                )
                db.add(user)
                db.flush()
                if role == UserRole.STUDENT:
                    db.add(Student(user_id=user.id, student_number=profile_num, program="BSc Computer Science", year_of_study=2))
                else:
                    db.add(Staff(user_id=user.id, department_id=dept_id, staff_number=profile_num, title=role.replace("_", " ").title()))
            users[email] = user

        for code, team_name in [
            ("COUN", "Wellbeing Triage Team"),
            ("FINA", "Emergency Aid Team"),
            ("ACCOM", "Housing Placement Team"),
        ]:
            dept = depts[code]
            existing_team = db.scalar(
                select(SupportTeam).where(SupportTeam.department_id == dept.id, SupportTeam.name == team_name)
            )
            if not existing_team:
                db.add(SupportTeam(department_id=dept.id, name=team_name))

        db.flush()

        # Seed complete sample case for Aarav
        aarav = users["aarav.student@onestory.edu"]
        owner = users["olivia.owner@onestory.edu"]
        coun_user = users["coun.lead@onestory.edu"]
        fina_user = users["finaid.lead@onestory.edu"]
        accom_user = users["housing.lead@onestory.edu"]

        sample_case = db.scalar(select(Case).where(Case.case_number == "OS-2026-AARAV1"))
        if not sample_case:
            now = datetime.now(timezone.utc)
            sample_case = Case(
                case_number="OS-2026-AARAV1",
                student_id=aarav.id,
                primary_owner_id=owner.id,
                created_by_id=aarav.id,
                title="Housing, financial, and wellbeing support",
                description=(
                    "Lost part-time campus job, falling behind on rent and coursework, "
                    "and experiencing high anxiety."
                ),
                category="complex",
                priority=CasePriority.HIGH,
                status=CaseStatus.IN_PROGRESS,
                current_stage=ProgressStage.SWARM_ACTIVE,
            )
            db.add(sample_case)
            db.flush()

            db.add(
                CaseOwner(
                    case_id=sample_case.id,
                    owner_id=owner.id,
                    assigned_by_id=aarav.id,
                    reason="Initial primary case owner assignment",
                    is_current=True,
                )
            )

            transcript = Transcript(
                case_id=sample_case.id,
                video_id=None,
                source_type="text",
                provider="direct-text-input",
                content=(
                    "Last month my part-time job ended and I cannot afford rent for my dorm housing. "
                    "I am overwhelmed with anxiety, cannot sleep, and I am falling behind on coursework deadlines. "
                    "I need emergency financial aid, counselling support, and temporary accommodation help."
                ),
                language="en",
            )
            db.add(transcript)
            db.flush()

            summary = SummaryDocument(
                case_id=sample_case.id,
                transcript_id=transcript.id,
                provider="mock-extractive-summarizer-v1",
                what_happened="Student lost part-time employment last month and is facing rent arrears.",
                what_student_needs="Emergency financial aid, counselling support, and temporary accommodation assistance.",
                what_student_struggles_with="Anxiety, poor sleep, and falling behind on coursework deadlines.",
                status=SummaryStatus.APPROVED,
                student_feedback="Approved by Aarav for sharing with selected teams.",
                approved_at=now,
            )
            db.add(summary)
            db.flush()

            consent = ConsentRecord(
                case_id=sample_case.id,
                student_id=aarav.id,
                status=ConsentStatus.ACTIVE,
                notes="Aarav consented to share summary and appointments with 3 support teams.",
            )
            db.add(consent)
            db.flush()

            for code in ("COUN", "FINA", "ACCOM"):
                for scope in (
                    ConsentScope.CASE_OVERVIEW,
                    ConsentScope.SUMMARY,
                    ConsentScope.APPOINTMENTS,
                    ConsentScope.SWARM,
                ):
                    db.add(
                        ConsentPermission(
                            consent_id=consent.id,
                            department_id=depts[code].id,
                            scope=scope,
                            is_granted=True,
                        )
                    )
                db.add(
                    ConsentHistory(
                        consent_id=consent.id,
                        case_id=sample_case.id,
                        actor_id=aarav.id,
                        department_id=depts[code].id,
                        scope="summary,appointments,swarm",
                        action="granted",
                    )
                )

            # Warm handoffs & appointments across 3 departments
            for idx, (code, reason, status_val, staff_user) in enumerate(
                [
                    ("COUN", "Wellbeing & anxiety intake", HandoffStatus.ACCEPTED, coun_user),
                    ("FINA", "Emergency rent bursary assessment", HandoffStatus.PENDING_ACCEPTANCE, fina_user),
                    ("ACCOM", "Temporary dorm housing review", HandoffStatus.ACCEPTED, accom_user),
                ],
                start=1,
            ):
                appt = Appointment(
                    case_id=sample_case.id,
                    department_id=depts[code].id,
                    slot_start=now + timedelta(days=idx, hours=2),
                    slot_end=now + timedelta(days=idx, hours=3),
                    location_or_link=f"Student Hub Room {100 + idx} / Video Link",
                    status=AppointmentStatus.CONFIRMED,
                    student_confirmed_at=now,
                )
                db.add(appt)
                db.flush()
                db.add(
                    Handoff(
                        case_id=sample_case.id,
                        initiated_by_id=owner.id,
                        receiving_department_id=depts[code].id,
                        appointment_id=appt.id,
                        reason=reason,
                        shared_summary_snapshot=summary.what_student_needs,
                        status=status_val,
                        student_confirmed=True,
                        accepted_by_id=staff_user.id if status_val == HandoffStatus.ACCEPTED else None,
                        accepted_at=now if status_val == HandoffStatus.ACCEPTED else None,
                        deadline_at=now + timedelta(hours=48),
                    )
                )

            # Swarm Room
            swarm = Swarm(
                case_id=sample_case.id,
                created_by_id=owner.id,
                title="Aarav Coordinated Support Swarm",
                status=SwarmStatus.ACTIVE,
            )
            db.add(swarm)
            db.flush()

            for code, staff_user in [("COUN", coun_user), ("FINA", fina_user), ("ACCOM", accom_user)]:
                db.add(
                    SwarmMember(
                        swarm_id=swarm.id,
                        user_id=staff_user.id,
                        department_id=depts[code].id,
                        role="department_rep",
                    )
                )

            for title, assignee, code, t_status, days_due in [
                ("Complete wellbeing intake call", coun_user, "COUN", SwarmTaskStatus.COMPLETED, 1),
                ("Review emergency bursary eligibility", fina_user, "FINA", SwarmTaskStatus.IN_PROGRESS, 2),
                ("Confirm temporary housing extension", accom_user, "ACCOM", SwarmTaskStatus.PENDING, 3),
            ]:
                db.add(
                    SwarmTask(
                        swarm_id=swarm.id,
                        title=title,
                        assigned_to_id=assignee.id,
                        department_id=depts[code].id,
                        status=t_status,
                        deadline_at=now + timedelta(days=days_due),
                        completed_at=now if t_status == SwarmTaskStatus.COMPLETED else None,
                    )
                )

            db.add(
                SwarmActivity(
                    swarm_id=swarm.id,
                    actor_id=owner.id,
                    action="swarm_created",
                    details="Swarm created across Counselling, Financial Aid, and Accommodation Services.",
                )
            )

            for stage, desc in [
                (ProgressStage.CASE_OPENED, "Case OS-2026-AARAV1 opened and assigned to Olivia Vance."),
                (ProgressStage.STORY_SUBMITTED, "Aarav submitted his story."),
                (ProgressStage.SUMMARY_APPROVED, "Aarav reviewed and approved the structured summary."),
                (ProgressStage.CONSENT_CONFIRMED, "Consent granted for Counselling, Financial Aid, and Accommodation."),
                (ProgressStage.HANDOFF_INITIATED, "Warm handoffs initiated to 3 support teams."),
                (ProgressStage.HANDOFF_ACCEPTED, "Counselling and Accommodation accepted handoffs."),
                (ProgressStage.SWARM_ACTIVE, "Multi-team Case Swarm activated."),
            ]:
                db.add(ProgressEvent(case_id=sample_case.id, stage=stage, description=desc, is_student_visible=True))

            db.add(
                CaseTimeline(
                    case_id=sample_case.id,
                    actor_id=owner.id,
                    event_type="case_created",
                    summary="Sample case OS-2026-AARAV1 initialized for Aarav.",
                    is_internal=False,
                )
            )
            db.add(
                AccessAuditLog(
                    case_id=sample_case.id,
                    user_id=coun_user.id,
                    user_role=UserRole.SUPPORT_TEAM,
                    department_id=depts["COUN"].id,
                    resource_type="summary_document",
                    resource_id=summary.id,
                    action="read",
                    granted=True,
                    reason="Consent granted for Counselling summary scope",
                )
            )
            db.add(
                Notification(
                    user_id=aarav.id,
                    case_id=sample_case.id,
                    event_type="swarm_created",
                    title="Your Support Team Swarm is Active",
                    message="Counselling, Financial Aid, and Accommodation Services are coordinating on your case.",
                )
            )

        db.commit()

        # Export shared JSON file for Aarav's sample case
        routing = routing_service.recommend_teams(db, sample_case)
        export_dir = Path("sample_data")
        export_dir.mkdir(parents=True, exist_ok=True)
        aarav_payload = {
            "case": {
                "id": sample_case.id,
                "case_number": sample_case.case_number,
                "title": sample_case.title,
                "priority": sample_case.priority,
                "status": sample_case.status,
                "current_stage": sample_case.current_stage,
                "student": {"id": aarav.id, "name": aarav.full_name, "email": aarav.email},
                "primary_owner": {"id": owner.id, "name": owner.full_name, "email": owner.email},
            },
            "routing_recommendation": routing.model_dump(),
            "demo_credentials": [
                {"role": "student (Aarav)", "email": "aarav.student@onestory.edu", "password": "DemoPass123!"},
                {"role": "student (Maya)", "email": "maya.student@onestory.edu", "password": "DemoPass123!"},
                {"role": "case_owner", "email": "olivia.owner@onestory.edu", "password": "DemoPass123!"},
                {"role": "referrer", "email": "rita.referrer@onestory.edu", "password": "DemoPass123!"},
                {"role": "support_team (COUN)", "email": "coun.lead@onestory.edu", "password": "DemoPass123!"},
                {"role": "support_team (FINA)", "email": "finaid.lead@onestory.edu", "password": "DemoPass123!"},
                {"role": "support_team (ACCOM)", "email": "housing.lead@onestory.edu", "password": "DemoPass123!"},
            ],
        }
        (export_dir / "aarav_case.json").write_text(json.dumps(aarav_payload, indent=2), encoding="utf-8")
        print("OneStory synthetic demo data + Aarav sample case seeded and exported to sample_data/aarav_case.json.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
