#!/usr/bin/env python3
"""마이 키친 단품 썸네일(thumbs_single/) 생성 스크립트.

아이템샵·옷장·배치 중 칸은 "그 아이템 하나만" 보여야 해요.
기존 thumbs/<id>.webp 는 다른 머리·표정까지 합쳐진 코디 이미지여서
단품 카드에서 세트처럼 보였어요. 여기서는 파츠 원본(parts/)만 잘라
정사각 256px 단품 썸네일을 만듭니다. (parts/ 원본은 수정하지 않아요.)

- 옷(outfit): parts/<id>_stand.webp 에서 민머리 머리 부분을 지우고
  목선 아래 옷·팔·다리·신발만 남겨 쇼핑몰 옷 단품처럼 잘라요.
- 머리(hair): parts/<id>.webp (머리 파츠만)
- 표정(face): parts/<id>.webp (눈·입 파츠만)
- 배경(bg)은 기존 thumbs/<id>_sq.webp 를 그대로 써요.

사용: python3 scripts/build_mykitchen_single_thumbs.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
PARTS = ROOT / "assets" / "mykitchen" / "parts"
OUT = ROOT / "assets" / "mykitchen" / "thumbs_single"

SIZE = 256
ALPHA_MIN = 16
# v256: 옷 단품 썸네일 bbox — 알파 40 초과 픽셀이 행·열마다 3개 이상인 범위만 '옷 본체'로 봐요.
#       (머리 지우기 뒤 남는 희미한 잔여 픽셀·가장자리 안티앨리어스에 bbox가 끌려가지 않게)
BBOX_ALPHA = 40
BBOX_MIN_PIXELS = 3
OUTFIT_PAD = 0.02

# 머리(민머리) 영역: base_stand 의 머리 실루엣을 기준으로 하고,
# 파츠마다 1~3px 어긋난 윤곽까지 지우도록 3px 부풀려요.
HEAD_Y_LIMIT = 176
HEAD_DILATE = 7  # MaxFilter(7) = 3px 확장

# 오리 우주복은 후드가 옷에 붙어 있어요. 후드는 남기고 후드 안 민머리 얼굴만 비워요.
HOOD_OUTFITS = {"outfit_02_duck_romper"}
SKIN_DIFF_LIMIT = 60  # base_stand 머리색과 이만큼 비슷하면 '민머리 피부'로 봐요


def base_head_core():
    base = np.array(Image.open(PARTS / "base_stand.webp").convert("RGBA"))
    head = base[:, :, 3] > ALPHA_MIN
    head[HEAD_Y_LIMIT:, :] = False
    return head


def base_head_mask():
    core = base_head_core()
    m = Image.fromarray((core * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(HEAD_DILATE))
    return np.array(m) > 0


def content_bbox(rgba: Image.Image, alpha: int = BBOX_ALPHA, min_pixels: int = BBOX_MIN_PIXELS):
    """알파 > alpha 인 픽셀이 행·열마다 min_pixels 개 이상인 범위만 잘라요."""
    a = np.array(rgba)[:, :, 3] > alpha
    rows = np.where(a.sum(axis=1) >= min_pixels)[0]
    cols = np.where(a.sum(axis=0) >= min_pixels)[0]
    if len(rows) == 0 or len(cols) == 0:
        return rgba.getbbox()
    return (int(cols[0]), int(rows[0]), int(cols[-1]) + 1, int(rows[-1]) + 1)


def fit_square(rgba: Image.Image, pad: float, bbox=None) -> Image.Image:
    """알파가 있는 부분만 잘라 정사각 가운데에 놓고 SIZE 로 줄여요."""
    bbox = bbox or rgba.getbbox()
    if not bbox:
        raise ValueError("빈 이미지")
    crop = rgba.crop(bbox)
    w, h = crop.size
    side = int(round(max(w, h) * (1 + pad * 2)))
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.alpha_composite(crop, ((side - w) // 2, (side - h) // 2))
    return canvas.resize((SIZE, SIZE), Image.LANCZOS)


def erase_head(im, head_mask):
    im = im.copy()
    opaque = im[:, :, 3] > ALPHA_MIN
    im[head_mask & opaque, 3] = 0
    return im


def outfit_thumb(path: Path, head_mask, head_core, base_rgba) -> Image.Image:
    im = np.array(Image.open(path).convert("RGBA")).astype(np.int16)
    item_id = path.stem[: -len("_stand")]
    if item_id in HOOD_OUTFITS:
        # 후드가 머리를 감싸고 있어서 부푼 마스크로 지우면 후드가 잘려요.
        # 원래 머리 안쪽의 피부색 픽셀만 지워 후드를 통째로 남겨요.
        opaque = im[:, :, 3] > ALPHA_MIN
        diff = np.abs(im[:, :, :3] - base_rgba[:, :, :3]).sum(axis=2)
        im[head_core & opaque & (diff <= SKIN_DIFF_LIMIT), 3] = 0
    else:
        im = erase_head(im, head_mask)
    out = Image.fromarray(im.astype(np.uint8))
    return fit_square(out, pad=OUTFIT_PAD, bbox=content_bbox(out))


def simple_thumb(path: Path, pad: float) -> Image.Image:
    return fit_square(Image.open(path).convert("RGBA"), pad=pad)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    head_core = base_head_core()
    head_mask = base_head_mask()
    base_rgba = np.array(Image.open(PARTS / "base_stand.webp").convert("RGBA")).astype(np.int16)

    made = {"outfit": 0, "hair": 0, "face": 0}
    for path in sorted(PARTS.glob("outfit_*_stand.webp")):
        img = outfit_thumb(path, head_mask, head_core, base_rgba)
        img.save(OUT / f"{path.stem[:-len('_stand')]}.webp", "WEBP", quality=90, method=6)
        made["outfit"] += 1
    # 기본 몸(체크 무늬 기저귀 차림)은 base_stand.webp 가 원본이에요.
    base_out = Image.fromarray(erase_head(base_rgba, head_mask).astype(np.uint8))
    fit_square(base_out, pad=OUTFIT_PAD, bbox=content_bbox(base_out)).save(
        OUT / "outfit_base.webp", "WEBP", quality=90, method=6)
    made["outfit"] += 1
    for path in sorted(PARTS.glob("hair_*.webp")):
        if "__duck_" in path.stem:
            continue
        img = simple_thumb(path, pad=0.07)
        img.save(OUT / f"{path.stem}.webp", "WEBP", quality=90, method=6)
        made["hair"] += 1
    for path in sorted(PARTS.glob("face_*.webp")):
        img = simple_thumb(path, pad=0.14)
        img.save(OUT / f"{path.stem}.webp", "WEBP", quality=90, method=6)
        made["face"] += 1
    print("created", made, "->", OUT)


if __name__ == "__main__":
    main()
