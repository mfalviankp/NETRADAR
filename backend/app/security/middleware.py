from starlette.responses import JSONResponse
from starlette.datastructures import MutableHeaders

from app.security.config import (
    SECURITY_HEADERS,
)

from app.security.guards import (
    validate_access,
)


# ==========================================
# NETRADAR SECURITY MIDDLEWARE
# ==========================================

class LocalSecurityMiddleware:

    def __init__(self, app):

        self.app = app


    async def __call__(
        self,
        scope,
        receive,
        send,
    ):

        scope_type = scope["type"]


        # ==================================
        # PRESERVE APPLICATION LIFESPAN
        # ==================================

        if scope_type not in (
            "http",
            "websocket",
        ):

            await self.app(
                scope,
                receive,
                send,
            )

            return


        # ==================================
        # ACCESS VALIDATION
        # ==================================

        violation = validate_access(
            scope
        )

        if violation is not None:

            status_code, message = violation


            # Reject unauthorized WebSockets.

            if scope_type == "websocket":

                await send({
                    "type": "websocket.close",
                    "code": 1008,
                    "reason": "Local access required.",
                })

                return


            # Reject unauthorized HTTP requests.

            response = JSONResponse(

                status_code=status_code,

                content={
                    "detail": message,
                },

                headers=SECURITY_HEADERS,

            )

            await response(
                scope,
                receive,
                send,
            )

            return


        # ==================================
        # TRUSTED WEBSOCKET CONNECTION
        # ==================================

        if scope_type == "websocket":

            await self.app(
                scope,
                receive,
                send,
            )

            return


        # ==================================
        # SECURITY RESPONSE HEADERS
        # ==================================

        async def secure_send(message):

            if message["type"] == "http.response.start":

                headers = MutableHeaders(
                    scope=message
                )

                for name, value in SECURITY_HEADERS.items():

                    headers[name] = value

            await send(message)


        # ==================================
        # FORWARD TRUSTED HTTP REQUEST
        # ==================================

        await self.app(

            scope,

            receive,

            secure_send,

        )
