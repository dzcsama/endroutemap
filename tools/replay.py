"""用外部 hlsh-helper 检出目录的公开图片回放，无需启动 Electron。"""
import hashlib
import json
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from PIL import Image

root = Path(sys.argv[1])
width = int(sys.argv[2]) if len(sys.argv) > 2 else 960
mapping = {1: [2, 1, 3], 2: [3, 2, 1, 9, 6, 8, 10, 7, 5, 4],
           3: [9, 8, 6, 5, 2, 4, 10, 1, 7, 3],
           4: [7, 3, 8, 9, 10, 1, 2, 5, 4, 6]}
templates = {}
cases = []


def load(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def axis(nodes, key):
    centers = []
    for v in sorted(n[key] for n in nodes):
        if not centers or v - centers[-1] > .04:
            centers.append(v)
    return {n["id"]: min(range(len(centers)), key=lambda i: abs(centers[i] - n[key]))
            for n in nodes}


for path in sorted((root / "data/templates").glob("floor_*_template_*.json")):
    t = load(path)
    templates[t["template_id"]] = t
    cases.append((root / t["image_file"], t, t["source_sha256"], {}))
for name in ("recognition_regressions", "android_recognition_regressions"):
    folder = root / "tests/fixtures"
    for item in load(folder / (name + ".json")):
        cases.append((folder / item["image"], templates[item["expected_template"]], item["sha256"], item))

if len(cases) != 51:
    raise ValueError("请核对公开样本版本")
if "--sequence" in sys.argv:
    folder = root / "android/recognition-native/src/androidTest/assets/fixtures"
    cases = []
    for item in load(folder / "three_frame_regressions.json"):
        for file, sha in zip(item["frames"], item["frame_sha256"]):
            cases.append((folder/file, templates[item["expected_template"]], sha, item))
    if len(cases) != 39:
        raise ValueError("请核对连续帧版本")
with TemporaryDirectory() as tmp:
    manifest = []
    for index, (path, t, sha, item) in enumerate(cases):
        if hashlib.sha256(path.read_bytes()).hexdigest() != sha:
            raise ValueError(path)
        im = Image.open(path).convert("RGBA")
        detail = None
        if item:
            detail_file = Path(tmp) / f"{index}.bgra"
            detail_file.write_bytes(im.tobytes("raw", "BGRA"))
            detail = dict(path=str(detail_file), width=im.width, height=im.height)
        w = min(width, im.width)
        im = im.resize((w, round(im.height*w/im.width)))
        frame = Path(tmp) / str(index)
        frame.write_bytes(im.tobytes("raw", "BGRA"))
        floor = t["floor"]
        seq = int(t["template_id"].split("_")[-1])
        layout = f"{floor}-{mapping[floor][seq-1]}" if floor in mapping else None
        xs, ys = axis(t["nodes"], "x"), axis(t["nodes"], "y")
        labels = {k: "未知的诡秘" for k in item.get("expected_unknown_mystery_nodes", [])}
        labels.update(item.get("expected_node_types", {}))
        series = item.get("id") if "frames" in item else None
        manifest.append(dict(path=str(frame), name=path.name, series=series, size=im.size, layout=layout, detail=detail,
                             cells={f"{xs[k]},{ys[k]}": labels.get(k) for k in xs},
                             ends=[f"{xs[k]},{ys[k]}" for k in t["end_node_ids"]]))
    subprocess.run(["node", str(Path(__file__).with_suffix(".js"))],
                   input=json.dumps(manifest), text=True, check=True)
