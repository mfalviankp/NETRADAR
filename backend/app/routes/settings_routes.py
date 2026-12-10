import logging

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Request,
)

from pydantic import (
    BaseModel,
    ConfigDict,
    model_validator,
)

from app.settings.models import (
    AppSettings,
    get_default_settings,
)

from app.settings.repository import (
    SettingsStorageError,
    SettingsFormatError,
)

from app.settings.service import (
    settings_service,
)


logger = logging.getLogger(__name__)


# ==========================================
# ROUTER CONFIGURATION
# ==========================================

router = APIRouter(
    prefix="/api/settings",
    tags=["Application Settings"],
)


# ==========================================
# SECURITY VALIDATION
# ==========================================

def require_settings_header(request: Request):

    values = request.headers.getlist(
        "X-NETRADAR-Settings"
    )

    if values != ["1"]:

        raise HTTPException(
            status_code=403,
            detail="Settings action header is required.",
        )


# ==========================================
# COMPLETE CONFIGURATION VALIDATION
# ==========================================

def validate_complete_model(model: BaseModel):

    missing = (
        set(type(model).model_fields)
        - model.model_fields_set
    )

    if missing:

        raise ValueError(
            "Missing settings fields: "
            + ", ".join(sorted(missing))
        )

    for name in type(model).model_fields:

        value = getattr(model, name)

        if isinstance(value, BaseModel):

            validate_complete_model(value)


# ==========================================
# REQUEST MODELS
# ==========================================

class SaveSettingsRequest(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        strict=True,
    )

    settings: AppSettings

    confirm_retention_reduction: bool = False

    @model_validator(mode="after")
    def validate_full_configuration(self):

        validate_complete_model(
            self.settings
        )

        return self


class ResetSettingsRequest(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        strict=True,
    )

    confirmed: bool


# ==========================================
# STORAGE ERROR HANDLING
# ==========================================

def execute_settings_operation(
    operation,
    *args,
):

    try:

        return operation(*args)

    except SettingsFormatError as exc:

        logger.exception(
            "Invalid local settings configuration."
        )

        raise HTTPException(
            status_code=503,
            detail=(
                "The local settings file is invalid. "
                "The original file has been preserved."
            ),
        ) from exc

    except SettingsStorageError as exc:

        logger.exception(
            "Settings storage operation failed."
        )

        raise HTTPException(
            status_code=503,
            detail=(
                "Application settings are "
                "temporarily unavailable."
            ),
        ) from exc


# ==========================================
# GET CURRENT SETTINGS
# ==========================================

@router.get(
    "",
    response_model=AppSettings,
)
def get_settings():

    return execute_settings_operation(
        settings_service.get_settings
    )


# ==========================================
# GET DEFAULT SETTINGS
# ==========================================

@router.get(
    "/defaults",
    response_model=AppSettings,
)
def get_defaults():

    return get_default_settings()


# ==========================================
# SAVE SETTINGS
# ==========================================

@router.post(
    "",
    response_model=AppSettings,
    dependencies=[
        Depends(require_settings_header)
    ],
)
def save_settings(
    payload: SaveSettingsRequest,
):

    # Keep validation and persistence within
    # one service lock to prevent update races.

    with settings_service.lock:

        current = execute_settings_operation(
            settings_service.get_settings
        )

        old_retention = (
            current.storage.retention_days
        )

        new_retention = (
            payload.settings.storage.retention_days
        )

        if (
            new_retention < old_retention
            and not payload.confirm_retention_reduction
        ):

            raise HTTPException(
                status_code=409,
                detail=(
                    "Reducing retention requires "
                    "explicit confirmation."
                ),
            )

        return execute_settings_operation(
            settings_service.save_settings,
            payload.settings,
        )


# ==========================================
# RESET SETTINGS
# ==========================================

@router.post(
    "/reset",
    response_model=AppSettings,
    dependencies=[
        Depends(require_settings_header)
    ],
)
def reset_settings(
    payload: ResetSettingsRequest,
):

    if payload.confirmed is not True:

        raise HTTPException(
            status_code=403,
            detail=(
                "Confirm the settings reset "
                "before continuing."
            ),
        )

    return execute_settings_operation(
        settings_service.reset_settings
    )
