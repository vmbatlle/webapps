#!/bin/bash
set -eu
cd "$(dirname "$0")"
export ZGZ_DATA="$(mktemp -d)"
base=https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras
fetch_data(){ curl -fsSL --retry 2 "$1" -o "$ZGZ_DATA/$2"; }
for i in 0 500 1000; do
 fetch_data "$base/transporte-urbano/poste-autobus.json?rows=500&start=$i" "bus$i"
done
fetch_data "$base/transporte-urbano/parada-tranvia.json?rows=500" parada-tranvia
fetch_data https://zaragoza.publicbikesystem.net/customer/gbfs/v2/en/station_information station_information
for i in 0 500 1000 1500 2000; do
 fetch_data "$base/equipamiento/aparcamiento-bicicleta.json?rows=500&start=$i" "p$i"
done
python3 prepare.py
