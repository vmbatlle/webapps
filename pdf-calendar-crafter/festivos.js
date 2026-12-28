import {meses, fechasCSV, validar} from './calendario.js'

const origen = 'https://opendata.aragon.es'
const api = origen + '/aod/api/3/action/package_search?q=festivos&rows=100'

async function descargar(url, signal) {
  const res = await fetch(url, {
    signal, cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer', redirect:'error'
  })
  if (!res.ok) throw Error('Error de descarga')
  return res
}

export function seleccionar(datos) {
  const años = new Map()
  for (const ficha of datos.result.results) {
    const año = Number(ficha.name.match(/^calendario-.*festivos.*aragon-(\d{4})$/)?.[1])
    if (!año) continue
    const csv = ficha.resources.filter(r =>
      r.format?.toUpperCase() === 'CSV' &&
      r.url.startsWith(origen + '/datos/catalogo/dataset/'))
    const general = csv.find(r => /ccaa|comunidad/i.test(r.url + ' ' + r.name))
    const local = csv.find(r => /completo|locales/i.test(r.url + ' ' + r.name) &&
      !/provincia/i.test(r.name))
    if (general && local && general !== local) {
      años.set(año, {
        fuente: origen + '/datos/catalogo/dataset/' + encodeURIComponent(ficha.name),
        csv: [general.url, local.url]
      })
    }
  }
  return años
}

async function catalogo(signal) {
  const res = await descargar(api, signal)
  const datos = await res.json()
  if (!datos.success) throw Error('Catálogo no disponible')
  return seleccionar(datos)
}

async function consultarCSV(año, csv, signal) {
  const partes = await Promise.all(csv.map(async (url,i)=>{
    const res = await descargar(url,signal)
    const lista = fechasCSV(await res.text(),i===1,año)
    if(lista.length !== (i===1?2:12)) throw Error('Datos incompletos')
    return lista
  }))
  return validar(partes.flat(),año)
}

const boa = 'https://www.boa.aragon.es/cgi-bin/EBOA/BRSCGI'
const busqueda = boa + '?CMD=VERLST&BASE=BOLE&DOCS=1-20&SEC=OPENDATABOAJSONELI&OUTPUTMODE=JSON&SORT=-PUBL&SEPARADOR=&TITU=fiestas+Y+'
const documento = boa + '?BASE=BOLE&CMD=VERDOC&DOCN='

function fecha([,dia,mes]) {
  const num = meses.findIndex(m=>m.toLowerCase()===mes.toLowerCase())+1
  return String(num).padStart(2,'0')+'-'+dia.padStart(2,'0')
}

// El año de la disposición suele ser anterior al del calendario.
export function leerBOA(registros,año) {
  const comunes = [], locales = [], fuentes = []
  const objetivo = new RegExp('año\\s+'+año+'\\b','i')
  if (Number(registros[0]?.NOrden?.split(' de ')[1]) > registros.length)
    throw Error('Búsqueda incompleta')
  for (const {Titulo,Texto,DOCN} of registros) {
    if (!objetivo.test(Titulo) || !/^\d+$/.test(DOCN)) continue
    const lineas = Texto.split(/<br\s*\/?>/i).map(l=>l.trim())
    if (/^DECRETO .*fiestas labora(?:b)?les.*comunidad autónoma de aragón/i.test(Titulo)) {
      for (const linea of lineas) {
        const match = linea.match(/^[-•]?\s*(\d{1,2}) de ([a-z]+),/i)
        if (match) comunes.push(fecha(match))
      }
      fuentes.push([documento+DOCN,'Decreto autonómico'])
    } else if (/^RESOLUCIÓN .*fiestas.*municipios.*Zaragoza/i.test(Titulo)) {
      for (const linea of lineas) {
        if (!/^Zaragoza[.:]\s/i.test(linea)) continue
        locales.push(...Array.from(linea.matchAll(/\b(\d{1,2}) de ([a-z]+)/gi),fecha))
        fuentes.push([documento+DOCN,'Fiestas locales'])
      }
    }
  }
  if (comunes.length!==12 || locales.length!==2 || fuentes.length!==2)
    throw Error('No hay un calendario completo e inequívoco')
  return {fechas:validar([...comunes,...locales],año),fuentes}
}

export async function consultar(año,signal) {
  try {
    const res = await descargar(busqueda+año,AbortSignal.any([signal,AbortSignal.timeout(8000)]))
    const bytes = await res.arrayBuffer()
    // La interfaz de datos abiertos del BOA devuelve JSON en ISO-8859-1.
    const texto = new TextDecoder('iso-8859-1').decode(bytes)
    return leerBOA(JSON.parse(texto),año)
  } catch (error) {
    if (signal.aborted) throw error
    const info = (await catalogo(signal)).get(año)
    if (!info) throw error
    const fechas = await consultarCSV(año,info.csv,signal)
    return {fechas,fuentes:[[info.fuente,'Aragón Open Data']]}
  }
}
