from fastapi import HTTPException


class InfraLedgerException(Exception):
    def __init__(self, message: str, code: str = "INTERNAL_ERROR", status_code: int = 500):
        self.message = message
        self.code = code
        self.status_code = status_code
        super().__init__(message)


class BlockchainError(InfraLedgerException):
    def __init__(self, message: str = "Blockchain operation failed"):
        super().__init__(message=message, code="BLOCKCHAIN_ERROR", status_code=503)


class IPFSError(InfraLedgerException):
    def __init__(self, message: str = "IPFS upload failed"):
        super().__init__(message=message, code="IPFS_ERROR", status_code=503)


class AIError(InfraLedgerException):
    def __init__(self, message: str = "AI analysis failed"):
        super().__init__(message=message, code="AI_ERROR", status_code=500)


def to_http_exception(error: InfraLedgerException) -> HTTPException:
    return HTTPException(
        status_code=error.status_code,
        detail={"success": False, "error": error.message, "code": error.code},
    )
