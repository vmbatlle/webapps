import {meses, pagina, vista, pdf} from './calendario.js'

import {consultar} from './festivos.js'

const el = id => document.getElementById(id)
const year = el('year')
const foot = el('foot')
const download = el('download')
let mes = 0, fechas
let solicitud

function mostrar(delta = 0) {
  mes = (mes + delta + 12) % 12
  el('month').textContent = meses[mes]
  el('count').textContent = (mes+1)+' de 12'
  el('paper').setAttribute('aria-label', meses[mes]+' de '+year.value)
  el('paper').innerHTML = fechas ? vista(pagina(+year.value,mes,foot.checked,fechas)) : ''
}

function fuente(url,nombre) {
  const a = document.createElement('a')
  a.href = url
  a.target = '_blank'
  a.rel = 'noreferrer'
  a.textContent = nombre
  el('sources').append(a)
}

function error(mensaje) {
  el('status').textContent = mensaje
  el('retry').hidden = false
}

async function cambiar() {
  solicitud?.abort()
  const actual = solicitud = new AbortController()
  const año = +year.value
  fechas = null
  download.disabled = true
  el('retry').hidden = true
  mostrar()
  el('sources').replaceChildren()
  el('status').textContent = 'Consultando fechas…'
  const limite = setTimeout(()=>actual.abort(),12000)
  try {
    const resultado = await consultar(año,actual.signal)
    if(actual !== solicitud) return
    fechas = resultado.fechas
    for (const [url,nombre] of resultado.fuentes) {
      if (el('sources').childNodes.length) el('sources').append(' · ')
      fuente(url,nombre)
    }
    el('status').textContent = '14 festivos consultados en línea'
    mostrar()
    download.disabled = false
  } catch {
    if(actual === solicitud) error('No se pudieron verificar los 14 festivos de '+año+'.')
  } finally {
    clearTimeout(limite)
  }
}

el('prev').onclick = ()=>mostrar(-1)
el('next').onclick = ()=>mostrar(1)
foot.onchange = ()=>mostrar()
year.onchange = cambiar
download.onclick = ()=>{
  const link = document.createElement('a')
  link.download = 'Calendario Zaragoza '+year.value+(foot.checked?' - mes abajo':'')+'.pdf'
  link.href = URL.createObjectURL(new Blob([pdf(+year.value,foot.checked,fechas)],{type:'application/pdf'}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}

const hoy = new Date().getFullYear()
for(let año=hoy+1; año>=2026; año--) year.add(new Option(año,año))
const solicitado = Number(new URLSearchParams(location.search).get('year'))
year.value = Number.isInteger(solicitado) && solicitado>=2026 && solicitado<=hoy+1 ? solicitado : hoy
year.disabled = false
el('retry').onclick = cambiar
cambiar()
