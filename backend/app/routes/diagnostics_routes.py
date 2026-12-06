import logging

from typing import Literal

from fastapi import (
    APIRouter,
    Depends,
    Header,
    HTTPException,
    Request,
    Response,
)

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
)

from app.services.diagnostics_service import (
    execute_diagnostic,
    DiagnosticsBusy,
    InvalidDiagnosticInput,
    DiagnosticTargetNotAllowed,
)


# ==========================================
# LOGGER
# ==========================================

logger = logging.getLogger(__name__)


# ==========================================
# LOCAL ACCESS CONFIGURATION
# ==========================================

ALLOWED_CLIENTS = {
    "127.0.0.1",
    "::1",
}

ALLOWED_HOSTS = {
    "127.0.0.1:8000",
    "localhost:8000",
    "[::1]:8000",
}

ALLOWED_ORIGINS = {
    "http://127.0.0.1:5173",
    "http://localhost:5173",
    "http://127.0.0.1:8000",
    "http://localhost:8000",
}


# ==========================================
# HTTP ERROR UTILITY
# ==========================================

def raise_api_error(
    status_code,
    message,
    extra_headers=None,
):

    headers = {
        "Cache-Control": "no-store",
    }

    if extra_headers:

        headers.update(extra_headers)

    raise HTTPException(
        status_code=status_code,
        detail=message,
        headers=headers,
    )


# ==========================================
# LOCAL ACCESS VALIDATION
# ==========================================

def verify_local_access(
    request: Request,

    diagnostic_header: str | None = Header(
        default=None,
        alias="X-NETRADAR-Diagnostics",
    ),
):

    # Only allow local clients.

    client = request.client

    if (
        client is None
        or client.host not in ALLOWED_CLIENTS
    ):

        raise_api_error(
            403,
            "Diagnostics are restricted "
            "to local clients.",
        )

    # Validate Host header.

    host = request.headers.get(
        "host",
        "",
    ).lower()

    if host not in ALLOWED_HOSTS:

        raise_api_error(
            403,
            "Invalid diagnostic host.",
        )

    # Reject unexpected browser origins.

    origin = request.headers.get(
        "origin"
    )

    if (
        origin is not None
        and origin not in ALLOWED_ORIGINS
    ):

        raise_api_error(
            403,
            "Diagnostic request origin "
            "is not allowed.",
        )

    # Require the dedicated diagnostic header.

    if diagnostic_header != "1":

        raise_api_error(
            403,
            "The X-NETRADAR-Diagnostics "
            "header is required.",
        )


# ==========================================
# ROUTER CONFIGURATION
# ==========================================

router = APIRouter(
    prefix="/api/diagnostics",
    tags=["Network Diagnostics"],
    dependencies=[
        Depends(verify_local_access)
    ],
)


# ==========================================
# BASE REQUEST MODEL
# ==========================================

class DiagnosticRequest(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        strict=True,
    )

    authorized: bool = Field(
        description=(
            "Confirms that the user has permission "
            "to perform the requested diagnostics."
        )
    )


# ==========================================
# PING REQUEST MODEL
# ==========================================

class PingRequest(DiagnosticRequest):

    target: str = Field(
        min_length=1,
        max_length=15,
        examples=["1.1.1.1"],
    )

    count: int = Field(
        default=5,
        ge=2,
        le=10,
    )

    timeout_ms: int = Field(
        default=1000,
        ge=100,
        le=2000,
    )


# ==========================================
# TRACEROUTE REQUEST MODEL
# ==========================================

class TracerouteRequest(DiagnosticRequest):

    target: str = Field(
        min_length=1,
        max_length=15,
        examples=["1.1.1.1"],
    )

    max_hops: int = Field(
        default=20,
        ge=1,
        le=20,
    )

    timeout_ms: int = Field(
        default=1000,
        ge=100,
        le=1000,
    )


# ==========================================
# DNS REQUEST MODEL
# ==========================================

