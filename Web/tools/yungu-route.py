"""Rebuild the Yungu road circuit from hand-fitted racing gates and campus survey data.
Run with Python 3, NumPy and SciPy. No user or machine paths are embedded.
The geometry follows the east/up/south metre frame of Tesla-SHT/westlake-yungu-3d
06ec68f16b677fafffaa212f86143764e2c42039. The original model and the floor
raster are by Open Campus 3D · Yungu Campus, CC BY-SA 4.0. Road alignments
are adapted from © OpenStreetMap contributors, https://www.openstreetmap.org/copyright (ODbL 1.0). This is a fictional race, not a navigation track.
"""

from pathlib import Path
import gzip
import json
import struct
import numpy as np
from scipy.ndimage import gaussian_filter1d

root = Path(__file__).resolve().parents[1] / "campus"
with gzip.open(root / "floor.gz", "rb") as archive:
    buf = archive.read()
_, w, h, X, Z, S = struct.unpack("<6i", buf[:24])
F = np.frombuffer(buf[24:], dtype=np.uint8).reshape(h, w)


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


def floor(q):
    return F[np.int32((q[..., 1] - Z) * S), np.int32((q[..., 0] - X) * S)]


# x east, z south, local turn-radius target. Samples in the northern bend
# hug the original academic ring. The inset in the eastern meadow passes
# between existing trunks, connecting the two unjoined carriageway ends.

control_points = []


def gate(*pts):
    control_points.extend(pts)


def academic_ring(u, v):
    gate(
        *[
            (114.7 * np.cos(t), 114.7 * np.sin(t), 15)
            for t in np.linspace(np.radians(u), np.radians(v), int(abs(v - u) / 5))
        ]
    )


academic_ring(-90, -22)
gate(
    (112.8, -25.3, 10),
    (137, -25.7, 18),
    (218.6, -25.1, 24),
    (232, -26.2, 36),
    (256, -30.15, 22),
    (267, -25.91, 10),
    (280, -25.67, 14),
    (330, -24.68, 14),
    (340, -24.57, 10),
    (357.2, -20.71, 20),
    (382.1, -16.84, 25),
    (438.53, -4.97, 28),
    (485, -3.73, 30),
    (505.12, -3.78, 9.25),
    (504.51, 17, 34),
    (505, 97.77, 34),
    (514.66, 138.35, 36),
    (511.81, 251.06, 28),
    (508.11, 259.58, 20),
    (503.27, 267.05, 30),
    (494.25, 276.16, 33),
    (490.79, 279.65, 29),
    (467.52, 292.25, 29),
    (389.78, 293.91, 30),
    (313.36, 293.5, 36),
    (253.11, 267.39, 30),
    (224, 259.66, 13),
    (214.4, 260.90, 11),
    (177.9, 261.65, 25),
    (138.2, 261.28, 13),
    (131.48, 270.33, 13),
    (117.61, 328.5, 15),
    (121.6, 339.6, 15),
    (129.76, 343.57, 17),
    (210.6, 363.03, 12),
    (216.3, 364.91, 15),
    (222.3, 372, 11),
    (221.8, 417.92, 8.2),
    (103.4, 415.8, 21),
    (60.91, 415.54, 22),
    (-69.0, 417.0, 10.0),
    (-70.33, 389, 18),
    (-70.225, 344.6, 24),
    (-70.7, 326, 25),
    (-70.73, 304, 15),
    (-70.14, 293, 18),
    (-69.73, 286.62, 20),
    (-70.28, 281, 13),
    (-71.3, 269, 30),
    (-71.3, 252.7, 30),
    (-71.83, 179.22, 8.2),
    (-123.7, 179.51, 11),
    (-135.6, 167.13, 12),
    (-206.69, 166.91, 9),
    (-205.6, 143, 15),
    (-220.75, 128, 14),
    (-220.12, 54.89, 9),
    (-267.19, 55.68, 8.4),
    (-266.62, -11.59, 8.5),
    (-244.4, -10.94, 8.2),
    (-244.85, -59.7, 8.7),
    (-232.3, -59.65, 16),
    (-210, -58.86, 29),
    (-147.05, -59.4, 8.75),
    (-148.92, -120.95, 9.6),
    (-120.715, -117.839, 15),
    (-104.618, -107.474, 15),
    (-91.887, -96.266, 12),
    (-78.87, -82.3, 9.5),
)
academic_ring(-127, -90)
control_points.pop()  # omit duplicate start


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
    q = smooth(q, 1.78 / 0.25)
    q = np.roll(
        q, -np.argmin(np.linalg.norm(q - np.array([0, -114.7]), axis=1)), axis=0
    )
    return q


