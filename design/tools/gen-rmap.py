# Genera el SVG del mapa de rutas (css/ds/rmap.css).
# Uso: python design/tools/gen-rmap.py salida.svg [prefijo-de-ids]
# Usa un prefijo distinto para cada mapa de una misma página.
import math,sys
PX=sys.argv[2] if len(sys.argv)>2 else 'r'
W,H=900,1000
def P(lon,lat): return ((lon+79.6)/8.6*W, (12.4-lat)/11.8*H)
C={'BAQ':(-74.80,10.96,1),'CTG':(-75.51,10.39,0),'SMR':(-74.20,11.24,0),'MTR':(-75.88,8.75,0),
'CUC':(-72.51,7.89,0),'BGA':(-73.12,7.12,0),'MDE':(-75.57,6.25,1),'BOG':(-74.07,4.71,1),
'PEI':(-75.69,4.81,0),'VVC':(-73.63,4.14,0),'CLO':(-76.53,3.45,1),'PSO':(-77.28,1.21,0)}
R=[('BOG','MDE'),('BOG','CLO'),('BOG','BGA'),('BGA','CUC'),('BGA','BAQ'),('MDE','MTR'),('MTR','CTG'),
('CTG','BAQ'),('BAQ','SMR'),('MDE','PEI'),('PEI','CLO'),('PEI','BOG'),('CLO','PSO'),('BOG','VVC'),('MDE','BGA')]
pts={k:P(v[0],v[1]) for k,v in C.items()}
NAME={'BAQ':'Barranquilla','CTG':'Cartagena','SMR':'Santa Marta','MTR':'Montería','CUC':'Cúcuta','BGA':'Bucaramanga','MDE':'Medellín','BOG':'Bogotá','PEI':'Pereira','VVC':'Villavicencio','CLO':'Cali','PSO':'Pasto'}
out=[]
out.append(f'<svg class="rmap__svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">')
# graticule
g=['<g class="rmap__grid">']
for lon in range(-79,-70):
    x=(lon+79.6)/8.6*W; g.append(f'<line x1="{x:.1f}" y1="0" x2="{x:.1f}" y2="{H}"/>')
for lat in range(1,13):
    y=(12.4-lat)/11.8*H; g.append(f'<line x1="0" y1="{y:.1f}" x2="{W}" y2="{y:.1f}"/>')
    g.append(f'<text x="8" y="{y-6:.1f}">{lat}°N</text>')
g.append('</g>'); out+=g
D={}
out.append('<g class="rmap__routes">')
for i,(a,b) in enumerate(R):
    (x1,y1),(x2,y2)=pts[a],pts[b]
    mx,my=(x1+x2)/2,(y1+y2)/2; dx,dy=x2-x1,y2-y1; L=math.hypot(dx,dy)
    s=0.14 if i%2==0 else -0.12
    cx,cy=mx-dy/L*L*s, my+dx/L*L*s
    D[f'{a.lower()}-{b.lower()}']=f'M{x1:.1f} {y1:.1f} Q{cx:.1f} {cy:.1f} {x2:.1f} {y2:.1f}'
    out.append(f'<path id="{PX}-{a.lower()}-{b.lower()}" class="rmap__route" style="--i:{i}" pathLength="1" data-name="{NAME[a]} – {NAME[b]}" d="M{x1:.1f} {y1:.1f} Q{cx:.1f} {cy:.1f} {x2:.1f} {y2:.1f}"/>')
out.append('</g>')
# pulses
pul=[('bog','mde',5.5,0,0),('bog','clo',6.5,1.2,1),('bga','baq',8,0.6,0),('mde','mtr',5,2,1),('ctg','baq',3.6,0.3,0),('bog','bga',6,2.6,1),('pei','clo',4.4,1.8,0),('clo','pso',5.2,0.9,1),('bog','vvc',3.4,1.4,0),('mde','pei',4.2,3,1),('bga','cuc',3.8,2.2,0)]
TR=0.12
out.append('<g class="rmap__trails">')
for a,b,d,beg,rev in pul:
    vals=f'{-1:.2f};0' if rev else f'{TR:.2f};{TR-1:.2f}'
    out.append(f'<path class="rmap__trail" pathLength="1" stroke-dasharray="{TR} {1-TR}" d="{D[a+"-"+b]}"><animate attributeName="stroke-dashoffset" values="{vals}" dur="{d}s" begin="{beg}s" repeatCount="indefinite"/></path>')
out.append('</g>')
out.append('<g class="rmap__pulses">')
for a,b,d,beg,rev in pul:
    kp=' keyPoints="1;0" keyTimes="0;1" calcMode="linear"' if rev else ''
    out.append(f'<circle class="rmap__pulse" r="4"><animateMotion dur="{d}s" begin="{beg}s" repeatCount="indefinite"{kp}><mpath href="#{PX}-{a}-{b}"/></animateMotion></circle>')
out.append('</g>')
out.append('<g class="rmap__nodes">')
for k,(lon,lat,hub) in C.items():
    x,y=pts[k]; r=7 if hub else 4.5
    anchor='end' if k in ('CTG','MTR','PEI','CLO','PSO') else 'start'
    tx=x-14 if anchor=='end' else x+14
    out.append(f'<g class="rmap__node{" rmap__node--hub" if hub else ""}"><circle cx="{x:.1f}" cy="{y:.1f}" r="{r}"/><text x="{tx:.1f}" y="{y+5:.1f}" text-anchor="{anchor}">{k}</text></g>')
out.append('</g></svg>')
open(sys.argv[1],'w',encoding='utf-8').write('\n'.join(out))
for k in ('BOG','MDE','BAQ','CLO'):
    x,y=pts[k]; print(k, f'{x/W*100:.1f}% {y/H*100:.1f}%')
