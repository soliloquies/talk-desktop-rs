import random, subprocess
from pathlib import Path
# Hand-authored linework for a compact, seamless repeating decorative pattern.
# These are original Talk RS motifs, not traced from other messaging apps.
motifs={
'leaf':'M5 31C3 14 16 5 34 5c0 18-10 31-25 26M5 35 28 12M14 25l-1-9m7 3 9 1',
'flower':'M20 13C13 2 6 11 13 19c-12 0-12 10-1 10-4 10 8 13 12 3 8 8 16 0 10-8 10-5 4-15-6-12 1-11-11-12-8 1Z M19 21a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
'fern':'M9 36Q19 23 29 5M17 26Q5 26 4 17q11-1 15 7m3-7Q12 16 12 7q10 1 12 7m-9 16Q27 33 32 23q-12-2-17 7m8-13q10 2 14-8-10 0-14 8',
'cloud':'M7 29h26a7 7 0 0 0 1-14 10 10 0 0 0-19-4 8 8 0 0 0-8 18Z M14 34l-2 4m11-4-2 4m11-4-2 4',
'tea':'M8 14h24v10q0 10-12 10T8 24V14Zm24 3h4q7 0 4 7-2 4-8 4M5 36h31M14 10q-4-5 1-8m9 8q-4-5 1-8',
'seed':'M20 5q-12 10-12 21a12 12 0 0 0 24 0Q32 15 20 5ZM20 17v17m0-11 6-5m-6 11-6-5',
'mushroom':'M5 22a15 15 0 0 1 30 0H5Zm12 0v13h7V22M12 15h1m12-4h1m2 7h1',
'butterfly':'M20 21Q9 2 4 13q-3 9 12 12-12-1-10 9 5 7 14-9m0-4Q31 2 36 13q3 9-12 12 12-1 10 9-5 7-14-9M20 14v18m-1-20-4-5m6 5 4-5',
'wave':'M3 19q8-11 17 0t17 0M3 27q8-11 17 0t17 0M3 35q8-11 17 0t17 0',
'fish':'M6 20Q18 5 29 20L38 9v22l-9-11Q18 35 6 20Zm8-1h1m6-7-3-6m3 22-3 6',
'shell':'M7 31Q0 24 8 18q-2-11 8-11 5-6 10 0 10-1 9 11 9 6 1 13H7Zm13 0V12m-5 19L9 19m16 12 7-12',
'boat':'M4 27h33L30 35H12L4 27Zm16-2V5L7 25h13Zm3-14 12 14H23M4 39q8-4 16 0t16 0',
'anchor':'M20 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 0v24m-7-17h14M5 24q0 12 15 12t15-12m-30 0-1 8m31-8 1 8',
'jelly':'M6 19a14 14 0 0 1 28 0Zm7 1q-5 5 0 10t0 8m7-18q5 5 0 10t0 8m7-18q-5 5 0 10t0 8M14 14h1m10 0h1',
'coral':'M20 36V7m0 19-9-8-4-10m13 23 10-7 4-12M11 18 4 20m26 4 6 2M20 16l8-9',
'drop':'M20 4C7 20 7 23 7 26a13 13 0 0 0 26 0C33 23 33 20 20 4Zm-7 22q0 5 5 6',
'moon':'M28 5A16 16 0 1 0 35 29 15 15 0 0 1 28 5Z M32 8v8m-4-4h8',
'planet':'M32 20a12 12 0 1 1-24 0 12 12 0 1 1 24 0ZM5 32C-3 24 32 3 38 11c6 8-28 30-33 21Z',
'star':'M20 4l5 11 12 2-9 9 2 12-10-6-10 6 2-12-9-9 12-2Z',
'comet':'M27 9a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM17 13 4 26m15-4L8 33m16-4-9 8',
'constellation':'M5 27 14 9l15 4 6 19-14 3M5 27l16 8m-7-26 7 26m-6-25h1m13 3h1m6 19h1',
'scope':'M7 12 29 5l4 7-22 8-4-8Zm12 5 4 5m-2-1-11 15m11-15 11 15m-11-15v15',
'rocket':'M20 4Q34 12 30 27L20 31 10 27Q6 12 20 4Zm0 10a4 4 0 1 1 0 8 4 4 0 1 1 0-8ZM10 25 5 32l9-2m16-5 5 7-9-2m-6 3-3 6m6-6 3 6',
'orb':'M8 20a12 12 0 1 0 24 0 12 12 0 1 0-24 0Zm3-4 18 8m-7-15-4 23m-6-17 13-3'
}
themes={'meadow':['leaf','flower','fern','cloud','tea','seed','mushroom','butterfly'],'ocean':['wave','fish','shell','boat','anchor','jelly','coral','drop'],'night':['moon','planet','star','comet','constellation','scope','rocket','orb']}
out=Path(__file__).resolve().parents[1] / 'src/wallpapers'
out.mkdir(parents=True,exist_ok=True)
for i,(name,keys) in enumerate(themes.items()):
 rng=random.Random(87+i)
 items=[]
 # non-overlapping staggered grid with small angles and intermittent tiny details
 for row in range(6):
  for col in range(7):
   x=col*64+8+(row%2)*4+rng.randint(-4,4);y=row*64+8+rng.randint(-4,4)
   scale=rng.uniform(.68,1.02);angle=rng.randint(-21,21)
   key=keys[(col+row*3+rng.randrange(2))%len(keys)]
   items.append(f'<g transform="translate({x} {y}) rotate({angle} 20 20) scale({scale:.2f})"><path d="{motifs[key]}"/></g>')
   px=x+46;py=y+42
   if (row+col)%3==0:items.append(f'<path d="M{px-3} {py}h6m-3-3v6"/>')
   else:items.append(f'<circle cx="{px}" cy="{py}" r="1.6"/>')
 for mode,ink,opacity in [('light','#24423b','.15'),('dark','#d4e6fd','.12')]:
  svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="448" height="384" viewBox="0 0 448 384"><g fill="none" stroke="{ink}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" opacity="{opacity}">{"".join(items)}</g></svg>'
  tmp=Path('/tmp')/f'talk-{name}-{mode}.svg';tmp.write_text(svg)
  subprocess.run(['inkscape',str(tmp),'--export-filename='+str(out/f'{name}-{mode}.png'),'--export-width=672','--export-height=576'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
