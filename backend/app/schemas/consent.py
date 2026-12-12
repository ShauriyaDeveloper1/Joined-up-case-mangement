from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class DepartmentScopeInput(BaseModel):
    department_id: str
    scopes: List[str] = Field(min_length=1)


class ConsentCreateRequest(BaseModel):
    notes: Optional[str] = None
    permissions: List[DepartmentScopeInput] = Field(min_length=1)


class ConsentUpdateRequest(BaseModel):
    status: Optional[str] = None
    reason: Optional[str] = None
    permissions: Optional[List[DepartmentScopeInput]] = None


class ConsentPermissionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    department_id: str
    scope: str
    is_granted: bool
    updated_at: datetime


class ConsentRecordResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_id: str
    student_id: str
    status: str
    notes: Optional[str]
    granted_at: datetime
    withdrawn_at: Optional[datetime]
    permissions: List[ConsentPermissionResponse]


class AccessAuditLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_id: str
    user_id: str
    viewer_name: Optional[str] = None
    user_role: str
    department_id: Optional[str]
    department_name: Optional[str] = None
    resource_type: str
    resource_id: Optional[str]
    action: str
    granted: bool
    reason: Optional[str]
    accessed_at: datetime
