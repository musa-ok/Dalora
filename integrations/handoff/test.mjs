import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {mkdtempSync, writeFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {update} from './handoff.mjs'

const event = {type:'completed', time:new Date().toISOString(), state:{key:'a'},
  result:{value:{gate:{verdict:'pass',required_checks:[{id:'textual_merge',status:'passed'}]}}}}
const observed = update(null,event)
test('a new check or error drops all previous evidence', () => {
  for (const type of ['changed','checking','error','unexpected']) {
    assert.equal(update(observed,{...event,type}).verdict,undefined)
  }
})
test('heartbeat only preserves the same snapshot', () => {
  const beat = {...event,type:'heartbeat'}
  assert.equal(update(observed,beat).verdict,'pass')
  assert.equal(update(observed,{...beat,state:{key:'b'}}).verdict,undefined)
  assert.equal(update(update(observed,{...event,type:'changed'}),beat).verdict,undefined)
})
test('waiting and incomplete reports are unknown', () => {
  assert.equal(update(observed,{...event,result:null}).status,'unknown')
  assert.equal(update(observed,{...event,result:{value:{gate:{verdict:'pass'}}}}).status,'unknown')
})
test('reader discards stale verdicts and returns nonzero on failure', () => {
  const dir = mkdtempSync(join(tmpdir(),'handoff-test-'))
  try {
    const file = join(dir,'current.json')
    function read(data) {
      writeFileSync(file,JSON.stringify(data))
      return spawnSync(process.execPath,[fileURLToPath(new URL('./read.mjs',import.meta.url)),file])
    }
    assert.equal(read(observed).status,0)
    assert.equal(read({...observed,verdict:'fail'}).status,1)
    const stale = read({...observed,time:'2000-01-01T00:00:00Z'})
    assert.equal(stale.status,1)
    assert.deepEqual(JSON.parse(stale.stdout),{status:'stale'})
  } finally { rmSync(dir,{recursive:true}) }
})
