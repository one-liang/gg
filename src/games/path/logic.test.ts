import { describe, expect, it } from 'vitest'
import { createRng } from '../../core/rng'
import {
  classifyMove,
  findHint,
  generateFromSpec,
  generatePuzzle,
  isAdjacent,
  isSolved,
  isValidPath,
  MAX_OBSTACLES,
  neighborsOf,
  solveScore,
  stageSpec,
  stepFrom,
  stepsToward,
  timeLimitMs,
  type Puzzle,
} from './logic'

/** 檢查一題是否自洽：解答從起點出發、每步相鄰、不重複、走完所有空格。 */
function expectSolvable(p: Puzzle) {
  const openCells = p.blocked.filter((b) => !b).length
  expect(p.open).toBe(openCells)
  expect(p.solution[0]).toBe(p.start)
  expect(p.solution).toHaveLength(openCells)
  expect(new Set(p.solution).size).toBe(openCells)
  expect(isValidPath(p, p.solution)).toBe(true)
  expect(isSolved(p, p.solution)).toBe(true)
}

/** 4×4、沒有障礙，起點在左上角的固定題目。 */
function openBoard(): Puzzle {
  const solution = [0, 1, 2, 3, 7, 6, 5, 4, 8, 9, 10, 11, 15, 14, 13, 12]
  return { cols: 4, rows: 4, blocked: new Array(16).fill(false), start: 0, solution, open: 16 }
}

describe('stageSpec', () => {
  it('前五關盤面逐步變大、障礙逐步增加', () => {
    expect([1, 2, 3, 4, 5].map(stageSpec)).toEqual([
      { cols: 4, rows: 4, obstacles: 0 },
      { cols: 5, rows: 5, obstacles: 1 },
      { cols: 5, rows: 6, obstacles: 2 },
      { cols: 6, rows: 6, obstacles: 3 },
      { cols: 6, rows: 7, obstacles: 4 },
    ])
  })

  it('之後盤面固定在 6×7，障礙不超過上限', () => {
    let previous = stageSpec(5).obstacles
    for (let s = 6; s <= 30; s++) {
      const spec = stageSpec(s)
      expect(spec.cols).toBe(6)
      expect(spec.rows).toBe(7)
      expect(spec.obstacles).toBeGreaterThanOrEqual(previous)
      expect(spec.obstacles).toBeLessThanOrEqual(MAX_OBSTACLES)
      previous = spec.obstacles
    }
    expect(stageSpec(30).obstacles).toBe(MAX_OBSTACLES)
  })

  it('不合理的關卡數當成第 1 關', () => {
    expect(stageSpec(0)).toEqual(stageSpec(1))
    expect(stageSpec(-3)).toEqual(stageSpec(1))
  })
})

describe('generatePuzzle', () => {
  it('每一關生成的題目都解得開，盤面與障礙數符合該關規格', () => {
    for (let stage = 1; stage <= 10; stage++) {
      const spec = stageSpec(stage)
      for (let s = 0; s < 40; s++) {
        const p = generatePuzzle(stage, createRng(`seed-${s}`).fork(String(stage)))
        expect(p.cols).toBe(spec.cols)
        expect(p.rows).toBe(spec.rows)
        expect(p.blocked).toHaveLength(spec.cols * spec.rows)
        expect(p.blocked.filter(Boolean)).toHaveLength(spec.obstacles)
        expect(p.blocked[p.start]).toBe(false)
        expectSolvable(p)
      }
    }
  })

  it('同一個種子永遠得到同一題，不同種子通常不同', () => {
    for (const stage of [1, 3, 5, 8]) {
      const a = generatePuzzle(stage, createRng('4F2A-91C0/level/1'))
      const b = generatePuzzle(stage, createRng('4F2A-91C0/level/1'))
      expect(b).toEqual(a)
    }
    const shapes = new Set(
      Array.from({ length: 20 }, (_, s) => {
        const p = generatePuzzle(5, createRng(`other-${s}`))
        return `${p.start}|${p.blocked.map(Number).join('')}`
      }),
    )
    expect(shapes.size).toBeGreaterThan(15)
  })

  it('障礙彼此不相鄰，也不放在角落', () => {
    for (let s = 0; s < 30; s++) {
      const p = generatePuzzle(8, createRng(`spread-${s}`))
      const corners = [0, p.cols - 1, (p.rows - 1) * p.cols, p.rows * p.cols - 1]
      p.blocked.forEach((b, i) => {
        if (!b) return
        expect(corners).not.toContain(i)
        for (const n of neighborsOf(p.cols, p.rows, i)) expect(p.blocked[n]).toBe(false)
      })
    }
  })

  it('任何規格都一定給出解得開的題目（必要時用保底題）', () => {
    for (const spec of [
      { cols: 3, rows: 3, obstacles: 0 },
      { cols: 2, rows: 2, obstacles: 0 },
      { cols: 6, rows: 7, obstacles: 6 },
      // 這麼小的盤面擺不下 3 個互不相鄰的障礙，會用到保底題
      { cols: 3, rows: 3, obstacles: 3 },
    ]) {
      const p = generateFromSpec(spec, createRng(`spec-${spec.cols}x${spec.rows}-${spec.obstacles}`))
      expect(p.blocked.filter(Boolean)).toHaveLength(spec.obstacles)
      expectSolvable(p)
    }
  })
})

