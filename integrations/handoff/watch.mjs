import {mkdtempSync, renameSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {update} from './handoff.mjs'

const dir = mkdtempSync(join(tmpdir(), 'radar-handoff-'))
const file = join(dir, 'current.json')
function publish(data) {
  writeFileSync(file + '.new', JSON.stringify(data, null, 2) + '\n', {mode: 0o600})
  renameSync(file + '.new', file)
}
let current = {status: 'waiting'}
publish(current)
console.log(file)
try {
  for await (const line of createInterface({input: process.stdin})) {
    current = update(current, JSON.parse(line))
    publish(current)
  }
} finally {
  publish({status: 'offline'})
}
