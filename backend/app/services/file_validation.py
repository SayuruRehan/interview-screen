from fastapi import HTTPException

# Magic bytes (file signatures) for accepted upload types
_MAGIC: dict[str, bytes] = {
    "pdf":  b"%PDF",
    "webm": b"\x1a\x45\xdf\xa3",  # EBML header (WebM / MKV)
    "ogg":  b"OggS",
    "wav":  b"RIFF",
    "mp3":  b"\xff\xfb",
    "mp4":  b"\x00\x00\x00",       # ftyp box partial match
    "jpg":  b"\xff\xd8\xff",
    "jpeg": b"\xff\xd8\xff",
}

MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB


def validate_upload(content: bytes, expected_ext: str, field: str = "file") -> None:
    """Validate a file upload by size and magic bytes (file header).

    Raises HTTPException (400/413/415) if validation fails.
    """
    if len(content) == 0:
        raise HTTPException(status_code=400, detail=f"{field}: file is empty")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail=f"{field}: file too large (max 50 MB)")

    magic = _MAGIC.get(expected_ext.lower())
    if magic and content[: len(magic)] != magic:
        raise HTTPException(
            status_code=415,
            detail=f"{field}: file content does not match expected type '{expected_ext}'",
        )
