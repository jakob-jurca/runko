/** The training_plans rows a built plan is stored as (core/plan.js createInitialPlan). */
export const hydrateFree = (skeleton, merged) => merged.weeks.map(({ week_number, ...w }) => ({
  week_number,
  plan_json: {
    ...w, vdot: skeleton.vdot, paces: skeleton.paces, total_weeks: skeleton.total_weeks,
    target_distance_km: skeleton.target_distance_km, goal_assessment: skeleton.goal_assessment,
  },
}))
