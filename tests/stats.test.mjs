import test from 'node:test';
import assert from 'node:assert/strict';
import {measure, csv} from '../wwwroot/stats.mjs';

const a = {id:'v', timestamp:100, bytesReceived:18000, framesDecoded:24,
  packetsReceived:200, packetsLost:3, jitter:0.001};
const b = {...a, timestamp:2100, bytesReceived:218000, framesDecoded:72,
  packetsReceived:398, packetsLost:5, jitter:0.004};

test('rates use elapsed milliseconds and interval loss', ()=>{
  assert.deepEqual(measure(b,a),[800,24,4,1]);
});
test('skip missing baseline, duplicate timestamps and SSRC changes', ()=>{
  assert.equal(measure(a),undefined);
  assert.equal(measure(a,a),undefined);
  assert.equal(measure({...b,id:'other'},a),undefined);
  assert.equal(measure({...b,bytesReceived:1},a),undefined);
});
test('late packets cannot give a negative loss rate', ()=>{
  assert.equal(measure({...b,packetsLost:2},a)[3],0);
});
test('unavailable jitter and loss remain blank', ()=>{
  const values = measure({...a,timestamp:1100,jitter:undefined},a);
  assert.deepEqual(values,[0,0,null,null]);
  assert.equal(csv([['test',...values]]).split('\r\n')[1],'test,0,0,,');
});
