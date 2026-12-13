from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.database.models.handoff import Handoff
from app.services.handoff_service import handoff_service


def _register_and_login(client, email: str, password: str, full_name: str, role: str, department_id=None):
    reg = client.post(
        "/auth/register",
        json={
            "email": email,
            "password": password,
            "full_name": full_name,
            "role": role,
            "department_id": department_id,
        },
    )
    assert reg.status_code == 201, reg.text
    login = client.post("/auth/login", json={"email": email, "password": password})
    assert login.status_code == 200, login.text
    data = login.json()
    return {
        "user": reg.json(),
        "token": data["access_token"],
        "headers": {"Authorization": f"Bearer {data['access_token']}"},
    }


def test_auth_and_rbac(client, seeded_departments):
    student = _register_and_login(client, "s1@uni.edu", "Password123!", "Alice Student", "student")
    me = client.get("/auth/me", headers=student["headers"])
    assert me.status_code == 200
    assert me.json()["role"] == "student"

    bad_login = client.post("/auth/login", json={"email": "s1@uni.edu", "password": "wrong"})
    assert bad_login.status_code == 401

    unauth = client.get("/cases")
    assert unauth.status_code == 401

    # Invalid role rejected
    bad_reg = client.post(
        "/auth/register",
        json={
            "email": "bad@uni.edu",
            "password": "Password123!",
            "full_name": "Bad Role",
            "role": "superadmin",
        },
    )
    assert bad_reg.status_code == 400


def test_case_creation_uniqueness_duplicate_and_internal_notes(client, seeded_departments):
    owner = _register_and_login(client, "owner1@uni.edu", "Password123!", "Olivia Owner", "case_owner")
    student = _register_and_login(client, "s2@uni.edu", "Password123!", "Bob Student", "student")
    referrer = _register_and_login(client, "ref1@uni.edu", "Password123!", "Rita Referrer", "referrer")

    # Referrer cannot open a case without confirming student consent
    no_consent_ref = client.post(
        "/cases",
        headers=referrer["headers"],
        json={
            "title": "Academic and housing stress",
            "category": "wellbeing",
            "student_id": student["user"]["id"],
            "student_consent_confirmed": False,
        },
    )
    assert no_consent_ref.status_code == 400

    # Student creates case 1
    c1 = client.post(
        "/cases",
        headers=student["headers"],
        json={
            "title": "Need housing and financial support",
            "description": "Struggling with rent and coursework.",
            "category": "financial",
            "priority": "high",
        },
    )
    assert c1.status_code == 201, c1.text
    case1 = c1.json()
    assert case1["case_number"].startswith("OS-")
    assert case1["primary_owner_id"] == owner["user"]["id"]

    # Duplicate open case with same title+category is prevented
    dup = client.post(
        "/cases",
        headers=student["headers"],
        json={
            "title": "Need housing and financial support",
            "category": "financial",
        },
    )
    assert dup.status_code == 409

    # Different title creates a distinct unique case_number
    c2 = client.post(
        "/cases",
        headers=student["headers"],
        json={
            "title": "Course extension request",
            "category": "academic",
        },
    )
    assert c2.status_code == 201
    assert c2.json()["case_number"] != case1["case_number"]

    # Staff adds an internal note -> student must NOT see it
    internal_note = client.post(
        f"/cases/{case1['id']}/timeline",
        headers=owner["headers"],
        json={
            "summary": "Internal staff assessment note",
            "details": "Sensitive staff coordination detail.",
            "is_internal": True,
        },
    )
    assert internal_note.status_code == 201

    student_timeline = client.get(f"/cases/{case1['id']}/timeline", headers=student["headers"])
    assert student_timeline.status_code == 200
    assert all(not ev["is_internal"] for ev in student_timeline.json())

    owner_timeline = client.get(f"/cases/{case1['id']}/timeline", headers=owner["headers"])
    assert any(ev["is_internal"] for ev in owner_timeline.json())


