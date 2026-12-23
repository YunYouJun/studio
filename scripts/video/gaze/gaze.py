import itertools
import math
from pathlib import Path

import bpy as b
from mathutils import Matrix

s = b.context.scene
O = s.objects
head = O["HeadEnamel"]
face = [
    o
    for o in O
    if o.name.endswith("Enamel")
    and any(k in o.name for k in ["Head", "Eye", "Lid", "Mane", "Crest", "Silk"])
]
cast = face + [
    o
    for o in O
    if o.name.startswith("Tide")
    or o.name in ["Sphere", "Sphere.001", "Sphere.016", "Sphere.017", "BodyEnamel"]
    or ("Digit" in o.name or "Paw" in o.name)
    and o.name.endswith("Enamel")
]


def beat(f, *pairs):
    for (a, x), (c, y) in itertools.pairwise(pairs):
        if f <= c:
            t = max(0, (f - a) / (c - a))
            return x + (y - x) * t * t * (3 - 2 * t)
    return pairs[-1][1]


poses = {}
for f in range(1, 217):
    s.frame_set(f)
    poses[f] = (
        {o: o.matrix_world.copy() for o in face},
        s.camera.matrix_world.translation.copy(),
    )
for o in face:
    if not o.name.startswith("Eye"):
        continue
    o.shape_key_add(name="Rest")
    selected = {
        i
        for p in o.data.polygons
        if o.data.materials[p.material_index].name
        in ["Opal", "Iris", "Obsidian", "Champagne"]
        for i in p.vertices
    }
    for name, axis in [("Track", "Z"), ("Lift", "X")]:
        key = o.shape_key_add(name=name, from_mix=False)
        key.slider_min = -1
        for i in selected:
            v = key.data[i].co
            v[:] = Matrix.Rotation(0.215 if axis == "Z" else -0.21, 3, axis) @ v
rot = lambda deg, ax: Matrix.Rotation(math.radians(deg), 4, ax)
tr = Matrix.Translation
last = {}
for f, (pose, cam) in poses.items():
    H = pose[head]
    q = H.to_scale().x
    # Stage the whole character's weight before leading with the chin.
    drop = beat(
        f,
        (1, 0),
        (11, -0.16),
        (21, 0.11),
        (31, 0),
        (106, 0),
        (117, -0.29),
        (121, -0.25),
        (136, 0.20),
        (147, 0.07),
        (156, 0),
        (179, 0),
        (193, -0.053),
        (206, 0.052),
        (216, 0.022),
    )
    push = beat(
        f,
        (1, 0),
        (12, 0.12),
        (25, 0),
        (110, 0),
        (119, 0.25),
        (136, -0.19),
        (155, 0),
        (175, 0),
        (201, -0.19),
        (216, -0.16),
    )
    for o in cast:
        o.delta_location = (0, push, drop)
        o.keyframe_insert(data_path="delta_location", frame=f)
    pitch = beat(
        f,
        (1, 0),
        (11, 10),
        (19, -5),
        (30, 0),
        (103, 0),
        (115, 12),
        (119, 10),
        (129, -4),
        (138, 10),
        (143, 2),
        (148, -7),
        (157, 0),
        (177, 0),
        (192, 4),
        (202, -8),
        (211, -6),
        (216, -6),
    )
    yaw = beat(
        f,
        (1, 0),
        (12, -4),
        (28, 0),
        (114, 0),
        (125, 5),
        (138, -12),
        (147, -3),
        (173, 0),
        (185, 5),
        (195, 5),
        (207, 11),
        (216, 13),
    )
    roll = beat(
        f,
        (1, 0),
        (13, 4),
        (23, 0),
        (112, 0),
        (122, -5),
        (142, 4),
        (157, 0),
        (180, 0),
        (192, -4),
        (205, -6),
        (216, -2),
    )
    rise = beat(
        f,
        (1, 0),
        (11, -0.085),
        (20, 0.06),
        (29, 0),
        (110, 0),
        (117, -0.105),
        (135, 0.09),
        (148, 0.065),
        (157, 0),
        (183, 0),
        (192, -0.06),
        (206, 0.06),
        (216, 0.025),
    )
    M = (
        H
        @ tr((0, 0, rise))
        @ rot(yaw, "Z")
        @ rot(roll, "Y")
        @ rot(pitch, "X")
        @ H.inverted()
    )
    target = (tr((0, push, drop)) @ M @ H).inverted() @ cam
    lock = beat(f, (1, 0), (169, 0), (179, 0.64), (190, 0.3), (198, 1), (216, 1))
    gaze = beat(
        f,
        (1, 0),
        (8, -0.51),
        (14, -0.55),
        (23, 0),
        (108, 0),
        (115, 0.46),
        (130, 0.21),
        (146, 0),
        (171, 0),
        (182, 0.18),
        (194, 0),
    )
    up = beat(
        f,
        (1, 0),
        (9, -0.43),
        (15, 0.58),
        (24, 0),
        (106, 0),
        (113, -0.38),
        (119, 0.7),
        (136, 0.4),
        (150, 0),
        (175, 0),
        (190, -0.36),
        (199, 0.13),
        (206, 0),
    )
    for o in face:
        mat = M @ pose[o]
        loc, quat, scale = mat.decompose()
        if o in last and last[o].dot(quat) < 0:
            quat.negate()
        last[o] = quat.copy()
        o.location = loc
        o.rotation_quaternion = quat
        for p in ["location", "rotation_quaternion"]:
            o.keyframe_insert(data_path=p, frame=f)
        if o.name.startswith("Eye"):
            scale.z *= beat(
                f,
                (1, 1),
                (11, 0.77),
                (17, 1),
                (109, 1),
                (117, 0.69),
                (124, 1),
                (139, 0.93),
                (155, 1),
                (180, 0.96),
                (194, 1),
                (204, 1.018),
                (216, 1),
            )
            o.scale = scale
            o.keyframe_insert(data_path="scale", frame=f)
            for name, val in [
                (
                    "Track",
                    gaze
                    + lock
                    * (
                        target.x / -target.y * 2.35
                        + (0.13 if "EyeL" in o.name else -0.13)
                    ),
                ),
                ("Lift", up + lock * (target.z / -target.y * 2.2 + 0.035)),
            ]:
                k = o.data.shape_keys.key_blocks[name]
                k.value = max(-0.85, min(0.85, val))
                k.keyframe_insert(data_path="value", frame=f)
for f, label in [
    (11, "Gather"),
    (117, "Coil"),
    (139, "Rise"),
    (194, "Bow"),
    (206, "Meet gaze"),
]:
    s.timeline_markers.new(label, frame=f)
s.frame_set(1)
b.ops.wm.save_as_mainfile(filepath=str(Path.cwd() / "Gaze.blend"), compress=True)
