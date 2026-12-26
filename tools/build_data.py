"""Rebuild the two public aggregate assets. No downloaded code or model is executed."""
from pathlib import Path
import hashlib, re, json, sys, subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
FILES = {
    '0_500000.csv': 'c4a2de0431d6dd489e7bc43cf5ddd4de58639f6cf3976e3a38a11331f359d71b',
    '500000_1000000.csv': '6923ca594b904af75a8f8b2c7ff97a3ee703574f831b187f9ce27f3b7388138f',
    '1000000_1006029.csv': 'a9b5d20bfabfdb204f19e9800748739859206c3baa6cfb6964cffdd63895b3d6',
    'states.zip':'a932ea29e7afd0fea1e1068f3beeeadb760e6b2baae9783f5822bbefd4224ebd'
}
CODES = 'AN AP AR AS BR CH CG DH DL GA GJ HR HP JK JH KA KL LK LD MP MH MN ML MZ NL OD PY PB RJ SK TN TS TR UP UK WB'.split()
NAMES = ('Andaman & Nicobar Islands|Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Chandigarh|Chhattisgarh|'
         'Dadra & Nagar Haveli and Daman & Diu|Delhi|Goa|Gujarat|Haryana|Himachal Pradesh|Jammu & Kashmir|'
         'Jharkhand|Karnataka|Kerala|Ladakh|Lakshadweep|Madhya Pradesh|Maharashtra|Manipur|Meghalaya|'
         'Mizoram|Nagaland|Odisha|Puducherry|Punjab|Rajasthan|Sikkim|Tamil Nadu|Telangana|Tripura|'
         'Uttar Pradesh|Uttarakhand|West Bengal').split('|')
def norm(x):
    return re.sub(r'[^a-z0-9]', '', x.lower().replace('&','and'))
def coverage():
    text = (ROOT/'tools/coverage-2026-06.txt').read_text()
    if hashlib.sha256((ROOT/'tools/coverage-2026-06.txt').read_bytes()).hexdigest()!='b424cb684b53c5e4414b5965e3b58303e434e27924891c411dd203d1692cbb62':
        raise ValueError('Coverage extraction changed. Verify date, source and row order.')
    assert '30-Jun-26' in text
    rows = re.findall(r'([\d,]+)\s+([\d,]+)\s+([\d,]+)\s+([\d.]+)%',text)
    assert len(rows)==37
    regions = {}
    for code,name,row in zip(CODES+['IN'],NAMES+['All India'],rows,strict=True):
        pop,raw,alive = (int(n.replace(',','')) for n in row[:3])
        rate = float(row[3])
        assert abs(100*alive/pop-rate)<.0051
        regions[code]=dict(name=name,rate=rate,pop=pop,holders=alive)
    assert sum(regions[c]['pop'] for c in CODES)==regions['IN']['pop']
    # The published India estimate exceeds the sum of the reported state values by three.
    assert regions['IN']['holders'] - sum(regions[c]['holders'] for c in CODES)==3
    return regions

def activity(source,regions):
    import pandas as pd
    data = pd.concat([pd.read_csv(source/f) for f in FILES if f.endswith('.csv')],ignore_index=True)
    assert len(data)==1006029 and not data.isnull().values.any()
    data = data.drop_duplicates()
    assert len(data)==983072
    data['date']=pd.to_datetime(data.date,format='%d-%m-%Y')
    data=data.loc[data.date>='2025-09-01'].copy()
    codes={norm(n):k for k,n in zip(CODES,NAMES)}
    codes.update(orissa='OD',pondicherry='PY',westbangal='WB',dadraandnagarhaveli='DH',
                 damananddiu='DH',thedadraandnagarhavelianddamananddiu='DH')
    data['code']=data.state.map({s:codes.get(norm(s)) for s in data.state.unique()})
    assert set(data.loc[data.code.isna(),'state'])=={'100000'}
    data=data.dropna(subset=['code']).copy()
    counts=data[['age_0_5','age_5_17','age_18_greater']]
    assert (counts>=0).all().all()
    data['total']=counts.sum(axis=1)
    frame=data.groupby(['date','code']).total.sum().unstack()
    frame['IN']=frame.sum(axis=1)
    assert len(frame)==79 and set(frame.columns)==set(regions)
    start=frame.index.min()
    for k,v in regions.items():
        v['series']=[[int((t-start).days),int(y)] for t,y in frame[k].dropna().items()]
    print(len(data),'retained records;',len(frame),'report dates;',start,frame.index.max())
    return dict(report='2026-06-30',start=start.date().isoformat(),retained=len(data),areas=regions)

def boundaries(source):
    # Survey of India / NWIC data already uses the India national projected CRS in metres.
    with TemporaryDirectory() as tmp:
        output=Path(tmp)/'map.json'
        subprocess.run(['ogr2ogr','-f','GeoJSON','-simplify','2900',str(output),
                        '/vsizip/'+str((source/'states.zip').resolve())+'/state_NWIC.GeoJSON'],check=True)
        fc=json.loads(output.read_text())
    pts={}
    for f in fc['features']:
        key=f['properties']['state']
        geom=f['geometry']
        assert geom["type"] in ("Polygon","MultiPolygon")
        if geom["type"]=="Polygon": geom["coordinates"]=[geom["coordinates"]]
        pts[key]=[ring for poly in geom['coordinates'] for ring in poly]
    assert set(pts)==set(CODES)
    allpts=[p for rings in pts.values() for r in rings for p in r]
    left=min(x for x,y in allpts)
    top=max(y for x,y in allpts)
    scale=1000/(max(x for x,y in allpts)-left)
    height=round((top-min(y for x,y in allpts))*scale)
    paths={}
    for code,rings in pts.items():
        path=''
        for ring in rings:
            xy=[(round((x-left)*scale),round((top-y)*scale)) for x,y in ring]
            if len(set(xy))<3: continue
            path+='M'+' '.join('%d,%d'%p for p in xy[:-1])+'Z'
        assert path
        paths[code]=path
        print(code,[(min(x for x,y in s),min(y for x,y in s),max(x for x,y in s),max(y for x,y in s)) for s in [[(round((x-left)*scale),round((top-y)*scale)) for ring in rings for x,y in ring]]])
    return dict(height=height,paths=paths)
def main():
    source=Path(sys.argv[1])
    for name,digest in FILES.items():
        if hashlib.sha256((source/name).read_bytes()).hexdigest()!=digest:
            raise ValueError('Data revision mismatch for '+name)
    for name,obj in [('snapshot',activity(source,coverage())),('india',boundaries(source))]:
        (ROOT/'web'/f'{name}.json').write_text(json.dumps(obj,separators=(',',':'))+'\n')
if __name__=='__main__': main()
