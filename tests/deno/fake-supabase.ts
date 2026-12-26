/**
 * An in-memory stand-in for supabase-js, enough for the Edge Function
 * handlers: auth.getUser, auth.admin.deleteUser and a query builder with the
 * filters they use. tests/deno/import_map.json maps the esm.sh import here.
 */
// deno-lint-ignore-file no-explicit-any

type Row = Record<string, any>

export const state: { tables: Record<string, Row[]>; users: Record<string, any>; nextId: number } = {
  tables: {},
  users: {},
  nextId: 1,
}

export function reset(tables: Record<string, Row[]> = {}, users: Record<string, any> = {}) {
  state.tables = structuredClone(tables)
  state.users = users
  state.nextId = 1
}

class Query {
  table: string
  filters: Array<(r: Row) => boolean> = []
  op: 'select' | 'insert' | 'update' | 'delete' = 'select'
  payload: any = null
  head = false
  wantSingle: 'single' | 'maybe' | null = null
  returning = false

  constructor(table: string) {
    this.table = table
    state.tables[table] ??= []
  }
  select(_cols?: string, opts?: { count?: string; head?: boolean }) {
    if (this.op === 'select') this.head = Boolean(opts?.head)
    else this.returning = true
    return this
  }
  insert(payload: any) { this.op = 'insert'; this.payload = payload; return this }
  update(payload: any) { this.op = 'update'; this.payload = payload; return this }
  delete() { this.op = 'delete'; return this }
  upsert(payload: any) { this.op = 'insert'; this.payload = payload; return this }
  eq(c: string, v: any) { this.filters.push((r) => r[c] === v); return this }
  neq(c: string, v: any) { this.filters.push((r) => r[c] !== v); return this }
  gt(c: string, v: any) { this.filters.push((r) => r[c] > v); return this }
  gte(c: string, v: any) { this.filters.push((r) => String(r[c]) >= String(v)); return this }
  lt(c: string, v: any) { this.filters.push((r) => r[c] < v); return this }
  order() { return this }
  limit() { return this }
  single() { this.wantSingle = 'single'; return this.run() }
  maybeSingle() { this.wantSingle = 'maybe'; return this.run() }
  then(resolve: (v: any) => void, reject?: (e: any) => void) { return this.run().then(resolve, reject) }

  run(): Promise<any> {
    const rows = state.tables[this.table]
    const match = (r: Row) => this.filters.every((f) => f(r))
    let data: any = null
    let error: any = null
    if (this.op === 'insert') {
      const list: Row[] = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((p: Row) => ({
        id: p.id ?? `id-${state.nextId++}`,
        created_at: p.created_at ?? new Date().toISOString(),
        billable: true,
        ...p,
      }))
      if (this.table === 'weekly_reviews') {
        for (const r of list) {
          if (rows.some((x) => x.user_id === r.user_id && x.week_start === r.week_start)) {
            return Promise.resolve({ data: null, error: { code: '23505', message: 'duplicate key' } })
          }
        }
      }
      rows.push(...list)
      data = list
    } else if (this.op === 'update') {
      data = rows.filter(match)
      for (const r of data) Object.assign(r, this.payload)
    } else if (this.op === 'delete') {
      data = rows.filter(match)
      state.tables[this.table] = rows.filter((r) => !match(r))
    } else {
      data = rows.filter(match)
    }
    const count = Array.isArray(data) ? data.length : 0
    if (this.wantSingle) {
      const one = Array.isArray(data) ? data[0] ?? null : data
      if (this.wantSingle === 'single' && !one) error = { message: 'no rows' }
      data = one
    }
    if (this.head) data = null
    return Promise.resolve({ data, error, count })
  }
}

/** Database functions, as migration_v15.sql defines them. */
const RPC: Record<string, (a: any) => any> = {
  reserve_ai_spend: ({ p_day, p_micros, p_cap }) => {
    const rows = (state.tables.ai_spend ??= [])
    const row = rows.find((r) => r.day === p_day)
    if ((row?.micros ?? 0) + p_micros > p_cap) return false
    if (row) row.micros += p_micros
    else rows.push({ day: p_day, micros: p_micros })
    return true
  },
  settle_ai_spend: ({ p_day, p_reserved, p_actual }) => {
    const row = state.tables.ai_spend.find((r) => r.day === p_day)!
    row.micros = Math.max(0, row.micros - p_reserved + p_actual)
  },
}

export function createClient(_url: string, _key: string, _opts?: any) {
  return {
    rpc: (name: string, args: any) => Promise.resolve({ data: RPC[name](args), error: null }),
    from: (table: string) => new Query(table),
    auth: {
      getUser: (token: string) =>
        Promise.resolve(state.users[token] ? { data: { user: state.users[token] }, error: null } : { data: { user: null }, error: { message: 'bad jwt' } }),
      signInWithPassword: () => Promise.resolve({ data: null, error: { message: 'no' } }),
      signOut: () => Promise.resolve({ error: null }),
      admin: {
        deleteUser: (id: string) => {
          for (const t of Object.keys(state.tables)) {
            state.tables[t] = state.tables[t].filter((r) => r.user_id !== id && !(t === 'users' && r.id === id))
          }
          return Promise.resolve({ error: null })
        },
      },
    },
  }
}
