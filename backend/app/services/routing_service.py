from typing import Dict, List

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.models.case import Case
from app.database.models.story import SummaryDocument, Transcript
from app.database.models.user import Department


class RecommendedTeam(BaseModel):
    department_id: str
    department_code: str
    department_name: str
    matched_needs: List[str]
    reason: str
    confidence: float


class RoutingRecommendationResponse(BaseModel):
    case_id: str
    case_number: str
    recommended_departments: List[RecommendedTeam]
    swarm_suggested: bool
    suggestion_reason: str


DEPARTMENT_RULES: Dict[str, Dict[str, object]] = {
    "COUN": {
        "keywords": [
            "mental", "anxiety", "stress", "depress", "counselling", "counseling",
            "wellbeing", "overwhelm", "panic", "lonely", "grief", "trauma", "sleep",
        ],
        "reason": "Emotional wellbeing or mental health support needs detected.",
    },
    "FINA": {
        "keywords": [
            "money", "rent", "financial", "bursary", "loan", "tuition", "debt",
            "job", "income", "afford", "food", "bills", "emergency aid", "funding",
        ],
        "reason": "Financial hardship, bursary, or living-cost support needs detected.",
    },
    "ACCOM": {
        "keywords": [
            "housing", "accommodation", "dorm", "landlord", "evict", "homeless",
            "room", "flat", "unsafe at home", "tenancy", "living situation",
        ],
        "reason": "Housing, accommodation, or living-safety support needs detected.",
    },
    "ACAD": {
        "keywords": [
            "extension", "deadline", "coursework", "exam", "grade", "attendance",
            "academic", "module", "lecturer", "mitigating", "falling behind", "study",
        ],
        "reason": "Academic adjustments, extensions, or coursework support needs detected.",
    },
}


class RoutingService:
    def recommend_teams(self, db: Session, case: Case) -> RoutingRecommendationResponse:
        parts = [case.title or "", case.description or "", case.category or ""]

        latest_transcript = db.scalar(
            select(Transcript)
            .where(Transcript.case_id == case.id)
            .order_by(Transcript.created_at.desc())
        )
        if latest_transcript:
            parts.append(latest_transcript.content)

        latest_summary = db.scalar(
            select(SummaryDocument)
            .where(SummaryDocument.case_id == case.id)
            .order_by(SummaryDocument.created_at.desc())
        )
        if latest_summary:
            parts.extend([
                latest_summary.what_happened,
                latest_summary.what_student_needs,
                latest_summary.what_student_struggles_with,
            ])

        corpus = " ".join(parts).lower()
        departments = list(
            db.scalars(select(Department).where(Department.is_active.is_(True))).all()
        )
        dept_by_code = {d.code.upper(): d for d in departments}

        recommendations: List[RecommendedTeam] = []
        for code, rule in DEPARTMENT_RULES.items():
            dept = dept_by_code.get(code)
            if not dept:
                continue
            keywords = rule["keywords"]
            matched = [kw for kw in keywords if kw in corpus]
            if matched:
                confidence = min(0.99, round(0.5 + 0.12 * len(matched), 2))
                recommendations.append(
                    RecommendedTeam(
                        department_id=dept.id,
                        department_code=dept.code,
                        department_name=dept.name,
                        matched_needs=matched[:6],
                        reason=str(rule["reason"]),
                        confidence=confidence,
                    )
                )

        recommendations.sort(key=lambda r: r.confidence, reverse=True)
        threshold = get_settings().SWARM_TEAM_THRESHOLD
        swarm_suggested = len(recommendations) >= threshold
        if swarm_suggested:
            suggestion_reason = (
                f"{len(recommendations)} support departments matched ({', '.join(r.department_name for r in recommendations)}). "
                f"A shared Case Swarm is recommended (threshold: {threshold}+ teams)."
            )
        elif recommendations:
            suggestion_reason = (
                f"{len(recommendations)} support department(s) matched. "
                "Warm handoff recommended."
            )
        else:
            suggestion_reason = "No specific department keywords matched yet; case owner triage recommended."

        return RoutingRecommendationResponse(
            case_id=case.id,
            case_number=case.case_number,
            recommended_departments=recommendations,
            swarm_suggested=swarm_suggested,
            suggestion_reason=suggestion_reason,
        )


routing_service = RoutingService()
