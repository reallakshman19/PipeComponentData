"""Independently check the WT01 fixed-EP2 field edit from actual UXML exports."""
import argparse
import json
import math
import xml.etree.ElementTree as ET
from pathlib import Path


SECTIONS = ("Components", "Anchors", "Ports", "Segments", "Supports")
PIPE = "route:0811cb79-bca8-44fb-979d-3164df78e379:seg:d1018202-d2a9-4cb9-ba27-229d9233bd93:SEG"


def read(path):
    root = ET.parse(path).getroot()
    assert root.attrib["schemaVersion"] == "uxml-topology-v1"
    assert json.loads(root.find("Units").attrib["data"])["length"] == "MM"
    assert len(root.find("LossContract")) == 0
    records = {}
    for name in SECTIONS:
        items = [json.loads(node.attrib["data"]) for node in root.find(name)]
        records[name] = {item["id"]: item for item in items}
        assert len(records[name]) == len(items), f"Duplicate {name} ID"
    return records


def check(original, edited):
    pipe = original["Segments"][PIPE]
    start = original["Anchors"][pipe["startAnchorId"]]["point"]
    fixed = original["Anchors"][pipe["endAnchorId"]]["point"]
    assert start == {"x": 0, "y": 0, "z": 1000}
    assert fixed == {"x": 750.8, "y": 0, "z": 1000}
    vector = {axis: fixed[axis] - start[axis] for axis in start}
    length = math.hypot(*vector.values())
    expected = {axis: fixed[axis] - 1000.125 * vector[axis] / length for axis in start}
    for section in SECTIONS:
        assert edited[section].keys() == original[section].keys(), section
    for section in ("Ports", "Supports"):
        assert edited[section] == original[section], section
    for key, before in original["Components"].items():
        if key == "N1":
            after = edited["Components"][key]
            assert all(math.isclose(after["rawAttributes"]["point"][a], expected[a], abs_tol=1e-6) for a in start)
            assert dict(after, rawAttributes=dict(after["rawAttributes"], point=start)) == before
        else:
            assert edited["Components"][key] == before, key
    for key, before in original["Segments"].items():
        after = edited["Segments"][key]
        assert after == (dict(before, length=1000.125) if key == PIPE else before), key
    # The file contains a second source anchor at the same free endpoint.
    moved = {pipe["startAnchorId"], "N1:a33"}
    for key, before in original["Anchors"].items():
        after = edited["Anchors"][key]
        if key in moved:
            assert before["point"] == start, key
            assert all(math.isclose(after["point"][a],expected[a],abs_tol=1e-6) for a in start), key
            assert dict(after,point=start) == before, key
        else:
            assert after == before, key
    return {"fixed_mm":fixed,"moved_mm":expected,"length_mm":1000.125}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("original", type=Path)
    cli.add_argument("exports", nargs=2, type=Path)
    args = cli.parse_args()
    source = read(args.original)
    for item in args.exports:
        print(json.dumps({"file":item.name,"status":"PASS",**check(source,read(item))}))
