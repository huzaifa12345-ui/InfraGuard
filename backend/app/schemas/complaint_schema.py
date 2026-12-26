"""Complaint submission, review, and verification Pydantic schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

CategoryLiteral = Literal["road_repair", "drainage", "other"]
IssueTypeLiteral = Literal[
    "pothole",
    "broken_road",
    "road_crack",
    "damaged_surface",
    "blocked_drain",
    "waterlogging",
    "overflowing_drain",
    "broken_manhole",
    "other",
]
PriorityLiteral = Literal["low", "medium", "high", "critical"]


class CreateComplaintRequest(BaseModel):
    title: str = Field(min_length=5, max_length=200)
    description: str = Field(min_length=10, max_length=4000)
    category: CategoryLiteral = "road_repair"
    issue_type: IssueTypeLiteral = "other"
    priority: PriorityLiteral = "medium"
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    address: str | None = Field(default=None, max_length=300)
    ward_or_zone: str | None = Field(default=None, max_length=100)


class ReviewComplaintRequest(BaseModel):
    decision: Literal["approve", "reject"]
    remarks: str | None = Field(default=None, max_length=1000)
    priority: PriorityLiteral | None = None


class VerifyWorkRequest(BaseModel):
    decision: Literal["approve", "return"]
    remarks: str | None = Field(default=None, max_length=1000)
