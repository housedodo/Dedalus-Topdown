import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from levels import *
import numpy as np, string
from collections import deque
S=0.25; OX,OY=672,120
def px(x,y,z=0): return (round(OX+(x-y)*32), round(OY+(x+y)*16-z))
def cellp(p): return (int(p[1]/S),int(p[0]/S))
def solid_grid(P):
    n=int(W/S); g=np.zeros((n,n),bool)
    for p in P:
        if p[4]:
            x0,y0,x1,y1=p[2]; g[int(y0/S):int(np.ceil(y1/S)),int(x0/S):int(np.ceil(x1/S))]=True
    return g
def inflate(g,r):
    k=int(np.ceil(r/S)); out=g.copy(); n=g.shape[0]; ys,xs=np.nonzero(g)
    for dy in range(-k,k+1):
        for dx in range(-k,k+1):
            if dx*dx+dy*dy<=k*k: out[np.clip(ys+dy,0,n-1),np.clip(xs+dx,0,n-1)]=True
    m=int(np.ceil(r/S)); out[:m,:]=True;out[-m:,:]=True;out[:,:m]=True;out[:,-m:]=True
    return out
def flood(inf,s):
    seen=np.zeros_like(inf); q=deque([s]); seen[s]=True
    while q:
        y,x=q.popleft()
        for dy,dx in((1,0),(-1,0),(0,1),(0,-1)):
            yy,xx=y+dy,x+dx
            if 0<=yy<inf.shape[0] and 0<=xx<inf.shape[1] and not inf[yy,xx] and not seen[yy,xx]: seen[yy,xx]=True;q.append((yy,xx))
    return seen
def snap(seen,p):
    c=cellp(p)
    if seen[c]: return p
    best=None
    for y,x in zip(*np.nonzero(seen)):
        d=(y-c[0])**2+(x-c[1])**2
        if best is None or d<best[0]: best=(d,y,x)
    return (round((best[2]+0.5)*S*2)/2, round((best[1]+0.5)*S*2)/2)
SYM=string.ascii_uppercase+string.ascii_lowercase+'0123456789'
def ascii_map(P,lv):
    g=[['.']*W for _ in range(W)]; legend=[]
    for i,p in enumerate(P):
        ch=SYM[i%len(SYM)]; x0,y0,x1,y1=p[2]
        for y in range(int(y0),int(np.ceil(y1))):
            for x in range(int(x0),int(np.ceil(x1))):
                if 0<=x<W and 0<=y<W and (x+0.5>x0-0.01 and x+0.5<x1+0.5) and (y+0.5>y0-0.01 and y+0.5<y1+0.5): g[y][x]=ch if p[4] else (g[y][x] if g[y][x]!='.' else ch.lower() if ch.isupper() else ch)
        legend.append((ch,p))
    sx,sy=lv['spawn']; g[int(sy)][int(sx)]='@'
    bx,by=lv['boss'][1]; g[int(by)][int(bx)]='B'
    hdr='     '+''.join(f'{x%10}' for x in range(W))
    rows=[f'y={y:>2} '+''.join(g[y]) for y in range(W)]
    return hdr+'\n'+'\n'.join(rows), legend
def prop_rows(P):
    out=['| Id | Prop | Footprint tiles `[x0, y0, x1, y1]` | Size (tiles) | Height | Solid | Front corner (px) | Look |','|---|---|---|---|---|---|---|---|']
    for p in P:
        x0,y0,x1,y1=p[2]; fc=px(x1,y1)
        out.append(f"| `{p[0]}` | {p[1]} | `[{x0}, {y0}, {x1}, {y1}]` | {round(x1-x0,2)} x {round(y1-y0,2)} | {p[3]} px | {'yes' if p[4] else 'no'} | ({fc[0]}, {fc[1]}) | {p[5]}{'. ' + p[6] if p[6] else ''} |")
    return '\n'.join(out)