def test_video_upload_transcript_summary_and_consent_enforcement(client, seeded_departments):
    owner = _register_and_login(client, "owner2@uni.edu", "Password123!", "Owner Two", "case_owner")
    student = _register_and_login(client, "s3@uni.edu", "Password123!", "Cara Student", "student")
    coun_staff = _register_and_login(
        client,
        "coun@uni.edu",
        "Password123!",
        "Dr. Coun",
        "support_team",
        department_id=seeded_departments["COUN"].id,
    )

    case = client.post(
        "/cases",
        headers=student["headers"],
        json={"title": "Mental wellbeing support", "category": "wellbeing"},
    ).json()

    # Invalid file extension rejected
    bad_upload = client.post(
        f"/cases/{case['id']}/story",
        headers=student["headers"],
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert bad_upload.status_code == 400

    # Valid mp4 upload
    good_upload = client.post(
        f"/cases/{case['id']}/story",
        headers=student["headers"],
        files={"file": ("story.mp4", b"fake-mp4-binary-content", "video/mp4")},
    )
    assert good_upload.status_code == 201, good_upload.text

    # Transcribe via mock provider
    transcribe = client.post(
        f"/cases/{case['id']}/transcribe",
        headers=owner["headers"],
        json={
            "transcript_override": (
                "Last week my part-time job ended unexpectedly. "
                "I am struggling with anxiety and falling behind on rent. "
                "I need counselling and financial support."
            )
        },
    )
    assert transcribe.status_code == 201, transcribe.text
    assert "part-time job" in transcribe.json()["content"]

    # Generate summary
    gen_sum = client.post(f"/cases/{case['id']}/summary/generate", headers=owner["headers"])
    assert gen_sum.status_code == 201
    assert gen_sum.json()["status"] == "pending_review"

    # Support team without consent is blocked AND audit logged
    denied = client.get(f"/cases/{case['id']}/summary", headers=coun_staff["headers"])
    assert denied.status_code == 403

    # Student grants consent to Counselling for case_overview + summary
    consent_resp = client.post(
        f"/cases/{case['id']}/consent",
        headers=student["headers"],
        json={
            "notes": "Share with Counselling",
            "permissions": [
                {
                    "department_id": seeded_departments["COUN"].id,
                    "scopes": ["case_overview", "summary", "appointments"],
                }
            ],
        },
    )
    assert consent_resp.status_code == 201, consent_resp.text
    consent_id = consent_resp.json()["id"]

    # Even with consent, unapproved summary is blocked for support team
    unapproved = client.get(f"/cases/{case['id']}/summary", headers=coun_staff["headers"])
    assert unapproved.status_code == 403

    # Student approves summary
    approve = client.post(
        f"/cases/{case['id']}/summary/approve",
        headers=student["headers"],
        json={"approved": True, "feedback": "Accurate"},
    )
    assert approve.status_code == 200
    assert approve.json()["status"] == "approved"

    # Now Counselling staff can read the approved summary
    allowed = client.get(f"/cases/{case['id']}/summary", headers=coun_staff["headers"])
    assert allowed.status_code == 200

    # Student withdraws consent -> Counselling access is immediately revoked
    withdraw = client.patch(
        f"/cases/{case['id']}/consent/{consent_id}",
        headers=student["headers"],
        json={"status": "withdrawn", "reason": "No longer needed"},
    )
    assert withdraw.status_code == 200
    revoked = client.get(f"/cases/{case['id']}/summary", headers=coun_staff["headers"])
    assert revoked.status_code == 403

    # Access audit logs recorded both granted and denied attempts
    logs = client.get(f"/cases/{case['id']}/access-log", headers=student["headers"])
    assert logs.status_code == 200
    assert len(logs.json()) >= 4


def test_warm_handoff_escalation_and_three_team_swarm_workflow(client, db_session, seeded_departments):
    owner = _register_and_login(client, "owner3@uni.edu", "Password123!", "Owner Three", "case_owner")
    student = _register_and_login(client, "s4@uni.edu", "Password123!", "Dana Student", "student")
    coun = _register_and_login(
        client, "coun3@uni.edu", "Password123!", "Coun Staff", "support_team", seeded_departments["COUN"].id
    )
    fina = _register_and_login(
        client, "fina3@uni.edu", "Password123!", "FinAid Staff", "support_team", seeded_departments["FINA"].id
    )
    accom = _register_and_login(
        client, "accom3@uni.edu", "Password123!", "Accom Staff", "support_team", seeded_departments["ACCOM"].id
    )

    case = client.post(
        "/cases",
        headers=student["headers"],
        json={"title": "Multi-department support", "category": "complex"},
    ).json()

    # Grant consent to all 3 departments
    client.post(
        f"/cases/{case['id']}/consent",
        headers=student["headers"],
        json={
            "permissions": [
                {"department_id": seeded_departments["COUN"].id, "scopes": ["case_overview", "summary", "appointments", "swarm"]},
                {"department_id": seeded_departments["FINA"].id, "scopes": ["case_overview", "summary", "appointments", "swarm"]},
                {"department_id": seeded_departments["ACCOM"].id, "scopes": ["case_overview", "summary", "appointments", "swarm"]},
            ]
        },
    )

    # 1st handoff: Counselling
    h1 = client.post(
        f"/cases/{case['id']}/handoffs",
        headers=owner["headers"],
        json={
            "receiving_department_id": seeded_departments["COUN"].id,
            "reason": "Counselling intake",
        },
    )
    assert h1.status_code == 201, h1.text
    h1_id = h1.json()["id"]

    # Cannot accept before student confirms slot
    premature = client.post(f"/handoffs/{h1_id}/accept", headers=coun["headers"])
    assert premature.status_code == 400

    # Student confirms slot
    conf = client.post(
        f"/handoffs/{h1_id}/confirm-slot",
        headers=student["headers"],
        json={"confirmed": True},
    )
    assert conf.status_code == 200
    assert conf.json()["status"] == "pending_acceptance"

    # Wrong department cannot accept
    wrong_dept = client.post(f"/handoffs/{h1_id}/accept", headers=fina["headers"])
    assert wrong_dept.status_code == 403

    # Counselling accepts handoff
    acc = client.post(f"/handoffs/{h1_id}/accept", headers=coun["headers"])
    assert acc.status_code == 200
    assert acc.json()["status"] == "accepted"

    # 2nd handoff: Financial Aid (test 48h escalation)
    h2 = client.post(
        f"/cases/{case['id']}/handoffs",
        headers=owner["headers"],
        json={
            "receiving_department_id": seeded_departments["FINA"].id,
            "reason": "Emergency bursary review",
        },
    ).json()

    # Simulate 49 hours passing without acceptance
    h2_model = db_session.scalar(select(Handoff).where(Handoff.id == h2["id"]))
    h2_model.deadline_at = datetime.now(timezone.utc) - timedelta(hours=1)
    db_session.commit()

    escalated_count = handoff_service.escalate_overdue_handoffs(db_session)
    assert escalated_count == 1
    db_session.refresh(h2_model)
    assert h2_model.status == "escalated"

    # Owner received escalation notification
    notifs = client.get("/notifications", headers=owner["headers"]).json()
    assert any(n["event_type"] == "handoff_escalation" for n in notifs)

    # 3rd handoff: Accommodation Services -> triggers Swarm automatically (3 teams involved)
    h3 = client.post(
        f"/cases/{case['id']}/handoffs",
        headers=owner["headers"],
        json={
            "receiving_department_id": seeded_departments["ACCOM"].id,
            "reason": "Temporary housing placement",
        },
    )
    assert h3.status_code == 201

    swarm_resp = client.get(f"/cases/{case['id']}/swarm", headers=owner["headers"])
    assert swarm_resp.status_code == 200, swarm_resp.text
    swarm = swarm_resp.json()
    assert swarm["case_id"] == case["id"]
    assert len(swarm["members"]) == 3

    # Assign and complete a swarm task
    deadline = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    task = client.post(
        f"/swarms/{swarm['id']}/tasks",
        headers=owner["headers"],
        json={
            "title": "Verify emergency housing eligibility",
            "assigned_to_id": accom["user"]["id"],
            "deadline_at": deadline,
        },
    )
    assert task.status_code == 201
    task_id = task.json()["id"]

    done_task = client.patch(
        f"/swarms/{swarm['id']}/tasks/{task_id}",
        headers=accom["headers"],
        json={"status": "completed"},
    )
    assert done_task.status_code == 200
    assert done_task.json()["status"] == "completed"

    swarm_after = client.get(f"/cases/{case['id']}/swarm", headers=owner["headers"]).json()
    assert swarm_after["completion_percentage"] == 100.0

    # Progress tracker reflects stages
    progress = client.get(f"/cases/{case['id']}/progress", headers=student["headers"]).json()
    stages = [e["stage"] for e in progress["events"]]
    assert "Case Opened" in stages
    assert "Handoff Accepted" in stages
    assert "Swarm Active" in stages

    # Close swarm and close case
    closed_swarm = client.post(
        f"/swarms/{swarm['id']}/close",
        headers=owner["headers"],
        json={"closure_notes": "All 3 teams aligned"},
    )
    assert closed_swarm.status_code == 200
    assert closed_swarm.json()["status"] == "closed"

    closed_case = client.post(
        f"/cases/{case['id']}/close",
        headers=owner["headers"],
        json={"closure_reason": "Student supported and stabilized"},
    )
    assert closed_case.status_code == 200
    assert closed_case.json()["status"] == "closed"


def test_crisis_keyword_safeguard_and_human_review(client, seeded_departments):
    owner = _register_and_login(client, "owner4@uni.edu", "Password123!", "Owner Four", "case_owner")
    student = _register_and_login(client, "s5@uni.edu", "Password123!", "Eve Student", "student")

    case = client.post(
        "/cases",
        headers=student["headers"],
        json={
            "title": "Urgent wellbeing check",
            "description": "I feel like I might hurt myself tonight.",
            "category": "wellbeing",
            "priority": "urgent",
        },
    )
    assert case.status_code == 201
    case_data = case.json()
    assert case_data["is_crisis_flagged"] is True

    # Student cannot access crisis flags endpoint
    student_flags = client.get(f"/cases/{case_data['id']}/crisis-flags", headers=student["headers"])
    assert student_flags.status_code == 403

    # Case owner sees the flag with non-clinical disclaimer and completes human review
    flags = client.get(f"/cases/{case_data['id']}/crisis-flags", headers=owner["headers"]).json()
    assert len(flags) == 1
    assert "NOT a clinical assessment" in flags[0]["disclaimer"]
    assert flags[0]["status"] == "pending_human_review"

    reviewed = client.post(
        f"/crisis-flags/{flags[0]['id']}/review",
        headers=owner["headers"],
        json={"status": "reviewed_by_human", "review_notes": "Called student and connected to duty clinician."},
    )
    assert reviewed.status_code == 200
    assert reviewed.json()["status"] == "reviewed_by_human"


def test_text_and_voice_story_routing_engine_progress_bar_who_viewed_and_checkin_reopen(
    client, db_session, seeded_departments
):
    from app.database.models.user import Department

    acad = Department(name="Academic Advising", code="ACAD", contact_email="advising@uni.edu")
    db_session.add(acad)
    db_session.commit()

    owner = _register_and_login(client, "owner5@uni.edu", "Password123!", "Owner Five", "case_owner")
    student = _register_and_login(client, "s6@uni.edu", "Password123!", "Leo Student", "student")

    case = client.post(
        "/cases",
        headers=student["headers"],
        json={"title": "Complex multi-need situation", "category": "general"},
    ).json()

    # 1. Text story submission
    text_story = client.post(
        f"/cases/{case['id']}/story/text",
        headers=student["headers"],
        json={
            "content": (
                "I am overwhelmed with anxiety and cannot sleep. "
                "I lost my job so I cannot pay rent or afford food. "
                "My landlord threatened eviction from my dorm housing, "
                "and I am falling behind on coursework deadlines."
            )
        },
    )
    assert text_story.status_code == 201, text_story.text
    assert text_story.json()["source_type"] == "text"

    # 2. Voice audio upload
    voice_upload = client.post(
        f"/cases/{case['id']}/story",
        headers=student["headers"],
        files={"file": ("voice_memo.mp3", b"fake-mp3-audio-bytes", "audio/mpeg")},
    )
    assert voice_upload.status_code == 201, voice_upload.text

    # 3. Needs-to-teams routing & swarm suggestion (USP)
    routing = client.post(f"/cases/{case['id']}/route-teams", headers=owner["headers"])
    assert routing.status_code == 200, routing.text
    r_data = routing.json()
    codes = {d["department_code"] for d in r_data["recommended_departments"]}
    assert {"COUN", "FINA", "ACCOM", "ACAD"}.issubset(codes)
    assert r_data["swarm_suggested"] is True

    # 4. Progress bar percentage
    prog = client.get(f"/cases/{case['id']}/progress", headers=student["headers"]).json()
    assert prog["progress_percentage"] > 0
    assert prog["total_stages"] == 9

    # 5. Enriched "who viewed my story" log
    who_viewed = client.get(f"/cases/{case['id']}/who-viewed", headers=student["headers"])
    assert who_viewed.status_code == 200
    assert any(entry["viewer_name"] == "Owner Five" for entry in who_viewed.json())

    # 6. Close case and reopen via student check-in
    closed = client.post(
        f"/cases/{case['id']}/close",
        headers=owner["headers"],
        json={"closure_reason": "Initial support completed"},
    )
    assert closed.status_code == 200
    assert closed.json()["status"] == "closed"

    reopened = client.post(
        f"/cases/{case['id']}/check-in",
        headers=student["headers"],
        json={
            "feeling_better": False,
            "needs_more_support": True,
            "notes": "My housing situation worsened and I need follow-up.",
        },
    )
    assert reopened.status_code == 200, reopened.text
    assert reopened.json()["status"] == "open"
    assert reopened.json()["closed_at"] is None
