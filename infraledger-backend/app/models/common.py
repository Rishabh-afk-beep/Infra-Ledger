from typing import Any

from pydantic import BaseModel


class SuccessResponse(BaseModel):
    success: bool = True
    data: Any
    message: str | None = None


class ErrorResponse(BaseModel):
    success: bool = False
    error: str
    code: str