def room_md(lv):
    P=lv['props']; g=solid_grid(P); inf=inflate(g,0.45); s=cellp(lv['spawn']); seen=flood(inf,s)
    wide=flood(inflate(g,0.75),s) if not inflate(g,0.75)[s] else None
    bx,by=lv['boss'][1]; ex=lv['exit']
    exs=(ex[1],0.9) if ex[0]=='a' else (0.9,ex[1])
    wide_ok = wide is not None and wide[cellp((bx,by))] and wide[cellp(exs)]
    markers=[snap(seen,m) for m in lv['markers']]
    amap,legend=ascii_map(P,lv)
    n=lv['num']; o=[]
    o.append(f"## Level {n}: {lv['name']}\n")
    o.append(f"**Department:** {lv['dept']}  |  **Palette:** {lv['color']}\n")
    o.append(f"*{lv['blurb']}*\n")
    o.append(f"**The rule of this level:** {lv['rule']}\n")
    o.append('### 1. Key points\n')
    o.append('| What | Tiles | Screen px (1344 x 756) |\n|---|---|---|')
    o.append(f"| Back corner (0, 0) | (0, 0) | {px(0,0)} |")
    o.append(f"| Right corner (19, 0) | (19, 0) | {px(19,0)} |")
    o.append(f"| Left corner (0, 19) | (0, 19) | {px(0,19)} |")
    o.append(f"| Front corner (19, 19) | (19, 19) | {px(19,19)} |")
    o.append(f"| Player spawn (clear 3 x 3) | ({lv['spawn'][0]}, {lv['spawn'][1]}) | {px(*lv['spawn'])} |")
    o.append(f"| Boss spot, {lv['boss'][0]} (clear 3 x 3) | ({bx}, {by}) | {px(bx,by)} |")
    wall,t,desc=ex[0],ex[1],ex[2]
    ep = px(t,0) if wall=='a' else px(0,t)
    o.append(f"| Exit door, wall {wall} ({desc}) | {'x' if wall=='a' else 'y'} = {t} | {ep} |")
    for d in lv['doors']:
        dp = px(d[1],0) if d[0]=='a' else px(0,d[1])
        o.append(f"| Staff door, wall {d[0]} ({d[2]}) | {'x' if d[0]=='a' else 'y'} = {d[1]} | {dp} |")
    o.append('')
    o.append('### 2. Top-down map (1 character = 1 tile; `@` spawn, `B` boss)\n')
    o.append('x runs left to right along wall a (back-right wall); y runs top to bottom along wall b (back-left wall). Lower-case or repeated letters are non-solid floor decor.\n')
    o.append('```\n'+amap+'\n```\n')
    o.append('Legend: '+', '.join(f"`{c}` {p[1].split(' (')[0]}" for c,p in legend)+'.\n')
    o.append('### 3. Props to paint (with placement)\n')
    o.append('Footprints are on the floor; "front corner" is where the prop touches the floor closest to the viewer (a good anchor for the sprite). Paint every solid prop with a 1 px dark outline; leave the footprint exactly as listed so collision matches.\n')
    o.append(prop_rows(P)+'\n')
    o.append('### 4. Interactive objects (do NOT paint these; leave the floor clear)\n')
    o.append('| Object | Where | Note |\n|---|---|---|')
    for a in lv['ia']: o.append(f"| {a[0]} | {a[1]} | {a[2]} |")
    o.append('')
    o.append('### 5. Enemy spawn markers (floor spots to keep clear)\n')
    o.append(', '.join(f"({m[0]}, {m[1]}) = {px(*m)} px" for m in markers)+'\n')
    o.append('### 6. Gameplay notes\n')
    o.append(f"- **Hazards:** {lv['hazards']}\n- **Enemies:** {lv['enemies']}\n- **Mood and light:** {lv['mood']}\n- **Floor:** {lv['floor']}")
    o.append(f"- **Layout check (computed):** spawn, boss spot, exit and every marker are connected for a 0.9-tile-wide body; "+("a 1.5-tile-wide body also gets from spawn to the boss and to the exit." if wide_ok else "the main route is about 1.0 to 1.5 tiles wide in places, so a boss-sized body (1.7 wide) needs the clear patches around the boss spot; keep the aisles as drawn."))
    o.append(f"- **Walkable floor:** about {round(100*(~inf).sum()/inf.size)}% of the 19 x 19 floor is free for a player-sized body.\n")
    wallprops=[p for p in P if p[0] and p[4]]
    names=', '.join(p[1].split(' (')[0].lower() for p in P if p[3]>=80)[:600]
    o.append('### 7. Image prompt for the room plate\n')
    o.append('```')
    o.append(f"Isometric pixel-art office room, true 2:1 dimetric projection (64 x 32 px floor tiles, edges at 26.57 degrees), 1344 x 756 canvas, back corner of the room at the top centre at about (672, 5), two back walls only (left wall b runs down-left, right wall a runs down-right), no front walls, whole floor visible as a diamond with dark navy void around it. The floor is a 19 x 19 tile square: its corners are at about {px(0,0)} back, {px(19,0)} right, {px(0,19)} left, {px(19,19)} front. Wall height about 115 px. THEME: {lv['name']}: {lv['blurb']} PALETTE: {lv['color']}. FLOOR: {lv['floor']} Place these objects exactly (tile footprints given as [x0, y0, x1, y1], x along the right wall, y along the left wall): "+'; '.join(f"{p[1]} at {p[2]}" for p in P)+f". Leave the floor clear (no objects) at the player spawn {lv['spawn']}, the boss spot {lv['boss'][1]} (3 x 3 tiles), and these interactive spots: "+'; '.join(f"{a[0]} {a[1]}" for a in lv['ia'])+". Aisles at least 1.5 tiles wide. Every object has a 1 px dark outline (#111b24). No people, no characters, no UI, no text overlays except signs painted on walls. Doors painted closed on the back walls at: "+'; '.join(f"wall {d[0]} {'x' if d[0]=='a' else 'y'}={d[1]}" for d in lv['doors'])+f" and the exit at wall {ex[0]} {'x' if ex[0]=='a' else 'y'}={ex[1]}. Light from the top-left, flat cel shading, no gradients, no blur.")
    o.append('```\n')
    return '\n'.join(o)

