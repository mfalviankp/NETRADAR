from fastapi import APIRouter

from app.collectors.wifi_collector import get_wifi_information
from app.collectors.network_collector import get_network_configuration


router = APIRouter(
    prefix="/api/network",
    tags=["Network Intelligence"]
)


@router.get("/wifi")
def wifi_information():
    """Menampilkan informasi koneksi Wi-Fi aktual."""

    return get_wifi_information()


@router.get("/configuration")
def network_configuration():
    """Menampilkan konfigurasi jaringan Wi-Fi."""

    return get_network_configuration()