describe('格子工具', () => {
  it('neighborsOf 只回傳盤面內上下左右的格子', () => {
    expect(neighborsOf(4, 4, 0).sort((a, b) => a - b)).toEqual([1, 4])
    expect(neighborsOf(4, 4, 5).sort((a, b) => a - b)).toEqual([1, 4, 6, 9])
    expect(neighborsOf(4, 4, 15).sort((a, b) => a - b)).toEqual([11, 14])
  })

  it('isAdjacent 不會把換行的兩格當成相鄰', () => {
    expect(isAdjacent(4, 0, 1)).toBe(true)
    expect(isAdjacent(4, 0, 4)).toBe(true)
    expect(isAdjacent(4, 3, 4)).toBe(false)
    expect(isAdjacent(4, 0, 5)).toBe(false)
  })

  it('stepFrom 依方向走一格，出界回傳 null', () => {
    expect(stepFrom(4, 4, 5, 'up')).toBe(1)
    expect(stepFrom(4, 4, 5, 'down')).toBe(9)
    expect(stepFrom(4, 4, 5, 'left')).toBe(4)
    expect(stepFrom(4, 4, 5, 'right')).toBe(6)
    expect(stepFrom(4, 4, 0, 'up')).toBeNull()
    expect(stepFrom(4, 4, 3, 'right')).toBeNull()
  })

  it('stepsToward 先走差距大的方向', () => {
    expect(stepsToward(4, 0, 2)).toEqual([1])
    expect(stepsToward(4, 0, 9)).toEqual([4, 1])
    expect(stepsToward(4, 0, 5)).toEqual([1, 4])
  })
})

describe('classifyMove', () => {
  const p = openBoard()

  it('相鄰的空格可以往前走', () => {
    expect(classifyMove(p, [0], 1)).toBe('extend')
    expect(classifyMove(p, [0], 4)).toBe('extend')
  })

  it('走回上一格是退一步', () => {
    expect(classifyMove(p, [0, 1, 5], 1)).toBe('retract')
  })

  it('不相鄰、走過的格子、障礙、出界都不能走', () => {
    expect(classifyMove(p, [0], 5)).toBe('invalid')
    expect(classifyMove(p, [0, 1, 5, 4], 0)).toBe('invalid')
    expect(classifyMove(p, [0], 16)).toBe('invalid')
    expect(classifyMove(p, [0], -1)).toBe('invalid')
    expect(classifyMove(p, [], 0)).toBe('invalid')
    const blocked = p.blocked.slice()
    blocked[1] = true
    expect(classifyMove({ ...p, blocked }, [0], 1)).toBe('invalid')
  })

  it('只剩起點時沒有上一格可退', () => {
    expect(classifyMove(p, [0], 0)).toBe('invalid')
  })
})

describe('isSolved', () => {
  it('走完所有空格才算解開', () => {
    const p = openBoard()
    expect(isSolved(p, p.solution)).toBe(true)
    expect(isSolved(p, p.solution.slice(0, 15))).toBe(false)
  })

  it('任何一條合法的走法都算，不必和內建解答相同', () => {
    const p = openBoard()
    const other = [0, 4, 8, 12, 13, 9, 5, 1, 2, 6, 10, 14, 15, 11, 7, 3]
    expect(isSolved(p, other)).toBe(true)
  })

  it('跳格或重複的線不算', () => {
    const p = openBoard()
    expect(isValidPath(p, [0, 2])).toBe(false)
    expect(isValidPath(p, [0, 1, 0])).toBe(false)
    expect(isValidPath(p, [1, 2])).toBe(false)
  })
})

