/**
 * runners.mjs — what an experienced coach would want to see in the plan of
 * 42 different runners. WRITTEN BEFORE the engine was redesigned (branch
 * runko-10, 2026-12-23): the engine is measured against this file, never the
 * other way round. Sources behind every number: docs/PLAN-QUALITY.md.
 *
 * `coach`  the expectation in words, as a head coach would brief an assistant
 * `want`   the part of it a test can check:
 *   weeks       plan length
 *   days        most run days in a week
 *   peakLong    [min, max] km of the longest training run
 *   peakWeek    [min, max] km of the biggest training week
 *   blocks      at least this many different training phases
 *   kinds       at least this many different kinds of session over the plan
 *   quality     'none' (easy running only), 'gentle' (strides, hills, playful
 *               pick-ups, nothing at threshold or faster) or 'full'
 *   milestones  at least this many tests, tune-ups or first-time distances
 *   race        true: ends on race day, after a taper
 *   advice      'days' when the chosen days limit the goal and the plan must say so
 *   racePace    true: the last block practises goal pace
 */
export const TODAY = new Date('2026-09-21T09:00:00') // a Monday

/** The Sunday of plan week n. */
export const sundayOfWeek = (n) => {
  const d = new Date('2026-09-21T12:00:00')
  d.setDate(d.getDate() + n * 7 - 1)
  return d.toISOString().slice(0, 10)
}

const healthy = { pregnancy_status: 'none', pain_at_rest: false, injury_last_12m: false, break_days: 0 }
const runner = (id, title, profile, coach, want) => ({ id, title, profile: { ...healthy, ...profile }, coach, want })
const race = (km, week, time) => ({ target_distance_km: km, event_date: sundayOfWeek(week), ...(time ? { target_time_min: time } : {}) })

