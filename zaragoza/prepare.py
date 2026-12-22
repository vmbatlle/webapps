import os
import json
read=lambda f:json.load(open(os.environ['ZGZ_DATA']+'/'+f))
data={}
for t,files in enumerate([['bus0','bus500','bus1000'],['parada-tranvia'],['station_information'],['p'+str(i) for i in range(0,2500,500)]]):
 for f in files:
  for a in (read(f)['data']['stations'] if t==2 else read(f)['result']):
   if t==2: id,name,y,x,info=a['station_id'],a['name'].split('-',1)[-1],a['lat'],a['lon'],a['address']
   else:
    x,y=a['geometry']['coordinates'][:2]
    id=str(a['id']).replace('tuzsa-','')
    name,_,lines=a['title'].partition(' Líneas: ')
    name=name.split(') ',1)[-1].title().replace(' De ',' de ').replace(' La ',' la ').replace('N.º ','').split('---')[0].strip()
    info=[lines,(a.get('destinos') or [{}])[0].get('destino','').title(),'',a.get('plazas')][t]
   data[(t,id,x,y)]=[t,id,name,round(y,6),round(x,6),info]
print([sum(p[0]==t for p in data.values()) for t in range(4)])
open('dist/data.js','w').write('const points='+json.dumps(list(data.values()),ensure_ascii=False))
