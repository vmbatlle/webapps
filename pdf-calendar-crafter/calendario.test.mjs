import assert from 'node:assert/strict'
import {leerBOA, seleccionar} from './festivos.js'
import {pagina, pdf, validar, fechasCSV, vista} from './calendario.js'

const ruta = 'https://opendata.aragon.es/datos/catalogo/dataset/'
const ficha = {name:'calendario-de-festivos-en-comunidad-de-aragon-2040',
  resources:['ccaa','completo'].map(tipo=>({format:'CSV',url:ruta+tipo+'.csv'}))}
const disponibles = resources => seleccionar({result:{results:[{...ficha,resources}]}})
assert.ok(disponibles(ficha.resources).has(2040))
assert.equal(disponibles(ficha.resources.slice(1)).size,0)
assert.equal(disponibles([...ficha.resources.slice(1),{format:'CSV',url:'https://example.org/ccaa.csv'}]).size,0)
assert.deepEqual(fechasCSV('cabecera\nZaragoza;50297;Zaragoza;29-01-2026;\nZaragoza;50298;Zuera;25-05-2026;',true,2026),['01-29'])
assert.throws(()=>validar([],2026))
for(const año of [2026,2027,2040]){
  const fechas = validar(Array.from({length:14},(_,i)=>'02-'+String(i+1).padStart(2,'0')),año)
  for(const pie of [true,false]){
    for(let m=0;m<12;m++){
      const items = pagina(año,m,pie,fechas)
      const dias = items.filter(o=>o.size===36)
      const n = new Date(año,m+1,0).getDate()
      assert.equal(dias.length,n)
      assert.equal(items.filter(o=>o.size===22).length,Number(pie))
      const ultima = new Date(año,m,n)
      const columna = (ultima.getDay()+6)%7
      const extra = n-columna > 29 ? columna+1 : 0
      const diagonales = items.filter(o=>o.u && o.x!==o.u && o.y!==o.v)
      assert.equal(diagonales.length,extra)
      assert.ok(!vista(items).includes('undefined'))
      dias.forEach((dia,i)=>{
        const fecha = new Date(Date.UTC(año,m,i+1))
        assert.equal(+dia.t,i+1)
        assert.equal(dia.rojo,fecha.getUTCDay()===0 || fechas.includes(fecha.toISOString().slice(5,10)))
        assert.equal(dia.alineacion,i>=n-extra?'start':'end')
      })
    }
    const salida = Buffer.from(pdf(año,pie,fechas)).toString('latin1')
    assert.equal(salida.match(/\/Type \/Page /g).length,12)
    assert.equal(salida.indexOf('xref'),Number(salida.split('startxref\n')[1].split('\n')[0]))
  }
}

const decreto = {
  DOCN:'123', Titulo:'DECRETO de fiestas laborables para el año 2040 en la Comunidad Autónoma de Aragón',
  Texto:Array.from({length:12},(_,i)=>(i+1)+' de abril, en sustitución del 20 de marzo.').join('<br/>')
}
const resolucion = {
  DOCN:'456', Titulo:'RESOLUCIÓN sobre fiestas del año 2040 en municipios de Zaragoza',
  Texto:'Otra Zaragoza. 4 de junio y 9 de julio.<br/> Zaragoza. 3 de junio y 9 de julio.'
}
const otro = {...resolucion,Titulo:resolucion.Titulo.replace('2040','2041')}
const resultado = leerBOA([otro,resolucion,decreto],2040)
assert.deepEqual(resultado.fechas.slice(-2),['06-03','07-09'])
assert.throws(()=>leerBOA([otro,decreto],2040))
assert.throws(()=>leerBOA([resolucion,resolucion,decreto],2040))
assert.throws(()=>leerBOA([{...resolucion,NOrden:'1 de 30'},decreto],2040))
assert.throws(()=>leerBOA([{...resolucion,Texto:'Zaragoza. 31 de junio y 9 de julio.'},decreto],2040))
assert.throws(()=>leerBOA([{...resolucion,Texto:'Zaragoza. 1 de abril y 9 de julio.'},decreto],2040))
