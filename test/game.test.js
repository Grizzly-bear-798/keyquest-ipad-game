import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Run, letterFor, dailyGoal} from '../game.js';

test('only individual alphabet keys count', () => {
  for (const key of [' ', '.', '-', 'Enter', 'Backspace', 'Shift', '好', '1']) assert.equal(letterFor({key}), '');
  for (const flag of ['isComposing', 'repeat', 'altKey', 'ctrlKey','metaKey']) assert.equal(letterFor({key:'a', [flag]: true}), '');
  assert.equal(letterFor({key:'x'}), 'X');
  assert.equal(letterFor({key:'Unidentified',code:'KeyR'}), 'R');
});

test('time, target and lock survive pausing; the deadline counts before a keystroke', () => {
  const g = new Run('rush','words');
  const word = g.targets[2].text;
  g.start(121);
  g.input(word[0],123);
  g.pause(125);
  assert.equal(g.input(word[1], 150),null);
  assert.equal(g.time,56);
  g.start(1010);
  assert.equal(g.lock, 2);
  g.input(word[1],1011);
  g.input(word[2],1012);
  assert.equal(g.wpm,6);
  assert.equal(g.time,54);
  assert.equal(g.takedowns,1);
  assert.equal(g.input(g.targets[1].text[0],1066),null);
  assert.equal(g.reason,'time');
  assert.equal(g.correct,3);
});

test('daily waves are invariant to lane order, end after 24, and vary by date', () => {
  const route = (day, order) => {
    const g = new Run('daily','keys',day);
    g.start(0);
    const seen = [];
    for (let i=0;i<dailyGoal/3;i++) {
      seen.push(g.targets.map(t=>t.text));
      for(const index of order) for (const c of g.targets[index].text) g.input(c, g.elapsed+0.21);
    }
    assert.equal(g.reason, 'complete');
    assert.equal(g.accuracy, 100);
    return seen;
  };
  const path=route('2026-12-25',[0,1,2]);
  assert.deepEqual(path,route('2026-12-25',[2,0,1]));
  assert.notDeepEqual(path,route('2026-12-26',[2,0,1]));
});

test('long play stays unambiguous and typable', () => {
  for(const drill of ['mixed','words','keys']) {
    const g = new Run('endless',drill, '2026-12-25', 456);
    g.start(0);
    for(let i=0;i<800;i++) {
      assert.equal(new Set(g.targets.map(t=>t.text[0])).size,3);
      const word = g.targets[i%3].text;
      assert.match(word,/^[A-Z]{1,9}$/);
      for(const key of word) g.input(key,g.elapsed+0.3);
      assert.equal(g.takedowns, i+1);
    }
    assert.equal(g.errors,0);
  }
});

test('boost, shielding, damage and recovery', () => {
  const g = new Run('endless','keys');
  g.start(0);
  for(let i=1;i<=5;i++) g.input(g.targets[0].text, i);
  assert.equal(g.burst,5);
  assert.equal(g.shields,1);
  const wrong = [...'ABCD'].find(x=>!g.targets.some(t=>t.text===x));
  assert.equal(g.input(wrong,6).blocked, true);
  assert.equal(g.lives,6);
  assert.equal(g.combo,0);
  assert.equal(g.burst,0);
  for(let i=0;i<6;i++) g.input(wrong,7+i);
  assert.equal(g.reason,'damage');
  assert.equal(g.accuracy,42);
  assert.equal(g.peak,5);
});
