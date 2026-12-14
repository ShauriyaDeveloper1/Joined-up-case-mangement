"""
Synthetic demo data seeder for OneStory Case Management Backend.
Run: python seed.py
"""
from sqlalchemy import select

from app.core.security import hash_password
from app.database.connection import Base, SessionLocal, engine
from app.database.models.user import Department, Staff, Student, SupportTeam, User, UserRole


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

        db.commit()
        print("OneStory synthetic demo data seeded successfully.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
