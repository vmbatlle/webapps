export const meses = 'Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre'.split(' ')
const dias = 'Lunes Martes Miércoles Jueves Viernes Sábado Domingo'.split(' ')
const ancho = 841.89, alto = 595.28
const dos = n => String(n).padStart(2, '0')

export function fechasCSV(texto, local, año) {
  const fechas = []
  for (const fila of texto.split(/\r?\n/).slice(1)) {
    const campos = fila.split(';')
    if (local && campos[1] !== '50297') continue
    const [dia, mes, y] = (campos[local ? 3 : 0] || '').split('-')
    if (+y === año) fechas.push(mes + '-' + dia)
  }
  return fechas
}

export function validar(fechas, año) {
  if (new Set(fechas).size !== 14 || fechas.length !== 14 ||
      fechas.some(f => !/^\d\d-\d\d$/.test(f) ||
        new Date(año + '-' + f + 'T00:00Z').toISOString().slice(5,10) !== f))
    throw Error('Fechas incompletas')
  return fechas
}

// Coordenadas en puntos desde la esquina superior izquierda para ambas salidas.
export function pagina(año, mes, pie, fiestas) {
  const objetos = []
  const linea = (x,y,u,v) => objetos.push({x,y,u,v})
  function texto(t,x,y,size,font=0,rojo=false,alineacion='middle') {
    objetos.push({t:String(t),x,y,size,font,rojo,alineacion})
  }
  const inicio = pie ? 101.3 : 103.3
  const h = pie ? 88 : 94
  const titulo = meses[mes].toUpperCase()
  texto(titulo,420.5,inicio-38,64,2)
  texto(año,762,inicio-64,26,2)
  if (pie) texto(titulo,420.5,570,22,2)
  dias.forEach((d,i)=>texto(d,78.5+i*114,inicio-6,16,1))
  for(let i=0;i<=7;i++) linea(21.5+i*114,inicio,21.5+i*114,inicio+h*5)
  for(let i=0;i<=5;i++) linea(21.5,inicio+i*h,819.5,inicio+i*h)
  const offset = (new Date(año,mes,1).getDay()+6)%7
  const total = new Date(año,mes+1,0).getDate()
  for(let d=1;d<=total;d++) {
    const indice = offset+d-1, col = indice%7
    const x = 21.5+114*col, y = inicio+h*Math.min(4,Math.floor(indice/7))
    const rojo = col===6 || fiestas.includes(dos(mes+1)+'-'+dos(d))
    if(indice>=35) {
      linea(x,y,x+114,y+h)
      texto(d,x+6,y+h-6,36,0,rojo,'start')
    } else texto(d,x+108,y+33,36,0,rojo,'end')
  }
  return objetos
}

export function vista(objetos) {
  return '<svg viewBox="0 0 841.89 595.28" xmlns="http://www.w3.org/2000/svg">' +
    objetos.map(({x,y,u,v,t,size,font,rojo,alineacion})=> t ?
      `<text x="${x}" y="${y}" text-anchor="${alineacion}" font-size="${size}" font-style="${font?'italic':'normal'}" font-weight="${font===2?'bold':'normal'}" fill="${rojo?'red':'black'}">${t}</text>` :
      `<path d="M${x} ${y}L${u} ${v}" stroke="black"/>`
    ).join('') + '</svg>'
}

// Métricas de las fuentes Times estándar de PDF en milésimas de em.
const widths = [
  {},
  {L:556,u:500,n:500,e:444,s:389,M:833,a:500,r:389,t:278,i:278,é:444,c:444,o:500,l:278,J:444,v:444,V:611,S:500,á:500,b:500,d:500,D:722,m:722,g:500},
  {A:667,B:667,C:667,D:722,E:667,F:667,G:722,I:389,J:500,L:611,M:889,N:722,O:722,P:611,R:667,S:556,T:611,U:722,V:667,Z:611}
]
function comandos({x,y,u,v,t,size,font,rojo,alineacion}) {
  if(!t) return `0 G ${x} ${alto-y} m ${u} ${alto-v} l S\n`
  const w = [...t].reduce((s,c)=>s+(widths[font][c]??500),0)*size/1000
  const pos = x - (alineacion==='start'?0:alineacion==='end'?w:w/2)
  return `${rojo?1:0} 0 0 rg BT /F${font} ${size} Tf ${pos} ${alto-y} Td (${t}) Tj ET\n`
}

export function pdf(año,pie,fiestas) {
  const ids = meses.map((_,i)=>6+i*2+' 0 R')
  const objetos = ['<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count 12 /Kids [${ids.join(' ')}] >>`,
    ...['Roman','Italic','BoldItalic'].map(f=>`<< /Type /Font /Subtype /Type1 /BaseFont /Times-${f} /Encoding /WinAnsiEncoding >>`)]
  for(let i=0;i<12;i++){
    const stream = pagina(año,i,pie,fiestas).map(comandos).join('')
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ancho} ${alto}] /Resources << /Font << /F0 3 0 R /F1 4 0 R /F2 5 0 R >> >> /Contents ${7+i*2} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}endstream`)
  }
  let salida = '%PDF-1.4\n'
  const n = objetos.length+1
  let tabla = 'xref\n0 '+n+'\n0000000000 65535 f \n'
  objetos.forEach((obj,i)=>{
    tabla += String(salida.length).padStart(10,'0')+' 00000 n \n'
    salida += (i+1)+' 0 obj\n'+obj+'\nendobj\n'
  })
  salida += tabla+'trailer\n<< /Size '+n+' /Root 1 0 R >>\nstartxref\n'+salida.length+'\n%%EOF\n'
  return Uint8Array.from(salida,c=>c.charCodeAt(0))
}
