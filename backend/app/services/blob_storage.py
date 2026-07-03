import re
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

from azure.storage.blob import (
    BlobServiceClient,
    ContainerClient,
    BlobSasPermissions,
    ContentSettings,
    generate_blob_sas,
)

from app.config import settings

_sas_url = settings.AZURE_STORAGE_SAS_URL
_conn_str = settings.AZURE_STORAGE_CONNECTION_STRING

# Parse the SAS URL to understand its scope
_parsed = urlparse(_sas_url) if _sas_url else None
_sas_is_container_level = bool(_parsed and _parsed.path.strip("/"))
_sas_account_url = f"{_parsed.scheme}://{_parsed.netloc}" if _parsed else ""
_sas_token = _parsed.query if _parsed else ""

# For container-level SAS: container name from path, prefixes substitute for separate containers
_sas_container_name = _parsed.path.strip("/") if _parsed else ""

# Prefix map — used when working with a single container (container-level SAS)
_PREFIXES = {
    "snapshot": "snapshots",
    "resume": "resumes",
    "audio": "audio",
}

# Container name map — used when working at account level (connection string or account SAS)
_CONTAINERS = {
    "snapshot": "snapshot-uploads",
    "resume": "resume-uploads",
    "audio": "audio-uploads",
}


def _container_client(container_key: str) -> ContainerClient:
    if _sas_url:
        if _sas_is_container_level:
            # Single container SAS — use the container directly
            return ContainerClient.from_container_url(_sas_url)
        # Account-level SAS — create a service client and get the container
        svc = BlobServiceClient(_sas_account_url, credential=_sas_token)
        return svc.get_container_client(_CONTAINERS[container_key])
    if _conn_str:
        svc = BlobServiceClient.from_connection_string(_conn_str)
        return svc.get_container_client(_CONTAINERS[container_key])
    raise RuntimeError(
        "No blob storage configured. Set AZURE_STORAGE_SAS_URL or AZURE_STORAGE_CONNECTION_STRING in .env."
    )


def _blob_name(container_key: str, name: str) -> str:
    """Return the full blob name — includes prefix when using a shared container."""
    if _sas_is_container_level:
        return f"{_PREFIXES[container_key]}/{name}"
    return name


def upload(container_key: str, blob_name: str, data: bytes, content_type: str = "application/octet-stream") -> str:
    full_name = _blob_name(container_key, blob_name)
    cc = _container_client(container_key)
    cc.upload_blob(
        full_name,
        data,
        overwrite=True,
        content_settings=ContentSettings(content_type=content_type),
    )
    return full_name  # store this as image_path / audio_path / resume_path in DB


def sas_url(container_key: str, stored_blob_name: str, expires_minutes: int = 60) -> str:
    """Return a URL the browser can use to fetch the blob directly."""
    if _sas_url:
        if _sas_is_container_level:
            # Construct: base container URL / blob name ? same SAS token
            return f"{_sas_account_url}/{_sas_container_name}/{stored_blob_name}?{_sas_token}"
        # Account-level SAS — construct blob URL with same token
        return f"{_sas_account_url}/{_CONTAINERS[container_key]}/{stored_blob_name}?{_sas_token}"

    # Connection string — generate a fresh short-lived SAS from account key
    parts: dict[str, str] = {}
    for seg in _conn_str.split(";"):
        if "=" in seg:
            k, _, v = seg.partition("=")
            parts[k] = v
    account_name = parts.get("AccountName", "")
    account_key = parts.get("AccountKey", "")
    expiry = datetime.now(timezone.utc) + timedelta(minutes=expires_minutes)
    token = generate_blob_sas(
        account_name=account_name,
        container_name=_CONTAINERS[container_key],
        blob_name=stored_blob_name,
        account_key=account_key,
        permission=BlobSasPermissions(read=True),
        expiry=expiry,
    )
    return f"https://{account_name}.blob.core.windows.net/{_CONTAINERS[container_key]}/{stored_blob_name}?{token}"


def delete(container_key: str, stored_blob_name: str) -> None:
    cc = _container_client(container_key)
    cc.delete_blob(stored_blob_name)


def safe_name(name: str) -> str:
    """Sanitize a candidate name for use as a blob path segment."""
    return re.sub(r"[^a-zA-Z0-9_-]", "_", name).strip("_") or "unknown"
