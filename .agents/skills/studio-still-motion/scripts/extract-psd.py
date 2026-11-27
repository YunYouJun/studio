#!/usr/bin/env python3
"""Extract semantic RGBA PNG layers and a normalized layers.json manifest from a layered Live2D/illustration PSD."""

import argparse
import hashlib
import json
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from PIL import Image
    from psd_tools import PSDImage

DEFAULT_EXCLUDED_ROOTS = {'黑底', '白底', '背景', 'bg', 'background'}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def snapshot_visibility(psd) -> dict[int, bool]:
    vis: dict[int, bool] = {}

    def walk(node):
        vis[id(node)] = node.visible
        if node.is_group():
            for child in node:
                walk(child)

    for layer in psd:
        walk(layer)
    return vis


def hide_all(psd) -> None:
    def walk(node):
        node.visible = False
        if node.is_group():
            for child in node:
                walk(child)

    for layer in psd:
        walk(layer)


def set_visible_with_ancestors(node, ancestors) -> None:
    for anc in ancestors:
        anc.visible = True
    node.visible = True


def render_layers(psd, orig_vis: dict[int, bool], selector_fn, viewport: tuple[int, int, int, int], out_size: tuple[int, int]):
    from PIL import Image
    hide_all(psd)

    def walk(node, ancestors):
        matched = selector_fn(node, ancestors)
        if matched:
            set_visible_with_ancestors(node, ancestors)
            if node.is_group() and matched == 'orig_children':
                def enable_orig(sub, sub_anc):
                    if orig_vis[id(sub)]:
                        set_visible_with_ancestors(sub, sub_anc)
                        if sub.is_group():
                            for ch in sub:
                                enable_orig(ch, sub_anc + [sub])

                for ch in node:
                    enable_orig(ch, ancestors + [node])
                return
        if node.is_group():
            for ch in node:
                walk(ch, ancestors + [node])

    for layer in psd:
        walk(layer, [])

    img = psd.composite(viewport=viewport, force=True)
    if img.mode != 'RGBA':
        img = img.convert('RGBA')
    return img.resize(out_size, Image.Resampling.LANCZOS)


def in_group(anc, name: str) -> bool:
    return any(a.name == name for a in anc)


def parse_viewport(raw: str | None, psd) -> tuple[int, int, int, int]:
    if not raw:
        return (0, 0, psd.width, psd.height)
    parts = [int(x.strip()) for x in raw.split(',')]
    if len(parts) != 4:
        raise ValueError('--viewport must have 4 comma-separated integers: x0,y0,x1,y1')
    return (parts[0], parts[1], parts[2], parts[3])


def build_default_specs():
    return [
        ('hair_back', lambda n, anc: not anc and n.name == '后发' and 'orig_children'),
        ('lower_body', lambda n, anc: not anc and n.name == '裙子' and 'orig_children'),
        ('arm_left', lambda n, anc: (not anc and n.name == '袖子 左') or (in_group(anc, '双臂') and n.name in {'左手', '连接带 左', '上臂 左', '下臂 左', '透明袖子 左'})),
        ('arm_right', lambda n, anc: (not anc and n.name == '袖子 右') or (in_group(anc, '双臂') and n.name in {'右手', '连接带 右', '上臂 右', '下臂 右', '透明袖子 右'})),
        ('torso', lambda n, anc: not anc and n.name == '上衣' and 'orig_children'),
        ('ribbon_tie', lambda n, anc: not anc and n.name == '饰品' and 'orig_children'),
        ('head_base', lambda n, anc: (not anc and n.name in {'耳朵 左', '耳朵 右'}) or (not anc and n.name == '头部' and 'orig_children')),
        ('eyes_sclera', lambda n, anc: in_group(anc, '左眼') and n.name == '眼白'),
        ('eyes_pupils', lambda n, anc: in_group(anc, '左眼') and n.name in {'瞳孔 复杂', '附加', '高光'}),
        ('eyes_lashes', lambda n, anc: in_group(anc, '左眼') and n.name in {'眼睑', '睫毛3', '睫毛2', '睫毛 1'}),
        ('eyes_happy', lambda n, anc: not anc and n.name == '><眼'),
        ('mouth_smile', lambda n, anc: in_group(anc, '嘴') and n.name == 'smile'),
        ('mouth_open', lambda n, anc: in_group(anc, '嘴') and n.name == '张嘴'),
        ('hair_front_mid', lambda n, anc: in_group(anc, '刘海') and n.name in {'防漏色', '刘海 中', '眉毛 左', '眉毛 右'}),
        ('hair_front_left', lambda n, anc: in_group(anc, '刘海') and n.name in {'刘海 左', '左侧刘海'}),
        ('hair_front_right', lambda n, anc: in_group(anc, '刘海') and n.name in {'刘海 右', '右侧刘海'}),
        ('ahoge', lambda n, anc: in_group(anc, '刘海') and n.name == '呆毛'),
        ('hairpin', lambda n, anc: in_group(anc, '头饰') and n.name == '头饰1'),
    ]