def build():
    q, s, step, length, right, curve = stations(fillet(control_points))
    # Read the centre and adjacent tyre lines, rejecting signposts and edge kerbs.
    raster = floor(
        q[:, None, :] + right[:, None, :] * np.arange(-1, 1.03, 0.25)[None, :, None]
    )
    values = np.median(raster, axis=1)
    assert values.min() >= 100 and values.max() <= 145
    y = smooth((values - 100) / 25, 1.5)
    # The GLB road datum is +3.6 cm. The ramp and bridge samples retain
    # the varying Y of the original campus. A temporary strip sits just
    # above the meadow (1.4 cm) at 264–310 m.
    y = np.maximum(0.036, y)
    y = np.where((s < 300) | (s > 1860), 0.041, y)
    y = np.where((s > 395) & (s < 1102), 0.041, y)
    y = np.where((s > 1165) & (s < 1796), 0.041, y)
    y = smooth(y, 0.8)

    # Taper the removable deck up to the original transverse granite kerb
    # (139 mm), then ease down over the grass. The upper face of the deck
    # sits 21 mm above this profile, just below the cars' contact patches.
    def ramp(a, b):
        t = np.clip((s - a) / (b - a), 0, 1)
        return t * t * (3 - 2 * t)

    y += 0.083 * (ramp(257.5, 260.6) - ramp(263.7, 267.8))
    y = np.maximum(y, 0.091 * ramp(306.0, 310.0) * (1 - ramp(312.0, 313.0)))
    # All widths describe the full vehicle envelope from centreline to
    # one edge, prior to reserving the car's half-body. Approach bridges
    # gradually and leave room for the existing trees and building corners.
    keys = np.array(
        [
            (0, 4.49),
            (115, 4.49),
            (146, 3.69),
            (240, 3.69),
            (262, 3.18),
            (284, 3.18),
            (307, 2.98),
            (384, 2.98),
            (415, 3.52),
            (840, 3.52),
            (877, 3.46),
            (1080, 3.54),
            (1112, 2.98),
            (1158, 2.98),
            (1182, 3.35),
            (1510, 3.47),
            (1558, 3.76),
            (1690, 3.76),
            (1720, 3.27),
            (1794, 3.22),
            (1810, 3.40),
            (1820, 3.40),
            (1832, 2.84),
            (1849, 2.84),
            (1868, 3.27),
            (1924, 3.37),
            (1980, 3.29),
            (2200, 3.36),
            (2258, 3.34),
            (2279, 3.04),
            (2289, 3.04),
            (2309, 3.28),
            (2354, 3.32),
            (2370, 3.18),
            (2457, 3.18),
            (2488, 3.40),
            (2599, 3.42),
            (2630, 4.49),
            (length, 4.49),
        ]
    )
    widths = smooth(np.interp(s, *keys.T), 2.4 / step)
    sections = [
        (0, "学术环"),
        (83, "学术会堂"),
        (206, "东岸林间"),
        (307, "水环东桥"),
        (393, "体育馆"),
        (656, "田径场"),
        (937, "东区球场"),
        (1101, "东南水岸"),
        (1394, "学术交流中心"),
        (1558, "南门广场"),
        (1756, "水环西桥"),
        (1872, "科研楼南侧"),
        (2102, "西岸连弯"),
        (2361, "西区院楼"),
        (2523, "图书中心"),
    ]
    assert abs(curve).max() < 1 / 7.8 and abs(np.diff(widths)).max() < 0.05
    route = dict(
        length=length,
        step=step,
        points=np.c_[q[:, 0], y, q[:, 1]].round(4).tolist(),
        widths=widths.round(3).tolist(),
        sections=[dict(at=at, name=name) for at, name in sections],
        connection=[257.5, 311.4],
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
