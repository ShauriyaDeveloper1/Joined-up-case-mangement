"""
Rich demo data for the OneStory frontend.

Creates two realistic cases for the seeded student (Maya Lin) by driving the real
REST API, so every screen in the React client has something to show:

  Case A - coursework overwhelm: story, approved summary, consent, timeline notes,
           an accepted warm handoff, an active 3-team swarm with tasks, progress
           events and an unresolved crisis flag.
  Case B - emergency housing: story submitted, summary generated but still
           awaiting the student's approval (shows the review gate).

Idempotent: re-running the script is safe.

Run:  python seed.py && python seed_demo_case.py
      (seed.py creates departments + demo accounts; seed_demo_case.py drives the
      real REST API to build two rich demo cases. The backend does not even need
      to be running.) && python seed_demo_case.py
      (the backend does not even need to be running)
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.main import app

DEMO_STUDENT = "maya.student@onestory.edu"
DEMO_OWNER = "olivia.owner@onestory.edu"
DEMO_REFERRER = "rita.referrer@onestory.edu"
PASSWORD = "DemoPass123!"


class Session:
    """Thin wrapper that keeps the bearer token for one demo user."""

    def __init__(self, email: str):
        self.email = email
        self.client = TestClient(app)
        r = self.client.post("/auth/login", json={"email": email, "password": PASSWORD})
        r.raise_for_status()
        self.token = r.json()["access_token"]
        self.client.headers["Authorization"] = f"Bearer {self.token}"
        me = self.client.get("/auth/me")
        me.raise_for_status()
        self.user = me.json()

    def get(self, path, **kw):
        return self.client.get(path, **kw)

    def post(self, path, **kw):
        return self.client.post(path, **kw)

    def patch(self, path, **kw):
        return self.client.patch(path, **kw)

    def ok(self, response, context: str):
        if response.status_code >= 400:
            raise RuntimeError(f"{context}: HTTP {response.status_code} {response.text[:400]}")
        return response.json()


def departments(client: Session) -> dict:
    data = client.ok(client.get("/departments"), "list departments")
    return {d["code"]: d for d in data}


def seed_case_a(student: Session, owner: Session, referrer: Session, depts: dict) -> str | None:
    existing = student.ok(student.get("/cases"), "list cases")["items"]
    if any(c["title"].startswith("Coursework overload") for c in existing):
        return None

    # 1. Referrer opens the case (student consent confirmed at referral time)
    case = referrer.ok(
        referrer.post(
            "/cases",
            json={
                "title": "Coursework overload and panic attacks before deadlines",
                "description": (
                    "Maya is in the second year of BSc Computer Science and has missed three "
                    "lab submissions in a row. She describes panic attacks the night before "
                    "deadlines and says she has stopped attending Thursday workshops because "
                    "she cannot face the room. Rita referred her after a personal tutor "
                    "session."
                ),
                "category": "wellbeing",
                "priority": "high",
                "student_id": student.user["id"],
                "student_consent_confirmed": True,
                "initial_note": "Referral from Academic Advising. Tutor has already granted a "
                                "one-week extension informally.",
            },
        ),
        "create case A",
    )
    case_id = case["id"]

    # 2. Student tells her story in her own words
    student.ok(
        student.post(
            f"/cases/{case_id}/story/text",
            json={
                "language": "en",
                "content": (
                    "I have been struggling to keep up since the second semester started. "
                    "Every time a deadline gets close I can feel my chest tighten and I end up "
                    "sitting at my desk for hours without writing anything. Last week I missed "
                    "a lab submission completely and I did not tell anyone why.\n\n"
                    "I have stopped going to the Thursday workshop because I am scared people "
                    "will ask how the coursework is going. I want to catch up, but I do not "
                    "know where to start, and I am worried about what happens to my place on "
                    "the course if this continues."
                ),
            },
        ),
        "submit story A",
    )

    # 3. Case owner generates the structured summary
    owner.ok(owner.post(f"/cases/{case_id}/summary/generate", json={}), "generate summary A")

    # 4. Student reviews, edits slightly and approves it for sharing
    student.ok(
        student.post(
            f"/cases/{case_id}/summary/approve",
            json={
                "approved": True,
                "feedback": "Mostly right - please make sure teams know I am not in danger, "
                            "I just need help structuring the work.",
                "what_happened": (
                    "Maya has missed three coursework deadlines this semester and is experiencing "
                    "panic attacks the night before submissions. She has stopped attending her "
                    "Thursday workshop to avoid questions about her progress."
                ),
                "what_student_needs": (
                    "A structured catch-up plan for outstanding submissions, a deadline "
                    "extension agreed with Academic Advising, and a first counselling "
                    "appointment before the next submission window."
                ),
                "what_student_struggles_with": (
                    "Starting tasks when she feels overwhelmed, and asking for help before a "
                    "deadline passes rather than after."
                ),
            },
        ),
        "approve summary A",
    )

    # 5. Student grants scoped consent to three departments
    scopes = [
        "case_overview",
        "story_video",
        "transcript",
        "summary",
        "timeline",
        "appointments",
        "swarm",
    ]
    student.ok(
        student.post(
            f"/cases/{case_id}/consent",
            json={
                "notes": "Happy for counselling, financial aid and academic advising to work "
                         "together on this - but only for this case.",
                "permissions": [
                    {"department_id": depts["COUN"]["id"], "scopes": scopes},
                    {"department_id": depts["FINA"]["id"], "scopes": ["case_overview", "summary", "timeline"]},
                    {"department_id": depts["ACAD"]["id"], "scopes": scopes},
                ],
            },
        ),
        "grant consent A",
    )

    # 6. Internal staff note (hidden from the student) + a check-in
    owner.ok(
        owner.post(
            f"/cases/{case_id}/timeline",
            json={
                "summary": "Spoke to Maya for 20 minutes after her tutorial",
                "details": "She said in her own words: 'some nights I just don't want to "
                           "hurt myself, but I don't know how to stop the spiral'. Safety plan "
                           "reviewed, no immediate risk, but this needs a counsellor's eyes "
                           "rather than mine.",
                "is_internal": True,
            },
        ),
        "internal note A",
    )
    owner.ok(
        owner.post(
            f"/cases/{case_id}/timeline",
            json={
                "summary": "Deadline extension agreed with module lead",
                "details": "Coursework 2 pushed by seven days. Confirmed in writing.",
                "is_internal": False,
            },
        ),
        "public note A",
    )
    student.ok(
        student.post(
            f"/cases/{case_id}/check-in",
            json={
                "feeling_better": True,
                "needs_more_support": True,
                "notes": "A little better since writing it all down. Still need the counselling "
                         "appointment.",
            },
        ),
        "check-in A",
    )

    # 7. Warm handoff to counselling: propose -> student confirms -> team accepts
    start = datetime.now(timezone.utc) + timedelta(days=2, hours=2)
    handoff = owner.ok(
        owner.post(
            f"/cases/{case_id}/handoffs",
            json={
                "receiving_department_id": depts["COUN"]["id"],
                "reason": "Panic attacks before deadlines and withdrawn workshop attendance - "
                          "needs a counsellor, not just an extension.",
                "slot_start": start.isoformat(),
                "slot_end": (start + timedelta(minutes=50)).isoformat(),
                "location_or_link": "Wellbeing Centre, Room 2.14",
                "deadline_hours": 48,
            },
        ),
        "create handoff A",
    )
    student.ok(
        student.post(f"/handoffs/{handoff['id']}/confirm-slot", json={"confirmed": True}),
        "confirm slot A",
    )

    counsellor = Session("coun.lead@onestory.edu")
    counsellor.ok(counsellor.post(f"/handoffs/{handoff['id']}/accept"), "accept handoff A")

    # 8. Three-team swarm with dated tasks
    swarm = owner.ok(
        owner.post(
            f"/cases/{case_id}/swarm",
            json={
                "title": "Maya - wellbeing catch-up swarm",
                "member_user_ids": [],
            },
        ),
        "create swarm A",
    )
    staff = owner.ok(owner.get("/users"), "list users")
    by_email = {u["email"]: u for u in staff}
    for email in ("coun.lead@onestory.edu", "finaid.lead@onestory.edu", "housing.lead@onestory.edu"):
        u = by_email.get(email)
        if not u or not u.get("department_id"):
            continue
        r = owner.post(
            f"/swarms/{swarm['id']}/members",
            json={"user_id": u["id"], "department_id": u["department_id"], "role": "member"},
        )
        if r.status_code >= 400 and "already a member" not in r.text:
            raise RuntimeError(f"add member: {r.status_code} {r.text[:300]}")

    tasks = [
        (
            "Book and hold the first counselling appointment",
            "Fifty minutes, in person, before the next submission window opens.",
            by_email["coun.lead@onestory.edu"]["id"],
            depts["COUN"]["id"],
            3,
        ),
        (
            "Confirm the emergency bursary position",
            "Check whether Maya qualifies for a short-term hardship grant this term.",
            by_email["finaid.lead@onestory.edu"]["id"],
            depts["FINA"]["id"],
            6,
        ),
        (
            "Draft a catch-up plan for the three missed submissions",
            "Week-by-week plan the personal tutor can sign off.",
            by_email["coun.lead@onestory.edu"]["id"],
            depts["ACAD"]["id"],
            5,
        ),
    ]
    created_tasks = []
    for title, desc, assignee, dept, days in tasks:
        r = owner.post(
            f"/swarms/{swarm['id']}/tasks",
            json={
                "title": title,
                "description": desc,
                "assigned_to_id": assignee,
                "department_id": dept,
                "deadline_at": (datetime.now(timezone.utc) + timedelta(days=days)).isoformat(),
            },
        )
        if r.status_code >= 400:
            raise RuntimeError(f"create task: {r.status_code} {r.text[:300]}")
        created_tasks.append(r.json())

    owner.patch(
        f"/swarms/{swarm['id']}/tasks/{created_tasks[1]['id']}",
        json={"status": "in_progress"},
    )
    owner.patch(
        f"/swarms/{swarm['id']}/tasks/{created_tasks[0]['id']}",
        json={"status": "completed"},
    )

    return case_id


def seed_case_b(student: Session, owner: Session, depts: dict) -> str | None:
    existing = student.ok(student.get("/cases"), "list cases")["items"]
    if any(c["title"].startswith("Emergency housing") for c in existing):
        return None

    case = student.ok(
        student.post(
            "/cases",
            json={
                "title": "Emergency housing after a kitchen fire in my shared flat",
                "description": (
                    "The kitchen in my rented flat caught fire on Sunday. Nobody was hurt but "
                    "the whole floor is unusable and the landlord has not said when we can go "
                    "back. Three of us are currently staying with friends and I have a "
                    "deadline on Friday."
                ),
                "category": "accommodation",
                "priority": "urgent",
            },
        ),
        "create case B",
    )
    case_id = case["id"]

    student.ok(
        student.post(
            f"/cases/{case_id}/story/text",
            json={
                "language": "en",
                "content": (
                    "There was a fire in the kitchen of my shared flat on Sunday evening. "
                    "Nobody was hurt, but the whole ground floor is unusable and the landlord "
                    "has not given us a date to move back in. The three of us are split across "
                    "friends' sofas and I am sleeping on a floor in someone's living room.\n\n"
                    "I have a coursework deadline on Friday and I have nowhere to sit and work. "
                    "I need somewhere to stay for the next two weeks and I need to know whether "
                    "the university can help with temporary accommodation quickly."
                ),
            },
        ),
        "submit story B",
    )

    owner.ok(owner.post(f"/cases/{case_id}/summary/generate", json={}), "generate summary B")

    # Consent is granted, but the student has not approved the summary yet - so the
    # handoff cannot be created. This is the state the review gate is meant to show.
    student.ok(
        student.post(
            f"/cases/{case_id}/consent",
            json={
                "notes": "Share whatever helps me get a room back.",
                "permissions": [
                    {
                        "department_id": depts["ACCOM"]["id"],
                        "scopes": ["case_overview", "summary", "timeline", "appointments"],
                    },
                    {
                        "department_id": depts["FINA"]["id"],
                        "scopes": ["case_overview", "summary"],
                    },
                ],
            },
        ),
        "grant consent B",
    )

    return case_id


def seed_case_c(depts: dict) -> str | None:
    """Aarav - 3 teams involved, so the swarm auto-triggers, plus a live 48h clock."""
    aarav = Session("aarav.student@onestory.edu")
    owner = Session(DEMO_OWNER)
    existing = aarav.ok(aarav.get("/cases"), "list cases")["items"]
    if any(c["title"].startswith("Rent arrears") for c in existing):
        return None

    case = aarav.ok(
        aarav.post(
            "/cases",
            json={
                "title": "Rent arrears, exam clash and feeling overwhelmed",
                "description": (
                    "Aarav is two months behind on rent after his part-time hours were cut, "
                    "has an exam clash next week, and says he is struggling to cope. He asked "
                    "for help before things get worse."
                ),
                "category": "financial",
                "priority": "high",
            },
        ),
        "create case C",
    )
    case_id = case["id"]

    aarav.ok(
        aarav.post(
            f"/cases/{case_id}/story/text",
            json={
                "content": (
                    "I am behind on rent and I am scared my landlord will evict me. My exam "
                    "clash means I cannot attend both papers and I feel overwhelmed and anxious "
                    "every night. I live in a shared flat and I do not feel safe there when the "
                    "landlord visits. I need money advice, housing help and someone to talk to."
                ),
            },
        ),
        "story C",
    )
    owner.ok(owner.post(f"/cases/{case_id}/summary/generate", json={}), "summary C")
    aarav.ok(
        aarav.post(
            f"/cases/{case_id}/summary/approve",
            json={"approved": True, "feedback": "Please share this with the teams helping me."},
        ),
        "approve C",
    )
    scopes = [
        "case_overview",
        "story_video",
        "transcript",
        "summary",
        "timeline",
        "appointments",
        "swarm",
    ]
    aarav.ok(
        aarav.post(
            f"/cases/{case_id}/consent",
            json={
                "notes": "Happy for counselling, financial aid and accommodation to work together.",
                "permissions": [
                    {"department_id": depts["COUN"]["id"], "scopes": scopes},
                    {"department_id": depts["FINA"]["id"], "scopes": scopes},
                    {"department_id": depts["ACCOM"]["id"], "scopes": scopes},
                ],
            },
        ),
        "consent C",
    )

    start = datetime.now(timezone.utc) + timedelta(days=1)
    created = []
    for code, email in (
        ("COUN", "coun.lead@onestory.edu"),
        ("FINA", "finaid.lead@onestory.edu"),
        ("ACCOM", "housing.lead@onestory.edu"),
    ):
        handoff = owner.ok(
            owner.post(
                f"/cases/{case_id}/handoffs",
                json={
                    "receiving_department_id": depts[code]["id"],
                    "reason": f"Warm handoff to {code} for Aarav's case.",
                    "slot_start": start.isoformat(),
                    "slot_end": (start + timedelta(minutes=50)).isoformat(),
                    "deadline_hours": 48,
                },
            ),
            f"handoff C {code}",
        )
        aarav.ok(
            aarav.post(f"/handoffs/{handoff['id']}/confirm-slot", json={"confirmed": True}),
            f"confirm C {code}",
        )
        created.append((handoff, email))
        start += timedelta(hours=3)

    # Accept two teams; leave the third waiting so the 48h countdown is visible.
    for handoff, email in created[:2]:
        team = Session(email)
        team.ok(team.post(f"/handoffs/{handoff['id']}/accept"), "accept C")
    return case_id


def seed_case_d(student: Session, owner: Session) -> str | None:
    """A calm Medium-priority case."""
    existing = student.ok(student.get("/cases"), "list cases")["items"]
    if any(c["title"].startswith("Accessible note-taking") for c in existing):
        return None
    case = student.ok(
        student.post(
            "/cases",
            json={
                "title": "Accessible note-taking support for lectures",
                "description": (
                    "Maya needs note-taking support in lectures because of a hearing "
                    "difficulty. Steady, non-urgent request."
                ),
                "category": "academic",
                "priority": "medium",
            },
        ),
        "create case D",
    )
    case_id = case["id"]
    student.ok(
        student.post(
            f"/cases/{case_id}/story/text",
            json={
                "content": (
                    "I find it hard to follow lectures and I need note-taking support. "
                    "Nothing urgent - just steady help so I don't fall behind."
                ),
            },
        ),
        "story D",
    )
    owner.ok(owner.post(f"/cases/{case_id}/summary/generate", json={}), "summary D")
    student.ok(
        student.post(f"/cases/{case_id}/summary/approve", json={"approved": True}),
        "approve D",
    )
    return case_id


def seed_case_e(student: Session, owner: Session) -> str | None:
    """A Low-priority case that is closed, with a check-in sent after close."""
    existing = student.ok(student.get("/cases"), "list cases")["items"]
    if any(c["title"].startswith("Library fine appeal") for c in existing):
        return None
    case = student.ok(
        student.post(
            "/cases",
            json={
                "title": "Library fine appeal",
                "description": "A late-return fee that the library said would be waived.",
                "category": "general",
                "priority": "low",
            },
        ),
        "create case E",
    )
    case_id = case["id"]
    student.ok(
        student.post(
            f"/cases/{case_id}/story/text",
            json={
                "content": (
                    "I returned a book two days late and the fee was meant to be waived. "
                    "Could someone check? It is not urgent."
                ),
            },
        ),
        "story E",
    )
    owner.ok(
        owner.post(
            f"/cases/{case_id}/close",
            json={"closure_reason": "Library waived the fee after a quick call."},
        ),
        "close E",
    )
    student.ok(
        student.post(
            f"/cases/{case_id}/check-in",
            json={
                "feeling_better": True,
                "needs_more_support": False,
                "notes": "All sorted, thank you.",
            },
        ),
        "check-in E",
    )
    return case_id


def main() -> None:
    student = Session(DEMO_STUDENT)
    owner = Session(DEMO_OWNER)
    referrer = Session(DEMO_REFERRER)
    depts = departments(student)

    results = [
        ("A", seed_case_a(student, owner, referrer, depts), "full journey: consent -> summary -> handoff -> swarm"),
        ("B", seed_case_b(student, owner, depts), "summary awaiting student approval"),
        ("C", seed_case_c(depts), "Aarav: 3 teams, auto-swarm, live 48h clock"),
        ("D", seed_case_d(student, owner), "Medium priority, calm case"),
        ("E", seed_case_e(student, owner), "Low priority, closed, check-in sent"),
    ]

    created = [(k, cid, note) for k, cid, note in results if cid]
    if not created:
        print("Demo cases already present - nothing to do.")
        return

    print("Demo cases created:")
    for key, cid, note in created:
        print(f"  {key}  {cid}  ({note})")


if __name__ == "__main__":
    main()
