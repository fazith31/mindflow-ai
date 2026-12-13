import time
from mindflow.services.llm_service import get_api_status

_BOOT_ASSET_VERSION = str(int(time.time()))


def mindflow_globals(request):
    """Expose safe runtime metadata and cache-busting asset version to all templates."""
    return {
        'api_status': get_api_status(),
        'asset_version': _BOOT_ASSET_VERSION,
    }
