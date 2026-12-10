import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kingBox, mateNote, hasOpposition, loosePiece, hintReason } from '../src/tutor/endgame';

test('caixa do rei: torre cortando a 4ª fileira', () => {
  // Ta4, rei preto em e5: o rei fica preso nas fileiras 5-8 (b..h e a coluna a é atacada)
  const box = kingBox('8/8/8/4k3/R7/8/8/4K3 b - - 0 1', 'b');
  assert.equal(box.size, 28);
  assert.ok(!box.has('e4'));
});

test('caixa encolhe com Ta4 e a nota diz isso', () => {
  const n = mateNote('8/8/8/4k3/8/8/8/R3K3 w - - 0 1', 'a1a4', 'w');
  assert.equal(n?.kind, 'good');
  assert.match(n!.lines[0], /48\* → \*28\*/);
});

test('torre solta perto do rei dele é alerta', () => {
  assert.deepEqual(loosePiece('8/8/8/4k3/4R3/8/8/4K3 b - - 0 1', 'w'), { sq: 'e4', name: 'torre' });
  assert.equal(mateNote('8/8/8/4k3/8/8/8/R3K3 w - - 0 1', 'a1a5', 'w')?.kind, 'good'); // a5 é xeque e a torre está longe
  assert.equal(mateNote('8/8/8/4k3/8/8/8/4K2R w - - 0 1', 'h1e1', 'w'), null); // lance ilegal
});

test('oposição', () => {
  assert.equal(hasOpposition('4k3/8/4K3/4P3/8/8/8/8 b - - 0 1', 'w'), true);
  assert.equal(hasOpposition('4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', 'w'), false);
});

test('dica explica a aproximação do rei', () => {
  const r = hintReason('8/8/8/4k3/R7/8/8/4K3 w - - 0 1', 'e1e2', 'w', 'mate');
  assert.ok(r.join(' ').includes('aproxima'));
  // o rei branco em e1 tapa a linha da torre: g1 e h1 ficam livres (48 casas)
  assert.deepEqual(hintReason('8/8/8/4k3/8/8/8/R3K3 w - - 0 1', 'a1a4', 'w', 'mate'), ['// a caixa do rei encolhe de 48 para 28 casas.']);
});