export const RUNNERS = [
  // --- the owner's case and its neighbours ---------------------------------------
  runner('half-52w-2d', 'Polmaraton čez eno leto, 2 teka na teden (prijavljeni primer)',
    { age: 27, fitness_level: 'intermediate', experience_months: 18, weekly_volume_km: 16, longest_run_km: 8, days_per_week: 2, ...race(21.1, 52) },
    'Two runs with two different jobs all year: a midweek quality run and a weekend long run. A year is several cycles, not one: aerobic base with strides and hills, a 5 km block, a threshold/10 km block, then 12-14 weeks for the half. Each cycle ends in a test. Long run climbs in waves from 8 to about 18-19 km, with lighter weeks. Say honestly that two runs are enough to finish well, and that an optional third easy run or cross-training would help most.',
    { weeks: 52, days: 2, peakLong: [17, 20], peakWeek: [24, 34], blocks: 5, kinds: 9, quality: 'full', milestones: 4, race: true, advice: 'days', racePace: true }),
  runner('half-52w-2d-beginner', 'Začetnik, polmaraton čez eno leto, 2 teka',
    { age: 34, fitness_level: 'beginner', experience_months: 3, weekly_volume_km: 10, longest_run_km: 5, days_per_week: 2, ...race(21.1, 52) },
    'Months 1-3 only easy running with strides and rolling hills; light quality once running has been regular for about half a year. Long run 5 to about 17-18 km over the year with milestones at 10 and 15 km. Never two copies of the same run in a week.',
    { weeks: 52, days: 2, peakLong: [16, 19], peakWeek: [21, 32], blocks: 4, kinds: 7, quality: 'full', milestones: 4, race: true, advice: 'days' }),
  runner('half-16w-2d', 'Polmaraton čez 16 tednov, 2 teka',
    { age: 38, fitness_level: 'intermediate', experience_months: 30, weekly_volume_km: 18, longest_run_km: 10, days_per_week: 2, ...race(21.1, 16) },
    'One race build: 3-4 weeks base, then threshold, then half pace inside both the midweek run and some long runs. Long run 10 to 17-19 km. Tune-up 10 km about 4-5 weeks out.',
    { weeks: 16, days: 2, peakLong: [16, 20], peakWeek: [24, 33], blocks: 3, kinds: 6, quality: 'full', milestones: 1, race: true, advice: 'days', racePace: true }),
  runner('half-52w-4d', 'Polmaraton čez eno leto, 4 teki',
    { age: 31, fitness_level: 'intermediate', experience_months: 24, weekly_volume_km: 25, longest_run_km: 11, days_per_week: 4, ...race(21.1, 52) },
    'Same yearly cycles as the 2-day runner but a real week: one or two quality days, easy runs of different lengths, long run to 19-21 km. Volume about 45-55 km at the peak.',
    { weeks: 52, days: 4, peakLong: [18, 22], peakWeek: [40, 58], blocks: 5, kinds: 10, quality: 'full', milestones: 4, race: true, racePace: true }),

  // --- 5 km --------------------------------------------------------------------------
  runner('5k-zero-12w', 'Od nič do 5 km v 12 tednih, 3 dni',
    { age: 35, fitness_level: 'beginner', experience_months: 0, weekly_volume_km: 0, days_per_week: 3, ...race(5, 12) },
    'Couch-to-5K: run-walk three times a week by minutes, a rest day between, running share up a little each week, 25-30 minutes non-stop near the end, then the event. No speed.',
    { weeks: 12, days: 3, quality: 'none', race: true }),
  runner('5k-zero-26w', 'Od nič do 5 km v 26 tednih, 3 dni',
    { age: 44, fitness_level: 'beginner', experience_months: 0, weekly_volume_km: 0, days_per_week: 3, ...race(5, 26) },
    'Run-walk ladder first, then the rest of the time is used: longer easy runs, strides, rolling hills, playful pick-ups, longest run about 8 km so that 5 km feels short.',
    { weeks: 26, days: 3, peakLong: [6, 9], blocks: 3, kinds: 5, quality: 'gentle', milestones: 1, race: true }),
  runner('5k-4w-sharpen', '5 km čez 4 tedne, že teče',
    { age: 29, fitness_level: 'intermediate', experience_months: 36, weekly_volume_km: 28, longest_run_km: 11, days_per_week: 4, ...race(5, 4) },
    'No time to build, only to sharpen: keep the volume, two quality sessions in weeks 1-3 (intervals, 5 km pace), one-week taper. No jump in distance.',
    { weeks: 4, days: 4, peakLong: [9, 13], peakWeek: [25, 34], blocks: 2, kinds: 4, quality: 'full', race: true, racePace: true }),
  runner('5k-10w-sub25', '5 km pod 25 min, 10 tednov, 3 dni',
    { age: 33, fitness_level: 'intermediate', experience_months: 30, weekly_volume_km: 22, longest_run_km: 9, days_per_week: 3, ...race(5, 10, 25) },
    'One interval day, one tempo or hill day alternating, one long easy run of 10-12 km. 5 km pace repetitions grow through the last block. A test about 3-4 weeks out.',
    { weeks: 10, days: 3, peakLong: [9, 13], peakWeek: [22, 34], blocks: 3, kinds: 6, quality: 'full', milestones: 1, race: true, racePace: true }),
  runner('5k-10w-advanced', '5 km v 18:30, 6 dni',
    { age: 28, fitness_level: 'advanced', experience_months: 96, weekly_volume_km: 62, longest_run_km: 18, days_per_week: 6, ...race(5, 10, 18.5) },
    'High easy volume held around 60-70 km, two real quality days (VO2max intervals, threshold, later race pace and 200-400 m), long run 16-18 km, a recovery jog the day after hard work.',
    { weeks: 10, days: 6, peakLong: [15, 20], peakWeek: [58, 76], blocks: 3, kinds: 7, quality: 'full', race: true, racePace: true }),
  runner('5k-40w-3d', '5 km čez 40 tednov, 3 dni',
    { age: 41, fitness_level: 'intermediate', experience_months: 14, weekly_volume_km: 15, longest_run_km: 7, days_per_week: 3, ...race(5, 40) },
    'Several cycles: base and hills, a 10 km endurance cycle, a threshold cycle, then the 5 km block. A test ends each.',
    { weeks: 40, days: 3, peakLong: [10, 14], peakWeek: [24, 38], blocks: 5, kinds: 9, quality: 'full', milestones: 3, race: true, racePace: true }),
  runner('5k-8w-1d', '5 km čez 8 tednov, 1 tek na teden',
    { age: 46, fitness_level: 'beginner', experience_months: 10, weekly_volume_km: 5, longest_run_km: 5, days_per_week: 1, ...race(5, 8) },
    'With one run the run itself must vary: easy longer, rolling, with pick-ups. Up to 7-8 km. Say that one run maintains more than it builds and suggest walking or cycling twice a week.',
    { weeks: 8, days: 1, peakLong: [6, 9], kinds: 3, quality: 'gentle', race: true, advice: 'days' }),

  // --- 10 km -------------------------------------------------------------------------
  runner('10k-12w-novice', '10 km čez 12 tednov, 3 dni, 8 mesecev teka',
    { age: 36, fitness_level: 'beginner', experience_months: 8, weekly_volume_km: 14, longest_run_km: 6, days_per_week: 3, ...race(10, 12) },
    'One light quality session a week (fartlek, hills, short tempo), an easy run, a long run 6 to 10-12 km. The race distance is covered once before race day.',
    { weeks: 12, days: 3, peakLong: [9, 13], peakWeek: [19, 30], blocks: 3, kinds: 6, quality: 'full', milestones: 1, race: true }),
  runner('10k-12w-sub45', '10 km v 45 min, 5 dni',
    { age: 28, fitness_level: 'intermediate', experience_months: 36, weekly_volume_km: 40, longest_run_km: 15, days_per_week: 5, ...race(10, 12, 45) },
    'Two quality days: threshold and VO2max in the build, 10 km pace late; long run 15-17 km; peak near 50 km; 5 km test around week 7-9.',
    { weeks: 12, days: 5, peakLong: [14, 18], peakWeek: [42, 56], blocks: 3, kinds: 7, quality: 'full', milestones: 1, race: true, racePace: true }),
  runner('10k-20w-2d', '10 km čez 20 tednov, 2 teka',
    { age: 50, fitness_level: 'intermediate', experience_months: 40, weekly_volume_km: 14, longest_run_km: 8, days_per_week: 2, ...race(10, 20) },
    'Quality run plus long run; a base cycle ending in a 5 km test, then the 10 km build. Long run to 12-14 km. Lighter week every third week at 50.',
    { weeks: 20, days: 2, peakLong: [11, 15], peakWeek: [18, 26], blocks: 4, kinds: 7, quality: 'full', milestones: 2, race: true }),
  runner('10k-14w-advanced-7d', '10 km, 7 dni, izkušen',
    { age: 30, fitness_level: 'advanced', experience_months: 120, weekly_volume_km: 85, longest_run_km: 20, days_per_week: 7, ...race(10, 14, 35) },
    'Two quality days plus a long run with some steady running; the other days easy and of clearly different length, with one very short recovery run. Peak about 90-100 km.',
    { weeks: 14, days: 7, peakLong: [18, 23], peakWeek: [84, 108], blocks: 3, kinds: 7, quality: 'full', race: true, racePace: true }),
  runner('10k-zero-30w', 'Od nič do 10 km v 30 tednih',
    { age: 39, fitness_level: 'beginner', experience_months: 0, weekly_volume_km: 0, days_per_week: 3, ...race(10, 30) },
    'Ladder to 30 minutes, then kilometres: easy running with strides, hills, playful pick-ups; milestones at 5 and about 8-10 km. No threshold or interval work in the first half year.',
    { weeks: 30, days: 3, peakLong: [8, 12], blocks: 3, kinds: 5, quality: 'gentle', milestones: 2, race: true }),
  runner('10k-6w-short', '10 km čez 6 tednov, 4 dni',
    { age: 32, fitness_level: 'intermediate', experience_months: 36, weekly_volume_km: 26, longest_run_km: 10, days_per_week: 4, ...race(10, 6) },
    'Short build: threshold straight away, 10 km pace, long run 10 to 13 km, one-week taper.',
    { weeks: 6, days: 4, peakLong: [10, 14], peakWeek: [26, 38], blocks: 3, kinds: 5, quality: 'full', race: true, racePace: true }),

  // --- half marathon -------------------------------------------------------------------
  runner('half-12w-3d', 'Polmaraton čez 12 tednov, 3 dni',
    { age: 35, fitness_level: 'intermediate', experience_months: 24, weekly_volume_km: 25, longest_run_km: 11, days_per_week: 3, ...race(21.1, 12) },
    'FIRST-like week: a quality run, an easy run, a long run. Long run 11 to 18 km with a cutback; 10 km tune-up near week 8-9.',
    { weeks: 12, days: 3, peakLong: [16, 20], peakWeek: [31, 44], blocks: 3, kinds: 6, quality: 'full', milestones: 1, race: true, racePace: true }),
  runner('half-14w-140', 'Polmaraton v 1:40, 5 dni',
    { age: 34, fitness_level: 'intermediate', experience_months: 60, weekly_volume_km: 42, longest_run_km: 16, days_per_week: 5, ...race(21.1, 14, 100) },
    'Threshold is the engine: cruise intervals to continuous tempo, then half pace 3 x 3 km to 2 x 5 km; long runs to 20-22 km, some with a steady or half-pace finish. Peak 52-62 km.',
    { weeks: 14, days: 5, peakLong: [19, 23], peakWeek: [50, 66], blocks: 3, kinds: 8, quality: 'full', milestones: 1, race: true, racePace: true }),
  runner('half-10w-thin', 'Polmaraton čez 10 tednov, tanka osnova, 4 dni',
    { age: 27, fitness_level: 'intermediate', experience_months: 18, weekly_volume_km: 20, longest_run_km: 8, days_per_week: 4, ...race(21.1, 10) },
    'Finishing, not a time: priority to the long run, 8 to about 15-16 km, one light quality day. The plan says the goal is a stretch.',
    { weeks: 10, days: 4, peakLong: [13, 17], peakWeek: [27, 40], blocks: 2, kinds: 5, quality: 'full', race: true }),
  runner('half-zero-52w', 'Od nič do polmaratona v enem letu, 3 dni',
    { age: 34, fitness_level: 'beginner', experience_months: 0, weekly_volume_km: 0, days_per_week: 3, ...race(21.1, 52) },
    'Run-walk ladder, 5 km, 10 km, then the half: a year of clear milestones. Easy only for the first half year; light quality after that.',
    { weeks: 52, days: 3, peakLong: [16, 19], blocks: 5, kinds: 7, quality: 'full', milestones: 4, race: true }),
  runner('half-5w-zero', 'Polmaraton čez 5 tednov brez teka',
    { age: 20, fitness_level: 'beginner', experience_months: 0, weekly_volume_km: 0, days_per_week: 4, ...race(21.1, 5) },
    'Not safe; the runner is told so and offered a 5 km or a later half. The default plan is run-walk.',
    { days: 3, quality: 'none' }),
  runner('half-24w-masters62', '62 let, polmaraton čez 24 tednov, 4 dni',
    { age: 62, fitness_level: 'intermediate', experience_months: 180, weekly_volume_km: 30, longest_run_km: 12, days_per_week: 4, ...race(21.1, 24) },
    'Same development, more recovery: lighter week every third, three days between hard sessions, one quality day a week, hills kept short. Long run to 17-19 km.',
    { weeks: 24, days: 4, peakLong: [16, 20], peakWeek: [36, 50], blocks: 4, kinds: 8, quality: 'full', milestones: 2, race: true }),
  runner('half-16w-advanced', 'Polmaraton v 1:22, 6 dni',
    { age: 31, fitness_level: 'advanced', experience_months: 96, weekly_volume_km: 70, longest_run_km: 22, days_per_week: 6, ...race(21.1, 16, 82) },
    'Two quality days and a purposeful long run of 22-25 km, a medium-long midweek run, peak 80-90 km, 10 km tune-up.',
    { weeks: 16, days: 6, peakLong: [21, 26], peakWeek: [74, 95], blocks: 3, kinds: 8, quality: 'full', milestones: 1, race: true, racePace: true }),
  runner('half-52w-1d', 'Polmaraton čez eno leto, 1 tek na teden',
    { age: 33, fitness_level: 'intermediate', experience_months: 48, weekly_volume_km: 10, longest_run_km: 9, days_per_week: 1, ...race(21.1, 52) },
    'One run a week does not prepare a half properly: say so and offer 10 km or a second day. Whatever is built must still vary and lead somewhere.',
    { days: 1, kinds: 5, race: true, advice: 'days' }),

  // --- marathon -----------------------------------------------------------------------
  runner('mar-18w-first', 'Prvi maraton, 18 tednov, 4 dni',
    { age: 34, fitness_level: 'intermediate', experience_months: 40, weekly_volume_km: 42, longest_run_km: 18, days_per_week: 4, marathons_completed: 0, ...race(42.2, 18) },
    'Long run up every other week to 30-32 km (or three hours), easier long runs between; one threshold or marathon-pace day; half-marathon tune-up; three-week taper.',
    { weeks: 18, days: 4, peakLong: [28, 33], peakWeek: [52, 72], blocks: 3, kinds: 7, quality: 'full', milestones: 1, race: true, racePace: true }),
  runner('mar-52w-beginner', 'Začetnik, maraton čez eno leto, 4 dni',
    { age: 30, fitness_level: 'beginner', experience_months: 6, weekly_volume_km: 14, longest_run_km: 7, days_per_week: 4, ...race(42.2, 52) },
    'The year has a story: 10 km in spring, a half around week 30-34, then the marathon block. Long run to about three hours. Mostly easy with one quality day.',
    { weeks: 52, days: 4, peakLong: [24, 32], peakWeek: [44, 66], blocks: 5, kinds: 9, quality: 'full', milestones: 5, race: true }),
  runner('mar-18w-advanced', 'Maraton v 2:55, 6 dni',
    { age: 36, fitness_level: 'advanced', experience_months: 120, weekly_volume_km: 78, longest_run_km: 26, days_per_week: 6, marathons_completed: 4, ...race(42.2, 18, 175) },
    'Medium-long midweek run, threshold, marathon-pace long runs growing to 14-20 km at pace, longest 32-35 km, peak 95-110 km, three-week taper.',
    { weeks: 18, days: 6, peakLong: [30, 35], peakWeek: [88, 115], blocks: 3, kinds: 8, quality: 'full', milestones: 1, race: true, racePace: true }),
  runner('mar-24w-slow', 'Počasnejši maratonec, 52 let, 5 dni',
    { age: 52, fitness_level: 'beginner', experience_months: 48, weekly_volume_km: 38, longest_run_km: 18, days_per_week: 5, ...race(42.2, 24) },
    'Time on feet is capped at three hours, so the longest run is about 23-26 km; frequency and medium-long runs carry the rest. Lighter week every third.',
    { weeks: 24, days: 5, peakLong: [21, 27], peakWeek: [48, 66], blocks: 4, kinds: 7, quality: 'full', milestones: 1, race: true }),
  runner('mar-20w-3d', 'Maraton, 20 tednov, 3 dni',
    { age: 40, fitness_level: 'intermediate', experience_months: 60, weekly_volume_km: 34, longest_run_km: 18, days_per_week: 3, ...race(42.2, 20) },
    'Three key runs (FIRST): intervals or hills, tempo or marathon pace, long run to 30-32 km. Advise two cross-training sessions.',
    { weeks: 20, days: 3, peakLong: [27, 33], peakWeek: [46, 62], blocks: 4, kinds: 7, quality: 'full', milestones: 1, race: true, advice: 'days', racePace: true }),
  runner('mar-20w-2d', 'Maraton, 20 tednov, 2 dni',
    { age: 36, fitness_level: 'intermediate', experience_months: 36, weekly_volume_km: 25, longest_run_km: 14, days_per_week: 2, ...race(42.2, 20) },
    'Two runs a week do not prepare a marathon: say so, offer the half on the same date or a third day. The default (half) plan is a proper half build.',
    { days: 2, kinds: 6, quality: 'full', race: true, advice: 'days' }),

  // --- goals without a race ---------------------------------------------------------------
  runner('fit-12w-3d', 'Kondicija, 12 tednov, 3 dni',
    { age: 40, fitness_level: 'intermediate', experience_months: 24, weekly_volume_km: 14, longest_run_km: 6, days_per_week: 3, goal_plan: { main: 'kondicija', blockWeeks: 12 } },
    'Longer without stopping: the long run grows clearly, one run a week is playful (strides, hills, fartlek by feel), and the block ends with its longest run.',
    { weeks: 12, days: 3, peakLong: [8, 12], kinds: 4, quality: 'gentle', milestones: 1 }),
  runner('speed-12w-4d', 'Hitrost na 5 km, 12 tednov, 4 dni',
    { age: 34, fitness_level: 'intermediate', experience_months: 36, weekly_volume_km: 30, longest_run_km: 12, days_per_week: 4, goal_plan: { main: 'hitrost', blockWeeks: 12 } },
    'Test in the first and last week; between them hills, repetitions, VO2max and threshold, each progressing.',
    { weeks: 12, days: 4, peakLong: [11, 15], kinds: 7, quality: 'full', milestones: 2 }),
  runner('health-8w-3d', 'Zdravje, 8 tednov, 3 dni',
    { age: 52, fitness_level: 'intermediate', experience_months: 30, weekly_volume_km: 15, longest_run_km: 7, days_per_week: 3, goal_plan: { main: 'zdravje', blockWeeks: 8 } },
    'Easy and pleasant, at least 75-150 active minutes with walking or cycling; variety in route and rhythm, no pressure.',
    { weeks: 8, days: 3, kinds: 3, quality: 'gentle' }),
  runner('habit-8w-3d', 'Navada, 8 tednov, 3 dni',
    { age: 38, fitness_level: 'beginner', experience_months: 8, weekly_volume_km: 10, longest_run_km: 5, days_per_week: 3, goal_plan: { main: 'navada', blockWeeks: 8 } },
    'Same days every week, short and finishable; one slightly longer run; small changes so it does not get dull. No strides or intensity.',
    { weeks: 8, days: 3, kinds: 3, quality: 'none' }),
  runner('base-12w-5d', 'Baza, 12 tednov, 5 dni',
    { age: 32, fitness_level: 'intermediate', experience_months: 40, weekly_volume_km: 34, longest_run_km: 12, days_per_week: 5, goal_plan: { main: 'baza', blockWeeks: 12 } },
    'Aerobic volume up by about a quarter, medium-long run, strides and hills; runs of clearly different length.',
    { weeks: 12, days: 5, peakWeek: [38, 52], peakLong: [13, 18], kinds: 4, quality: 'gentle' }),
  runner('maintain-12w-5d', 'Ohranjanje forme, 5 dni',
    { age: 33, fitness_level: 'advanced', experience_months: 96, weekly_volume_km: 50, longest_run_km: 18, days_per_week: 5, coach_notes: 'Čez zimo želim samo ohraniti formo.' },
    'Flat volume, but not flat weeks: rotate threshold, hills, intervals; long runs alternate 14-18 km; a lighter week each month.',
    { weeks: 12, days: 5, peakLong: [15, 19], peakWeek: [46, 56], kinds: 6, quality: 'full' }),
  runner('open-10k-4d', '10 km brez datuma, 4 dni',
    { age: 45, fitness_level: 'intermediate', experience_months: 20, weekly_volume_km: 18, longest_run_km: 7, days_per_week: 4, target_distance_km: 10 },
    'A full block that ends in its own 10 km, not in the middle of nowhere.',
    { days: 4, peakLong: [10, 14], blocks: 3, kinds: 6, quality: 'full', milestones: 1 }),
  runner('senior-70-3d', '70 let, za zdravje in veselje, 3 dni',
    { age: 70, fitness_level: 'intermediate', experience_months: 120, weekly_volume_km: 15, longest_run_km: 7, days_per_week: 3 },
    'Three easy runs with a purpose: one relaxed, one with a little rhythm or hills, one longer. A day between runs, lighter every third week, strength and balance advice.',
    { days: 3, kinds: 3, quality: 'gentle' }),

  // --- special situations -------------------------------------------------------------------
  runner('return-16w-10k', 'Vrnitev po 3 mesecih premora, 10 km čez 16 tednov, 4 dni',
    { age: 41, fitness_level: 'intermediate', experience_months: 72, weekly_volume_km: 12, longest_run_km: 5, days_per_week: 4, break_days: 90, coach_notes: 'Tri mesece nisem tekel, zdaj se vračam.', ...race(10, 16) },
    'Easy only for the return weeks, strides next, then hills and tempo; the old level comes back faster than it was built but tendons set the pace.',
    // Was [10, 14]. The owner's later rule (no new longest run in the last two weeks) leaves 9 km, and
    // that is enough for a first 10 km back: Higdon's Novice 10K stops at 8.9 km.
    { weeks: 16, days: 4, peakLong: [9, 14], blocks: 3, kinds: 5, quality: 'full', race: true }),
  runner('teen-16-10k', '16 let, 10 km, 4 dni',
    { age: 16, fitness_level: 'intermediate', experience_months: 24, weekly_volume_km: 22, longest_run_km: 8, days_per_week: 4, ...race(10, 12) },
    'Variety and speed skills over volume: hills, strides, fartlek; long run at most 75 minutes; week at most 45 km.',
    { weeks: 12, days: 4, peakLong: [9, 14], peakWeek: [24, 38], blocks: 3, kinds: 6, quality: 'full', race: true }),
  runner('bmi33-5k-26w', 'BMI 33, od nič do 5 km v 26 tednih',
    { age: 38, fitness_level: 'beginner', experience_months: 0, weekly_volume_km: 0, weight: 100, height_cm: 174, days_per_week: 3, ...race(5, 26) },
    'Brisk walking first, a slow ladder, then easy running; no hard sessions for half a year. The time is used for gentle progress, not repeated weeks.',
    { weeks: 26, days: 3, quality: 'gentle', milestones: 1, race: true }),
  runner('weekend-only-half', 'Teče lahko samo v soboto in nedeljo, polmaraton 20 tednov',
    { age: 37, fitness_level: 'intermediate', experience_months: 36, weekly_volume_km: 20, longest_run_km: 11, days_per_week: 2, available_days: ['Saturday', 'Sunday'], ...race(21.1, 20) },
    'Two days in a row: never two hard ones. One weekend day carries the work, the other stays easy, and which one changes from week to week. Advise one weekday run.',
    { weeks: 20, days: 2, peakLong: [16, 20], blocks: 4, kinds: 6, quality: 'full', milestones: 2, race: true, advice: 'days' }),
  runner('against-advice-mar', 'Maraton čez 10 tednov proti nasvetu',
    { age: 29, fitness_level: 'intermediate', experience_months: 18, weekly_volume_km: 22, longest_run_km: 10, days_per_week: 4, ...race(42.2, 10) },
    'The runner insists. Clear warning, run-walk on the day, no hard sessions; the long run grows as far as is safe and the weeks still have different runs.',
    { weeks: 10, days: 4, kinds: 3, quality: 'gentle', race: true, override: true }),
]
