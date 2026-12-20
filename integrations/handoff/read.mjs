import {readFileSync} from 'node:fs'
const data = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const age = Date.now() - Date.parse(data.time)
const fresh = age >= 0 && age <= 60000
const output = data.status === 'observed' && !fresh ? {status: 'stale'} : data
console.log(JSON.stringify(output, null, 2))
if (output.status !== 'observed' || output.verdict !== 'pass') process.exitCode = 1
