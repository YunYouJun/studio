"""Reusable Rig QA Gate CLI for 2.5D/3D still-motion layered character rigs."""

import argparse
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage


def resolve_base_dir(rig_path: Path, rig: dict, explicit_base: str | None) -> Path:
    if explicit_base:
        return Path(explicit_base).resolve()
    sample_files = [l.get('file') for l in rig.get('layers', []) if l.get('file')]
    sample_rel = sample_files[0] if sample_files else None
    cur = rig_path.resolve().parent
    for _ in range(6):
        if sample_rel and (cur / sample_rel).exists():
            return cur
        if cur.parent == cur:
            break
        cur = cur.parent
    return rig_path.resolve().parent


def load_rgba(path: Path) -> Image.Image:
    if not path.exists():
        raise SystemExit(f'QA FAIL: missing referenced image file: {path}')
    with Image.open(path) as im:
        return im.convert('RGBA')


def make_checker(w: int, h: int, sq: int = 24) -> Image.Image:
    yy, xx = np.mgrid[0:h, 0:w]
    pat = (((xx // sq) + (yy // sq)) % 2)
    bg = np.zeros((h, w, 4), dtype=np.uint8)
    bg[pat == 0] = [24, 30, 44, 255]
    bg[pat == 1] = [36, 44, 62, 255]
    return Image.fromarray(bg, mode='RGBA')


def rotate_around(img: Image.Image, angle_deg: float, pivot_uv: tuple[float, float]) -> Image.Image:
    px = pivot_uv[0] * img.width
    py = pivot_uv[1] * img.height
    return img.rotate(angle_deg, resample=Image.Resampling.BICUBIC, center=(px, py))


def parse_csv(value: str | None) -> list[str]:
    if not value:
        return []
    return [item.strip() for item in value.split(',') if item.strip()]


def main() -> None:
    parser = argparse.ArgumentParser(description='Validate still-motion rig.json topology, connectivity, and occlusion.')
    parser.add_argument('--rig', required=True, help='Path to rig.json')
    parser.add_argument('--out', required=True, help='Output directory for QA proofs & report')
    parser.add_argument('--base', default=None, help='Asset root directory resolving relative file paths in rig.json')
    parser.add_argument('--prop-layer', default=None, help='Rigid crossing prop layer id to check continuity on (e.g. staff_complete)')
    parser.add_argument('--single-cc', default=None, help='Comma-separated layer ids that must each have strictly 1 connected component (e.g. hand_grip)')
    parser.add_argument('--head-layers', default=None, help='Comma-separated head layer ids to check against prop leakage (e.g. head_cool,head_overdrive)')
    parser.add_argument('--head-angle', type=float, default=9.0, help='1.5x extreme head rotation angle in degrees')
    parser.add_argument('--prop-angle', type=float, default=-7.5, help='1.5x extreme prop rotation angle in degrees')
    args = parser.parse_args()

    rig_path = Path(args.rig).resolve()
    if not rig_path.exists():
        raise SystemExit(f'QA FAIL: rig.json not found at {rig_path}')
    rig = json.loads(rig_path.read_text(encoding='utf-8'))
    base_dir = resolve_base_dir(rig_path, rig, args.base)
    out_dir = Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    layers_sorted = sorted(rig.get('layers', []), key=lambda x: x.get('renderOrder', 0))
    if not layers_sorted:
        raise SystemExit('QA FAIL: rig.json contains no layers')

    loaded: dict[str, Image.Image] = {}
    W, H = rig.get('charSize', [0, 0])
    for layer in layers_sorted:
        lid = layer['id']
        img = load_rgba(base_dir / layer['file'])
        if W == 0 or H == 0:
            W, H = img.size
        elif img.size != (W, H):
            raise SystemExit(f'QA FAIL: layer "{lid}" size {img.size} != rig.charSize {(W, H)}')
        loaded[lid] = img

    report: dict = {
        'rig': str(rig_path),
        'baseDir': str(base_dir),
        'charSize': [W, H],
        'layerCount': len(layers_sorted),
        'gates': {},
    }

    # Gate 1: Crossing rigid prop continuity check
    if args.prop_layer:
        if args.prop_layer not in loaded:
            raise SystemExit(f'QA FAIL: --prop-layer "{args.prop_layer}" not in rig.json')
        p_arr = np.asarray(loaded[args.prop_layer], dtype=np.uint8)
        yy, xx = np.mgrid[0:H, 0:W]
        labeled, cnt = ndimage.label(p_arr[..., 3] > 0, structure=np.ones((3, 3), dtype=int))
        if cnt == 0:
            raise SystemExit(f'QA FAIL [{args.prop_layer}]: zero opaque pixels')
        sizes = np.bincount(labeled.ravel())
        sizes[0] = 0
        main_id = int(np.argmax(sizes))
        main_mask = labeled == main_id
        ys, xs = np.where(main_mask)
        span_w = int(xs.max() - xs.min() + 1)
        span_h = int(ys.max() - ys.min() + 1)

        dist_main = ndimage.distance_transform_edt(~main_mask)
        stray_ids = []
        for cid in range(1, cnt + 1):
            if cid == main_id:
                continue
            cmask = labeled == cid
            in_upper_tip = np.all((xx[cmask] > 0.78 * W) & (yy[cmask] < 0.35 * H))
            if not (in_upper_tip and float(np.min(dist_main[cmask])) <= 60.0):
                stray_ids.append(int(cid))

        if span_w < 0.50 * W or span_h < 0.50 * H or stray_ids:
            raise SystemExit(
                f'QA FAIL [{args.prop_layer}]: span=({span_w}x{span_h}) canvas=({W}x{H}), '
                f'cc_count={cnt}, stray_ids={stray_ids}'
            )
        report['gates']['propLayer'] = {
            'id': args.prop_layer,
            'ccCount': int(cnt),
            'mainSpan': [span_w, span_h],
        }

    # Gate 2: Single connected component check (e.g. hand_grip)
    single_results = {}
    for lid in parse_csv(args.single_cc):
        if lid not in loaded:
            raise SystemExit(f'QA FAIL: --single-cc "{lid}" not in rig.json')
        arr = np.asarray(loaded[lid], dtype=np.uint8)
        _, cnt = ndimage.label(arr[..., 3] > 0, structure=np.ones((3, 3), dtype=int))
        if cnt != 1:
            raise SystemExit(f'QA FAIL [{lid}]: expected 1 connected component, got {cnt}')
        single_results[lid] = {'ccCount': int(cnt)}
    if single_results:
        report['gates']['singleCc'] = single_results

    # Gate 3: Ear-behind prop leakage check across specified head layers
    head_ids = parse_csv(args.head_layers)
    if args.prop_layer and head_ids:
        p_arr = np.asarray(loaded[args.prop_layer], dtype=np.uint8)
        yy, xx = np.mgrid[0:H, 0:W]
        ear_zone = (xx > 0.74 * W) & (yy < 0.35 * H) & (p_arr[..., 3] > int(0.45 * 255))
        exp_zone = (xx > 0.78 * W) & (yy < 0.33 * H) & (p_arr[..., 3] > int(0.45 * 255))
        zone_px = int(np.sum(ear_zone))
        exp_px = int(np.sum(exp_zone))
        if zone_px == 0 or exp_px == 0:
            raise SystemExit('QA FAIL [leakage]: exposed upper-right prop zone has 0 pixels')

        head_leak = {}
        for hid in head_ids:
            if hid not in loaded:
                raise SystemExit(f'QA FAIL: --head-layers "{hid}" not in rig.json')
            h_arr = np.asarray(loaded[hid], dtype=np.uint8)
            exp_overlap = float(np.sum(h_arr[exp_zone, 3] > int(0.20 * 255))) / exp_px
            cyan_mask = (h_arr[..., 3] > int(0.20 * 255)) & (h_arr[..., 2].astype(np.int16) - h_arr[..., 0].astype(np.int16) > 25)
            cyan_overlap = float(np.sum(cyan_mask[ear_zone])) / zone_px
            if exp_overlap >= 0.01 or cyan_overlap >= 0.01:
                raise SystemExit(
                    f'QA FAIL [Spear Leakage on {hid}]: exposed={exp_overlap:.4%}, cyan_residue={cyan_overlap:.4%} (must be < 1.0%)'
                )
            head_leak[hid] = {
                'exposedPct': round(exp_overlap * 100.0, 4),
                'cyanResiduePct': round(cyan_overlap * 100.0, 4),
            }
        report['gates']['headLeakage'] = head_leak

    # Generate proof visuals: layers_grid.png, reassembled.png, extreme_pose.png
    pw = 260
    ph = max(260, round(pw * H / W))
    checker = make_checker(pw, ph, 16)
    visible_default = []
    seen_expr_groups: set[str] = set()
    for layer in layers_sorted:
        expr = layer.get('expr')
        if expr in ('eyes_closed', 'overdrive', 'open_mouth'):
            continue
        visible_default.append(layer)
        if expr:
            seen_expr_groups.add(expr)

    grid = Image.new('RGBA', (pw * len(layers_sorted), ph), (16, 20, 30, 255))
    dg = ImageDraw.Draw(grid)
    for idx, layer in enumerate(layers_sorted):
        cell = checker.copy()
        cell.alpha_composite(loaded[layer['id']].resize((pw, ph), Image.Resampling.LANCZOS))
        grid.paste(cell, (idx * pw, 0))
        dg.text((idx * pw + 8, 8), f"{layer['renderOrder']}:{layer['id']}", fill=(220, 240, 255, 255))
    grid.save(out_dir / 'layers_grid.png')

    reasm = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for layer in visible_default:
        reasm.alpha_composite(loaded[layer['id']])
    reasm_view = make_checker(W, H, 28)
    reasm_view.alpha_composite(reasm)
    reasm_view.resize((720, round(720 * H / W)), Image.Resampling.LANCZOS).save(out_dir / 'reassembled.png')

    pivots = rig.get('pivots', {})
    neck_uv = tuple(pivots.get('neck', [0.5, 0.48]))
    staff_uv = tuple(pivots.get('staffPivot', pivots.get('shoulderLeft', [0.25, 0.58])))
    extreme = make_checker(W, H, 28)
    for layer in visible_default:
        img = loaded[layer['id']]
        parent = layer.get('parent', 'torso')
        if parent in ('head', 'ahoge'):
            ang = args.head_angle * (1.4 if parent == 'ahoge' else 1.0)
            img = rotate_around(img, ang, neck_uv)
        elif parent == 'staff':
            img = rotate_around(img, args.prop_angle, staff_uv)
        extreme.alpha_composite(img)
    extreme.resize((720, round(720 * H / W)), Image.Resampling.LANCZOS).save(out_dir / 'extreme_pose.png')

    (out_dir / 'qa-report.json').write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'QA PASS: {json.dumps(report["gates"], ensure_ascii=False)}')


if __name__ == '__main__':
    main()
