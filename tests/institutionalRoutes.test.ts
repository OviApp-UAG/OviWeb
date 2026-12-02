import assert from 'node:assert/strict'
import test from 'node:test'
import { accessRoutes, dataRoutes, institutionalHash } from '../src/app/routes.ts'

test('the demo exposes registration, sign-in, verification and reauthentication routes', () => {
  assert.deepEqual(Object.values(accessRoutes), ['login', 'register', 'verify', 'reauth'])
})

test('legacy routes cannot open ranch administration, capture or imports in OviWeb', () => {
  for (const route of ['#ranchos-propios?registro=1', '#afiliaciones/propias', '#solicitudes/sincronizacion',
    '#datos/nutricion', '#datos/importaciones']) {
    assert.equal(institutionalHash(route), '#seccion-no-disponible')
  }
})

test('legacy inventory and report links lead to institutional views without applying ranch context', () => {
  assert.equal(institutionalHash('#actividad'), '#historial')
  assert.equal(institutionalHash('#mi-rancho'), '#resumen')
  assert.equal(institutionalHash('#datos/inventario?rancho=rancho-propio'), '#ranchos-afiliados')
  assert.equal(institutionalHash('#datos?espacio=rancho'), '#datos')
  assert.equal(institutionalHash('#datos/exportaciones?espacio=rancho'), '#datos/exportaciones')
  assert.deepEqual(Object.values(dataRoutes).map(({ view }) => view), ['indicators', 'exports', 'offline'])
})