def main() -> None:
    parser = argparse.ArgumentParser(description='Extract semantic RGBA layers from a character PSD for 2.5D still-motion.')
    parser.add_argument('--psd', required=True, type=Path, help='Path to source .psd file (read-only)')
    parser.add_argument('--out', required=True, type=Path, help='Target output project directory (e.g. .studio/videos/my-char)')
    parser.add_argument('--viewport', default=None, help='Crop viewport x0,y0,x1,y1 in PSD pixels (default: full PSD)')
    parser.add_argument('--width', type=int, default=1200, help='Output canvas width in pixels (default: 1200)')
    parser.add_argument('--character', default='character', help='Character identifier stored in layers.json')
    args = parser.parse_args()

    from PIL import Image
    from psd_tools import PSDImage

    psd = PSDImage.open(args.psd)
    orig_vis = snapshot_visibility(psd)
    viewport = parse_viewport(args.viewport, psd)
    vp_w = viewport[2] - viewport[0]
    vp_h = viewport[3] - viewport[1]
    out_w = args.width
    out_h = round(out_w * vp_h / vp_w)
    out_size = (out_w, out_h)

    layers_dir = args.out / 'assets' / 'layers'
    proof_dir = args.out / 'proof'
    layers_dir.mkdir(parents=True, exist_ok=True)
    proof_dir.mkdir(parents=True, exist_ok=True)

    ref_img = render_layers(
        psd,
        orig_vis,
        lambda n, anc: (not anc and n.name.lower() not in DEFAULT_EXCLUDED_ROOTS and orig_vis[id(n)]) and ('orig_children' if n.is_group() else True),
        viewport,
        out_size,
    )
    ref_img.save(proof_dir / 'reference_full.png')

    rendered: dict[str, Image.Image] = {}
    for key, sel in build_default_specs():
        img = render_layers(psd, orig_vis, sel, viewport, out_size)
        if img.getbbox() is not None:
            img.save(layers_dir / f'{key}.png')
            rendered[key] = img
            print(f'Extracted {key}.png ({out_w}x{out_h})')

    # Reassemble default layers for visual verification
    reassembled = Image.new('RGBA', out_size, (0, 0, 0, 0))
    for key in [
        'hair_back', 'lower_body', 'arm_left', 'arm_right', 'torso', 'ribbon_tie',
        'head_base', 'eyes_sclera', 'eyes_pupils', 'eyes_lashes', 'mouth_smile',
        'hair_front_mid', 'hair_front_left', 'hair_front_right', 'ahoge', 'hairpin',
    ]:
        if key in rendered:
            reassembled = Image.alpha_composite(reassembled, rendered[key])
    reassembled.save(proof_dir / 'reassembled_check.png')

    manifest = {
        'version': 'still-motion-layers/v1',
        'character': args.character,
        'source': {
            'path': str(args.psd),
            'sha256': sha256_file(args.psd),
            'psdSize': [psd.width, psd.height],
            'viewport': list(viewport),
        },
        'canvas': {'width': out_w, 'height': out_h},
        'layers': [{'id': k, 'file': f'assets/layers/{k}.png'} for k in rendered],
    }
    (args.out / 'assets' / 'layers.json').write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n')
    print(f'Wrote {args.out / "assets" / "layers.json"}')


if __name__ == '__main__':
    main()