describe('findHint', () => {
  it('剛開始時給出內建解答的前 3 步', () => {
    const p = openBoard()
    expect(findHint(p, [0])).toEqual({ keep: 1, steps: [1, 2, 3] })
  })

  it('線還解得開時不退回，從線尾接下去', () => {
    const p = openBoard()
    // 和內建解答不同，但還走得完
    const path = [0, 4, 8, 12]
    const hint = findHint(p, path)
    expect(hint.keep).toBe(4)
    expect(hint.steps).toHaveLength(3)
    expect(isValidPath(p, [...path, ...hint.steps])).toBe(true)
  })

  it('走進死路時退回到最長還解得開的位置', () => {
    const p = openBoard()
    //  0  1  2  3
    //  4  5  6  7
    //  8  9 10 11
    // 12 13 14 15
    // 走到 8 時卡住，11、14、15 沒走到。退回到 9（前 10 格）還能接 8→12→13→14→15→11；
    // 再多保留 13 就不行了，所以最長能保留 10 格。
    const path = [0, 4, 5, 1, 2, 3, 7, 6, 10, 9, 13, 12, 8]
    const hint = findHint(p, path)
    expect(hint.keep).toBe(10)
    expect(hint.steps).toHaveLength(3)
    expect(isValidPath(p, [...path.slice(0, hint.keep), ...hint.steps])).toBe(true)
  })

  it('生成的題目隨便亂走後，提示一定接得上', () => {
    for (let s = 0; s < 30; s++) {
      const p = generatePuzzle(5, createRng(`hint-${s}`))
      const rng = createRng(`walk-${s}`)
      const path = [p.start]
      for (;;) {
        const options = neighborsOf(p.cols, p.rows, path[path.length - 1]!).filter(
          (x) => classifyMove(p, path, x) === 'extend',
        )
        if (!options.length) break
        path.push(rng.pick(options))
      }
      const hint = findHint(p, path)
      expect(hint.keep).toBeGreaterThanOrEqual(1)
      expect(hint.keep).toBeLessThanOrEqual(path.length)
      const next = [...path.slice(0, hint.keep), ...hint.steps]
      expect(isValidPath(p, next)).toBe(true)
      if (hint.keep < p.open) expect(hint.steps.length).toBeGreaterThan(0)
    }
  })

  it('已經解開時沒有下一步', () => {
    const p = openBoard()
    expect(findHint(p, p.solution).steps).toEqual([])
  })
})

describe('計時與計分', () => {
  it('4×4 一題 30 秒，格子越多時間越多', () => {
    expect(timeLimitMs(1, 16)).toBe(30_000)
    expect(timeLimitMs(2, 24)).toBeGreaterThan(timeLimitMs(1, 16))
    expect(timeLimitMs(5, 38)).toBeGreaterThan(timeLimitMs(4, 33))
  })

  it('第 6 關起同樣格數的時間逐關縮短，但不少於 75%', () => {
    expect(timeLimitMs(6, 38)).toBeLessThan(timeLimitMs(5, 38))
    expect(timeLimitMs(7, 38)).toBeLessThan(timeLimitMs(6, 38))
    expect(timeLimitMs(40, 38)).toBe(timeLimitMs(11, 38))
    expect(timeLimitMs(40, 38)).toBeGreaterThanOrEqual(0.75 * timeLimitMs(5, 38) - 1000)
  })

  it('「多一點時間」每層加 10 秒', () => {
    expect(timeLimitMs(1, 16, 1)).toBe(40_000)
    expect(timeLimitMs(3, 28, 3) - timeLimitMs(3, 28)).toBe(30_000)
  })

  it('分數 = 50 + 每格 5 分 + 每剩 1 秒 3 分', () => {
    expect(solveScore(16, 0)).toBe(130)
    expect(solveScore(16, 12.9)).toBe(130 + 36)
    expect(solveScore(38, -2)).toBe(50 + 190)
  })
})
