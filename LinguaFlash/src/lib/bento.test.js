import test from 'node:test';
import assert from 'node:assert/strict';
import { answerPoints, createBentoRound, advanceBento, uniqueBentoPairs } from './bento.js';
test('speed points decrease with time, stay bounded and lose bonus after errors', () => {
  assert.equal(answerPoints(0),1000); assert.equal(answerPoints(5000),550); assert.equal(answerPoints(20000),100);
  assert.equal(answerPoints(-20),1000); assert.equal(answerPoints(500,1),100);
});
test('full-list rounds replace only the correct slot and eventually match each word once', () => {
  let round=createBentoRound(18); const answered=[];
  while(round.target!==null){
    const old=round;answered.push(old.target);round=advanceBento(old,false,18);
    assert.equal(new Set(round.board).size,round.board.length);
    assert.ok(!round.board.includes(old.target));
    for(const item of old.board.filter(i=>i!==old.target))assert.ok(round.board.includes(item));
    if(round.board.length===old.board.length){old.board.forEach((item,i)=>{if(item!==old.target)assert.equal(round.board[i],item)})}
  }
  assert.equal(round.correct,18); assert.equal(new Set(answered).size,18);
});
test('timed rounds keep cycling without duplicates and introduce a different word', () => {
  let round=createBentoRound(8);
  for(let n=0;n<150;n++){
    const previous=round;round=advanceBento(round,true,8);
    assert.equal(round.board.length,6);assert.equal(new Set(round.board).size,6);
    assert.notEqual(round.board[previous.board.indexOf(previous.target)],previous.target);
    assert.ok(round.board.includes(round.target));
  }
  assert.equal(round.correct,150);
});
test('small lists remain playable and duplicate translations do not create ambiguous tiles', () => {
  for(const count of [0,1,2,3,4,5,6]){
    let round=createBentoRound(count);
    for(let n=0;n<30&&round.target!==null;n++) {assert.equal(new Set(round.board).size,round.board.length);round=advanceBento(round,true,count)}
  }
  assert.equal(uniqueBentoPairs([{en:'House'},{en:' house '},{en:'Car'}]).length,2);
});
