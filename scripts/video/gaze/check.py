import json
from collections import defaultdict

import bpy as b
import numpy as np
from mathutils.bvhtree import BVHTree

s = b.context.scene
O = s.objects
obj = next(o for o in O if o.name.startswith("Tide"))
K = 40
N = 121
F = [tuple(p.vertices) for p in obj.data.polygons]
fore = F[: K * 36]
tail = [p for p in F if min(p) >= K * 66 and max(p) < N * K] + F[s["fanStart"] :]
targets = [
    o
    for o in O
    if (o.name.endswith("Enamel") and o.name != "PlinthEnamel")
    or o.name in ["Sphere", "Sphere.001", "Sphere.016", "Sphere.017"]
]
faces = {o.name: [tuple(p.vertices) for p in o.data.polygons] for o in targets}
hits = defaultdict(list)


def tree(P, F):
    return BVHTree.FromPolygons(P.tolist(), F)


def co(o):
    p = np.empty(len(o.data.vertices) * 3, "f")
    o.data.vertices.foreach_get("co", p)
    return p.reshape(-1, 3)


last = None
step = []
for f in range(1, 217):
    s.frame_set(f)
    dg = b.context.evaluated_depsgraph_get()
    P = co(obj.evaluated_get(dg)) + np.array(obj.matrix_world.translation)
    C = P[: K * N].reshape(N, K, 3).mean(1)
    if last is not None:
        step.append(float(np.max(np.linalg.norm(C - last, axis=1))))
    last = C
    tr = tree(P, tail)
    if tr.overlap(tree(P, F[s["legStart"] : s["legEnd"]])):
        hits["rear legs"].append(f)
    if tr.overlap(tree(P, fore)):
        hits["chest"].append(f)
    surf = tree(P, F[: K * 120])
    if any(abs(i // K - j // K) > 2 for i, j in surf.overlap(surf)):
        hits["fold"].append(f)
    for o in targets:
        M = np.array(o.matrix_world)
        v = co(o.evaluated_get(dg)) @ M[:3, :3].T + M[:3, 3]
        if tr.overlap(tree(v, faces[o.name])):
            hits[o.name].append(f)
print(dict(hits), max(step), np.argmax(step) + 2, flush=True)
with open("collision.json", "w") as report:
    json.dump(
        {
            "frames": 216,
            "tailStartsAtRing": 66,
            "torsoEndsAtRing": 35,
            "tailAndSpineHits": hits,
            "targets": [o.name for o in targets],
            "maxFrameStep": max(step),
        },
        report,
        indent=2,
    )