class DNSRequest(DiagnosticRequest):

    target: str = Field(
        min_length=1,
        max_length=254,
        examples=["example.com"],
    )

    record_type: Literal[
        "A",
        "AAAA",
        "CNAME",
        "MX",
        "NS",
        "TXT",
        "SOA",
        "PTR",
    ] = "A"

    server: str | None = Field(
        default=None,
        min_length=1,
        max_length=15,
    )


# ==========================================
# TCP REQUEST MODEL
# ==========================================

class TCPRequest(DiagnosticRequest):

    target: str = Field(
        min_length=1,
        max_length=15,
        examples=["127.0.0.1"],
    )

    port: int = Field(
        default=443,
        ge=1,
        le=65535,
    )

    timeout_ms: int = Field(
        default=2000,
        ge=100,
        le=5000,
    )


# ==========================================
# HEALTH ASSESSMENT REQUEST MODEL
# ==========================================

class HealthAssessmentRequest(
    DiagnosticRequest
):

    pass


# ==========================================
# COMMON DIAGNOSTIC EXECUTION
# ==========================================

def run_diagnostic_request(
    operation,
    payload,
    response,
):

    response.headers[
        "Cache-Control"
    ] = "no-store"

    # Require explicit authorization confirmation.

    if payload.authorized is not True:

        raise_api_error(
            403,
            "Confirm that you have permission "
            "to perform the diagnostic operation.",
        )

    parameters = payload.model_dump(
        exclude={"authorized"}
    )

    try:

        result = execute_diagnostic(
            operation=operation,
            parameters=parameters,
        )

        if not isinstance(result, dict):

            raise RuntimeError(
                "Unexpected diagnostic response."
            )

        return result

    # ======================================
    # INVALID INPUT
    # ======================================

    except InvalidDiagnosticInput as error:

        raise_api_error(
            422,
            str(error),
        )

    # ======================================
    # TARGET POLICY VIOLATION
    # ======================================

    except DiagnosticTargetNotAllowed as error:

        raise_api_error(
            403,
            str(error),
        )

    # ======================================
    # CONCURRENCY LIMIT
    # ======================================

    except DiagnosticsBusy as error:

        raise_api_error(
            429,
            str(error),
            extra_headers={
                "Retry-After": "5",
            },
        )

    # ======================================
    # INTERNAL EXECUTION ERROR
    # ======================================

    except Exception:

        logger.exception(
            "Unexpected diagnostic execution error: %s",
            operation,
        )

        raise_api_error(
            500,
            "An unexpected diagnostic "
            "execution error occurred.",
        )


# ==========================================
# PING ENDPOINT
# ==========================================

@router.post(
    "/ping",
    summary="Run ICMP ping diagnostics",
)
def ping_diagnostics(
    payload: PingRequest,
    response: Response,
):

    return run_diagnostic_request(
        operation="ping",
        payload=payload,
        response=response,
    )


# ==========================================
# TRACEROUTE ENDPOINT
# ==========================================

@router.post(
    "/traceroute",
    summary="Run traceroute diagnostics",
)
def traceroute_diagnostics(
    payload: TracerouteRequest,
    response: Response,
):

    return run_diagnostic_request(
        operation="traceroute",
        payload=payload,
        response=response,
    )


# ==========================================
# DNS ENDPOINT
# ==========================================

@router.post(
    "/dns",
    summary="Run DNS resolution diagnostics",
)
def dns_diagnostics(
    payload: DNSRequest,
    response: Response,
):

    return run_diagnostic_request(
        operation="dns",
        payload=payload,
        response=response,
    )


# ==========================================
# TCP ENDPOINT
# ==========================================

@router.post(
    "/tcp",
    summary="Run TCP connectivity diagnostics",
)
def tcp_diagnostics(
    payload: TCPRequest,
    response: Response,
):

    return run_diagnostic_request(
        operation="tcp",
        payload=payload,
        response=response,
    )


# ==========================================
# NETWORK HEALTH ASSESSMENT ENDPOINT
# ==========================================

@router.post(
    "/health-assessment",
    summary="Run network health assessment",
)
def health_assessment(
    payload: HealthAssessmentRequest,
    response: Response,
):

    return run_diagnostic_request(
        operation="health_assessment",
        payload=payload,
        response=response,
    )
