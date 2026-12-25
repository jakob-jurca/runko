import { check, summary } from '../../tests/harness.mjs'
import { parseDecimal, parseWhole } from '../lib/parse.js'
import { readSeed, dot } from '../lib/onboarding-seed.js'
import { readFileSync } from 'node:fs'
import { REPORT_COMMENT_MAX, REPORT_PLACES, REPORT_REASONS, reportRow } from '../../src/core/report-row.js'
import { t } from '../../src/core/strings.js'

// Slovenian keyboards type a decimal comma.
check('comma decimal parses', parseDecimal('5,2') === 5.2)
check('dot decimal parses', parseDecimal('21.1') === 21.1)
check('whole number parses', parseDecimal('30') === 30)
check('empty is NaN', Number.isNaN(parseDecimal('')))
check('text is NaN', Number.isNaN(parseDecimal('abc')) && Number.isNaN(parseDecimal('5,2,1')))
check('negative is NaN', Number.isNaN(parseDecimal('-3')))
check('a number passes through', parseDecimal(4.5) === 4.5)
check('optional seconds default to 0', parseWhole('') === 0 && parseWhole('  ') === 0)
check('seconds parse', parseWhole('45') === 45)
check('decimal seconds are rejected', Number.isNaN(parseWhole('4.5')))
check('dot() normalises a comma', dot('72,5') === '72.5' && dot(null) === '')

// "What next?" after a goal block.
check('no seed without next', readSeed({}) === null && readSeed({ next: 'x' }) === null)
const repeat = readSeed({ next: 'repeat', main: 'kondicija', weeks: '8', level: '3', secondary: 'hitrost' })
check('repeat seed carries the goal', repeat.next === 'repeat' && repeat.main === 'kondicija' && repeat.weeks === 8 && repeat.level === 3 && repeat.secondary === 'hitrost')
check('unknown goal is dropped', readSeed({ next: 'switch', main: 'nonsense' }).main === '')
check('block length outside 4/8/12 is dropped', readSeed({ next: 'repeat', weeks: '7' }).weeks === null)
check('level is clamped to 1..5', readSeed({ next: 'repeat', level: '99' }).level === 5 && readSeed({ next: 'repeat' }).level === 1)

// A reported coach answer.
const report = reportRow({ userId: 'u', place: 'chat', reason: 'harmful', answer: 'Teci 40 km & več?', comment: '  ' })
check('a report holds only what a reviewer needs', Object.keys(report).sort().join() === 'answer,comment,place,reason,user_id')
check('no words given: none stored', report.comment === null && report.answer === 'Teci 40 km & več?')
check('long texts fit the database', reportRow({ answer: 'a'.repeat(9000), comment: 'b'.repeat(900) }).answer.length === 8000 && reportRow({ comment: 'b'.repeat(900) }).comment.length === REPORT_COMMENT_MAX)
check('every reason has a text', REPORT_REASONS.every((r) => t.mobile.report.reasons[r]))
const v14 = readFileSync(new URL('../../supabase/migration_v14.sql', import.meta.url), 'utf8')
const listed = (column) => new RegExp(`${column} in \\(([^)]+)\\)`).exec(v14)[1].replace(/'/g, '').split(', ')
check('app and database know the same reasons and places', listed('reason').join() === REPORT_REASONS.join() && listed('place').join() === REPORT_PLACES.join())
const sheet = readFileSync(new URL('../components/ReportAnswer.jsx', import.meta.url), 'utf8')
check('reporting never leaves the app', !/Linking|mailto/.test(sheet))

export const result = summary('logic')
