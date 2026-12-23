#!/usr/bin/env python3
"""Convert the authorized fixed-column material export. Preserve nulls and source numeric codes."""
import argparse
import collections
import hashlib
import json
import pathlib
import re

COLUMNS = ((0, 12), (12, 27), (27, 40), (40, 54), (54, 64), (64, 74))
SCHEMA = 'iso-material-library/v1'


def parse(raw):
    text = raw.decode('cp1252', errors='replace')
    if 'mm./mm./C' not in text or 'KPa' not in text or 'kg./cu.cm.' not in text:
        raise ValueError('Unsupported source units')
    records = collections.defaultdict(list)
    for ordinal, part in enumerate(re.split(r'^    NUMBER:', text, flags=re.M)[1:], 1):
        header = re.match(r'\s*(\d+)\s+NAME:\s*(.*?)\s*\n\s*APPLICABLE PIPING CODE:\s*(\d+)\s*\n', part)
        if not header:
            raise ValueError(f'Invalid header at record {ordinal}')
        number, name, code = header.groups()
        def value(pattern):
            v = re.search(pattern, part)
            if not v:
                raise ValueError(f'Missing {pattern} at record {ordinal}')
            return float(v.group(1))
        density = value(r'DENSITY kg\./cu\.cm\.:\s*([\d.E+-]+)')
        cold = value(r'COLD MODULUS\s+KPa\s*:\s*([\d.E+-]+)')
        poisson = value(r'POISSONS RATIO:\s*([\d.E+-]+)')
        eff = value(r'Eff, Cf, z\s+KPa\s*:\s*([\d.E+-]+)')
        curve = re.search(r'MIN TEMP CURVE:\s*([^\r\n]*)', part).group(1).replace('\x00','').strip()
        rows = []
        for line in part.splitlines():
            if not re.match(r'^\s+-?\d+\.', line):
                continue
            if len(line) != 74:
                raise ValueError(f'Invalid fixed-column row at record {ordinal}: {line!r}')
            values = [float(line[a:b]) if line[a:b].strip() else None for a,b in COLUMNS]
            if rows and values[0] <= rows[-1][0]:
                raise ValueError(f'Unordered temperature at record {ordinal}')
            rows.append(values[:2] + [None if v is None else round(v / 1000, 10) for v in values[2:]])
        if not rows:
            raise ValueError(f'No tabular data at record {ordinal}')
        records[code].append({'number': int(number), 'name':name, 'ordinal':ordinal,
                              'densityKgM3':round(density * 1e6, 8),
                              'coldModulusMPa':round(cold / 1000, 10), 'poisson':poisson,
                              'minimumTemperatureCurve':curve, 'effCfZMPa':round(eff / 1000, 10),
                              'rows':rows})
    return records


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=pathlib.Path)
    parser.add_argument('destination', type=pathlib.Path)
    args = parser.parse_args()
    raw = args.source.read_bytes()
    revision = hashlib.sha256(raw).hexdigest()
    records = parse(raw)
    args.destination.mkdir(parents=True, exist_ok=True)
    counts = {}
    for code, items in sorted(records.items(), key=lambda entry:int(entry[0])):
        output = {'schema':SCHEMA,'revision':revision,'code':code,
                  'columns':['temperatureC','expansionPerC','allowableMPa','modulusMPa','yieldMPa','utsMPa'],
                  'materials':items}
        (args.destination / f'code-{code}.json').write_text(json.dumps(output,separators=(',',':'),ensure_ascii=True)+'\n')
        counts[code] = len(items)
    manifest = {'schema':SCHEMA,'revision':revision,'records':sum(counts.values()),'rows':sum(
        len(r['rows']) for items in records.values() for r in items),'codes':counts}
    (args.destination/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print(json.dumps(manifest))


if __name__ == '__main__':
    main()
