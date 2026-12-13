from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class SwarmCreateRequest(BaseModel):
    title: Optional[str] = None
    member_user_ids: List[str] = Field(default_factory=list)


class SwarmMemberAddRequest(BaseModel):
    user_id: str
    department_id: str
    role: str = "member"


class SwarmTaskCreateRequest(BaseModel):
    title: str = Field(min_length=2, max_length=255)
    description: Optional[str] = None
    assigned_to_id: str
    department_id: Optional[str] = None
    deadline_at: datetime


class SwarmTaskUpdateRequest(BaseModel):
    status: Optional[str] = None
    title: Optional[str] = None
    description: Optional[str] = None
    deadline_at: Optional[datetime] = None


class SwarmCloseRequest(BaseModel):
    closure_notes: Optional[str] = None


class SwarmMemberResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    swarm_id: str
    user_id: str
    department_id: str
    role: str
    joined_at: datetime


class SwarmTaskResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    swarm_id: str
    title: str
    description: Optional[str]
    assigned_to_id: str
    department_id: Optional[str]
    status: str
    deadline_at: datetime
    completed_at: Optional[datetime]
    created_at: datetime


class SwarmActivityResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    swarm_id: str
    actor_id: Optional[str]
    action: str
    details: str
    created_at: datetime


class SwarmResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_id: str
    created_by_id: str
    title: str
    status: str
    closure_notes: Optional[str]
    closed_at: Optional[datetime]
    created_at: datetime
    members: List[SwarmMemberResponse]
    tasks: List[SwarmTaskResponse]
    activities: List[SwarmActivityResponse]
    completion_percentage: float = 0.0
