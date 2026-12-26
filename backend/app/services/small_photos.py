"""
Small copies of locally stored photos, for the album grid, cards and covers.

    <storage>/<event>/<id>.webp                      the photo (up to 1920px)
    <storage>/_sized/720/<event>/<id>.webp.webp      its small copy

They are made on upload, on first request, and (for older photos) quietly in
the background after a start. R2 photos have their own copies, see
frontend/src/lib/media.js.
"""

import asyncio
import logging
import os
import tempfile
from pathlib import Path
from typing import Optional

from PIL import Image, ImageOps

logger = logging.getLogger(__name__)

SMALL = "_sized/720"
BOX = (720, 1080)
QUALITY = 66
# Folders under storage that hold something other than album photos
NOT_PHOTOS = {"_sized", "selfies", "studios"}

# A small server: never resize more than two photos at once for visitors
_slots = asyncio.Semaphore(2)


def small_path(root: Path, relative: str) -> Path:
    return root / SMALL / f"{relative}.webp"


def is_album_photo(relative: str) -> bool:
    parts = Path(relative).parts
    return len(parts) > 1 and parts[0] not in NOT_PHOTOS and ".." not in parts


def make_small(root: Path, relative: str) -> Optional[Path]:
    """Create the small copy if it is missing. None if it can't be made."""
    if not is_album_photo(relative):
        return None
    target = small_path(root, relative)
    if target.is_file():
        return target
    source = root / relative
    if not source.is_file():
        return None
    tmp = None
    try:
        target.parent.mkdir(parents=True, exist_ok=True)
        with Image.open(source) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            im.thumbnail(BOX, Image.LANCZOS)
            # Written aside, then moved, so nobody is served half a file
            fd, tmp = tempfile.mkstemp(dir=target.parent, suffix=".tmp")
            with os.fdopen(fd, "wb") as f:
                im.save(f, "WEBP", quality=QUALITY, method=4)
        os.chmod(tmp, 0o644)
        os.replace(tmp, target)
        return target
    except Exception as e:
        logger.warning(f"No small copy for {relative}: {e}")
        if tmp and os.path.exists(tmp):
            os.unlink(tmp)
        return None


async def get_small(root: Path, relative: str) -> Optional[Path]:
    target = small_path(root, relative)
    if is_album_photo(relative) and target.is_file():
        return target
    async with _slots:
        return await asyncio.to_thread(make_small, root, relative)


def _missing(root: Path) -> list:
    return [rel for p in root.rglob("*.webp")
            if is_album_photo(rel := p.relative_to(root).as_posix()) and not small_path(root, rel).is_file()]


async def fill_in_missing(root: Path) -> None:
    """Make small copies for photos uploaded before they existed, gently."""
    try:
        todo = await asyncio.to_thread(_missing, root)
        if not todo:
            return
        logger.info(f"Making small copies of {len(todo)} photos")
        for rel in todo:
            await asyncio.to_thread(make_small, root, rel)
            await asyncio.sleep(0.1)
        logger.info("Small copies are ready")
    except asyncio.CancelledError:
        raise
    except Exception as e:
        logger.warning(f"Small copies stopped: {e}")