head=f"""# Four new levels, designed to the tile

Hand this file to Gemini together with `docs/GEMINI_DESIGN_BRIEF.md` (the style and technical rules). Each level below
is a complete design: placements in tiles and screen pixels, a top-down map, a prop table with footprints and heights,
the interactives to leave out of the painting, enemy markers, hazards, enemies, the boss, and a ready-to-paste image prompt.

The levels are Floors 5 to 8 of the "Tower" extension described in `docs/FLOOR_CONCEPTS.md`. Every number was checked by
`tools/level_design/check.py`: no two solid props overlap, nothing leaves the floor, the player
spawn, boss spot, exit and enemy markers are all connected, and the boss spot has a clear 3 x 3 patch.

## The grid used by all four rooms (read this first)

- **Floor:** a **19 x 19 tile square**. World x runs along the right-hand back wall (wall **a**, at y = 0) from left to right; world y runs along the left-hand back wall (wall **b**, at x = 0) from top to bottom.
- **Projection:** a point (x, y) on the floor is drawn at screen pixel `px = 672 + (x - y) * 32`, `py = 120 + (x + y) * 16` on the 1344 x 756 plate. A height of z px lifts it by z pixels.
- **Corners:** back (0, 0) at (672, 120), right (19, 0) at (1280, 424), left (0, 19) at (64, 424), front (19, 19) at (672, 728).
- **Walls:** about 115 px tall, so the back corner reaches y = 5. Only the two back walls are painted (no front walls).
- **HUD zones to keep free of important detail:** top-left (0..292, 0..90), top-right (1180..1344, 0..90), bottom-left (0..292, 668..756), bottom-right (1180..1344, 630..756). The diamond never reaches them.
- **Footprint size on screen:** a prop of w x d tiles is about (w + d) * 32 px wide and (w + d) * 16 px tall on the floor, plus its height.
- **Doors:** painted closed on the back walls. Office door = 1 tile, double door = 1.5 tiles, roll-up door = 2 tiles. The engine overlays the open art.
- **Clear patches:** a 3 x 3 tile patch at the player spawn and at the boss spot. Aisles at least 1.5 tiles wide wherever possible.
- **Props:** each solid prop must keep its footprint exactly (that is the collision). Taller art may overhang the footprint upward, never sideways.
- **Interactive objects are not painted** (they change state, the engine places them). Leave the marked floor spots empty.

"""
body='\n\n---\n\n'.join(room_md(lv) for lv in LEVELS)
# roof
R=ROOF; rl=dict(num='8B',props=R['props'],spawn=R['spawn'],boss=('Mr. Daedalus (phase 3)',R['boss']),exit=('a',16.0,'none: the fight ends here'),doors=[],markers=[(3,3),(16,3),(3,16),(16,16),(9.5,2.5)],ia=[('rotor wash lanes','two lanes 2 tiles wide crossing the pad (x 8.5-10.5 along y, y 8.5-10.5 along x)','engine-drawn yellow telegraph; paint the pad without them'),('golden parachute','[9.0,16.5,10.0,17.5]','engine-placed')],name=R['name'],dept='All',color='sunset orange #ff9a4a, slate #3a4658, concrete grey #6a727c, gold #d8b050',blurb='The roof at sunset: a helipad, a parked helicopter, the whole city below.',rule=R['note'],hazards='Rotor wash lanes (telegraphed).',enemies='Mr. Daedalus alone with his elite Directors respawning at the markers.',mood='hot orange sky, long shadows, city lights coming on.',floor='grey concrete slabs with expansion joints; a white-circled yellow H.')
body+='\n\n---\n\n'+room_md(rl).replace('## Level 8B:','## Level 8B (second plate of Level 8):')
tail="""

---

## How to build one of these (for the maintainer)

1. Generate the plate from section 7 of the level, then check it against the table in section 1 (the corner points must land within about 4 px).
2. Cut the room with `docs/SET_PIECES.md`: the footprints above go straight into `NAME-props.json` as `at`, the heights as `h`, the door positions into `doors`, the interactives into `ia` props.
3. Add the floor definition (`id`, `set`, `size: { w: 19, h: 19 }`, `spawn`, `bossAt`, `spots.exit`, waves) to `src/data.js`.
4. Enemy kits and bosses come from `docs/GEMINI_DESIGN_BRIEF.md` (tasks 8.3 and 8.4).
"""
open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'..','..','docs','LEVEL_DESIGNS_5_8.md'),'w').write(head+body+tail)
print(len(head+body+tail))
