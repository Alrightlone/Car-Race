"""Rebuild the Yungu road circuit from hand-fitted tangencies in the campus model.
Run with Python 3, NumPy and SciPy. No user or machine paths are embedded.
The geometry follows the east/up/south metre frame of Tesla-SHT/westlake-yungu-3d
06ec68f16b677fafffaa212f86143764e2c42039. The original model is by Open Campus 3D · Yungu Campus, CC BY-SA 4.0. Road alignments
are adapted from © OpenStreetMap contributors, https://www.openstreetmap.org/copyright (ODbL 1.0). This is a fictional race, not a navigation track.
"""

from pathlib import Path
import json
import numpy as np
from scipy.ndimage import gaussian_filter1d

root = Path(__file__).resolve().parents[1] / "campus"


def resample(p, step=0.25):
    p = np.vstack([p, p[0]])
    p = p[np.r_[True, np.linalg.norm(np.diff(p, axis=0), axis=1) > 1.0e-5]]
    t = np.r_[0, np.linalg.norm(np.diff(p, axis=0), axis=1).cumsum()]
    out = np.linspace(0, t[-1], round(t[-1] / step), endpoint=False)
    return np.column_stack([np.interp(out, t, c) for c in p.T]), t[-1]


def smooth(q, sigma):
    return gaussian_filter1d(q, sigma, axis=0, mode="wrap")


def stations(q):
    """Sample a closed, planar arc-length parameterization with no duplicate seam."""
    q, d = resample(q, 0.7)
    n = len(q)
    ds = d / n
    T = np.arange(n) * ds
    unit = np.roll(q, -1, axis=0) - np.roll(q, 1, axis=0)
    unit /= np.linalg.norm(unit, axis=1)[:, None]
    right = unit[:, [1, 0]] * [-1, 1]
    curve = np.sum(
        (np.roll(unit, -1, axis=0) - np.roll(unit, 1, axis=0)) * right, axis=1
    ) / (2 * ds)
    return q, T, ds, d, right, curve


# Design coordinates are in metres and follow the original glTF.
# Each tuple is east, south, and the target fillet radius. The new course
# sweeps northwest of the research buildings along the water ring instead
# of following the narrow service streets at every corner.
control_points = [
    (0, -116.9, 130),
    (47, -114.0, 111),
    (83, -91, 86),
    (124, -25, 61),
    (318, -25, 185),
    (533, -13, 72),
    (537, 153, 230),
    (528, 294, 88),
    (395, 294, 196),
    (255, 294, 78),
    (236, 415, 58),
    (-283.3, 416, 51.5),
    (-272.6, 345, 146),
    (-256.4, 276, 140),
    (-255.6, 214, 137),
    (-220.65, 112, 65),
    (-281, 50, 70),
    (-273, -63, 132),
    (-259, -140, 64),
    (-179, -136, 90),
    (-123, -124, 99),
    (-78, -95, 74),
    (-32, -115, 110),
]


def fillet(poly):
    """Trim adjacent straight segments, fit tangent arcs, and ease changes in steering."""
    a = np.array(poly)
    p = a[:, :2]
    r = a[:, 2].copy()
    e = np.roll(p, -1, axis=0) - p
    l = np.linalg.norm(e, axis=1)
    e /= l[:, None]
    f = np.roll(e, 1, axis=0)
    ang = np.arctan2(f[:, 0] * e[:, 1] - f[:, 1] * e[:, 0], (f * e).sum(axis=1))
    u = np.tan(np.abs(ang) * 0.5)
    # Limit both ends together on bends too close for the target radii.
    for _ in range(4):
        d = r * u
        s = np.minimum(1, 0.995 * l / (d + np.roll(d, -1)))
        r *= np.minimum(s, np.roll(s, 1))
    path = []
    for i, c in enumerate(p):
        off = f[i] * r[i] * u[i]
        side = np.array([-f[i, 1], f[i, 0]]) * np.sign(ang[i]) * r[i]
        center = c - off + side
        t = np.linspace(0, ang[i], 2 + int(abs(ang[i]) * r[i] / 0.18))
        ca = np.cos(t)
        sa = np.sin(t)
        path.extend(
            center - np.c_[ca * side[0] - sa * side[1], sa * side[0] + ca * side[1]]
        )
    q, _ = resample(np.array(path))
    q = smooth(q, 7.1 / 0.25)
    q = np.roll(
        q, -np.argmin(np.linalg.norm(q - np.array([0, -114.7]), axis=1)), axis=0
    )
    return q


def build():
    q, s, step, length, _, curve = stations(fillet(control_points))

    def ease(a, b):
        v = np.clip((s - a) / (b - a), 0, 1)
        return v * v * (3 - 2 * v)

    # These are the actual top elevations of the race-only surface.
    # Both 98 m approaches to the eastern canal clear its original railing,
    # whose highest point is at +1.716 m. Peak grade is 2.6 percent.
    y = 0.205 + 1.695 * ease(202, 300) * (1 - ease(384, 482))
    # Half-width includes the vehicle. Ease off around the conference podium,
    # the C1-C16 gap and the C12-C18 residential street.
    widths = np.full(len(q), 7.1)
    for start, entry, exit, end, cut in [
        (1130, 1195, 1280, 1340, 0.45),
        (1600, 1692, 1727, 1760, 0.86),
        (1727, 1790, 1840, 1900, 1.45),
    ]:
        widths -= cut * ease(start, entry) * (1 - ease(exit, end))
    sections = [
        (0, "学术环"),
        (76, "学术会堂"),
        (196, "东岸林间"),
        (298, "水环东桥"),
        (389, "体育馆"),
        (648, "田径场"),
        (908, "东区球场"),
        (1039, "东南水岸"),
        (1152, "学术交流中心"),
        (1320, "南门广场"),
        (1570, "西南长弯"),
        (1737, "西区书院"),
        (1883, "西岸水环"),
        (2080, "科研楼西侧"),
        (2315, "图书中心"),
    ]
    assert abs(curve).max() < 1 / 50 and abs(np.diff(widths)).max() < 0.04
    assert widths.min() >= 5.64 and np.max(abs(np.diff(y))) / step < 0.027
    route = dict(
        length=length,
        step=step,
        points=np.c_[q[:, 0], y, q[:, 1]].round(4).tolist(),
        widths=widths.round(3).tolist(),
        sections=[dict(at=at, name=name) for at, name in sections],
    )
    (root / "route.json").write_text(
        json.dumps(route, separators=(",", ":"), ensure_ascii=False) + "\n"
    )
    print(
        f"{len(q)} stations, {length:.3f} m, minimum radius {1/abs(curve).max():.2f} m"
    )
    print(f"Envelope half-width {widths.min():.2f}–{widths.max():.2f} m")


if __name__ == "__main__":
    build()
