/**
 * reports.js — a runner's report of a coach answer, kept in our own database
 * (answer_reports, migration_v14). Only what a reviewer needs: the answer,
 * where it stood, the reason and, if given, the runner's own words.
 */
import { supabase } from './supabase'
import { reportRow } from './report-row.js'

/** Throws when the report did not arrive; the caller says so. */
export async function sendReport(report) {
  // Nothing is read back: the runner has it on screen.
  const { error } = await supabase.from('answer_reports').insert(reportRow(report))
  if (error) throw error
}
