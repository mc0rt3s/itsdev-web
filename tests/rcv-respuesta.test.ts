import test from 'node:test';
import assert from 'node:assert/strict';
import { unirCookies, filasDeRespuesta, SiiBloqueoError } from '../src/lib/dte/rcv-respuesta.ts';

test('unirCookies: el último valor de cada nombre gana', () => {
  assert.equal(unirCookies(['TOKEN=viejo', 'A=1', 'TOKEN=nuevo']), 'TOKEN=nuevo; A=1');
});

test('unirCookies: conserva valores con = dentro', () => {
  assert.equal(unirCookies(['X=a=b']), 'X=a=b');
});

test('filasDeRespuesta: 0 devuelve las filas', () => {
  assert.deepEqual(filasDeRespuesta('{"respEstado":{"codRespuesta":0},"data":["a","b"]}'), ['a', 'b']);
});

test('filasDeRespuesta: 99 sin documentos devuelve lista vacía, no revienta', () => {
  assert.deepEqual(filasDeRespuesta('{"respEstado":{"codRespuesta":99},"data":null}'), []);
});

test('filasDeRespuesta: 98 lanza SiiBloqueoError (no reintentar)', () => {
  assert.throws(() => filasDeRespuesta('{"respEstado":{"codRespuesta":98}}'), SiiBloqueoError);
});

test('filasDeRespuesta: HTML u otro texto no JSON lanza error', () => {
  assert.throws(() => filasDeRespuesta('<html>'), /no es JSON/);
});

test('filasDeRespuesta: 0 sin data lanza error', () => {
  assert.throws(() => filasDeRespuesta('{"respEstado":{"codRespuesta":0},"data":null}'), /sin data/);
});
