/**
 * 牌面圖案：48×48 網格上的實心圖形，每個圖案一個顏色。
 * 顏色和翻牌配對的藍色（--g）放在一起協調，在白色牌面上對比都至少 3:1；
 * 同色的圖案輪廓差很多，所以只看形狀也分得出來。
 */
import type { Face } from './logic'

const RUBY = '#dc3b5d'
const VIOLET = '#6e56cf'
const AMBER = '#c27c00'
const ORANGE = '#e5590e'
const BLUE = '#3e63dd'
const SKY = '#0588a6'
const GREEN = '#2b9a66'
const TEAL = '#0a8a7a'
const PINK = '#cf3897'

export interface SymbolPart {
  d: string
  /** main：用圖案色填滿；line／dot：用牌面底色畫細節線或圓點；ray：用圖案色畫粗線。 */
  kind: 'main' | 'line' | 'dot' | 'ray'
  /** 多邊形用同色描邊把尖角修圓。 */
  soft?: boolean
  evenodd?: boolean
}

export interface SymbolDef {
  color: string
  parts: SymbolPart[]
}

export const SYMBOLS: Record<Face, SymbolDef> = {
  heart: {
    color: RUBY,
    parts: [{ d: 'M24 39s-15.5-9.4-15.5-20.9A8.8 8.8 0 0 1 24 13.3a8.8 8.8 0 0 1 15.5 4.8C39.5 29.6 24 39 24 39z', kind: 'main' }],
  },
  star: {
    color: AMBER,
    parts: [
      {
        d: 'M24 6 28.7 19.03 42.55 19.47 31.61 27.97 35.46 41.28 24 33.5 12.54 41.28 16.39 27.97 5.45 19.47 19.3 19.03z',
        kind: 'main',
        soft: true,
      },
    ],
  },
  moon: {
    color: VIOLET,
    parts: [{ d: 'M21.37 8.2A17 17 0 1 0 40.8 27.63A14 14 0 0 1 21.37 8.2z', kind: 'main' }],
  },
  sun: {
    color: ORANGE,
    parts: [
      { d: 'M24 15a9 9 0 1 1 0 18a9 9 0 1 1 0-18z', kind: 'main' },
      {
        d: 'M37.5 24H43M33.55 33.55l3.89 3.89M24 37.5V43M14.45 33.55l-3.89 3.89M10.5 24H5M14.45 14.45l-3.89-3.89M24 10.5V5M33.55 14.45l3.89-3.89',
        kind: 'ray',
      },
    ],
  },
  bolt: {
    color: AMBER,
    parts: [{ d: 'M27.5 5 11 27.5h12L19.5 43 37.5 19.5H25.5z', kind: 'main', soft: true }],
  },
  drop: {
    color: BLUE,
    parts: [
      { d: 'M24 6S11 20.5 11 30a13 13 0 0 0 26 0C37 20.5 24 6 24 6z', kind: 'main' },
      { d: 'M17.5 30.5a6.5 6.5 0 0 0 4.5 5.8', kind: 'line' },
    ],
  },
  leaf: {
    color: GREEN,
    parts: [
      { d: 'M39 9C21.5 9 9 18.5 9 31.5c0 3.5 1.5 7.5 1.5 7.5s4 1.5 7.5 1.5C31 40.5 39 27.5 39 9z', kind: 'main' },
      { d: 'M12.5 35.5 30 18', kind: 'line' },
    ],
  },
  flower: {
    color: PINK,
    parts: [
      {
        d: 'M24 7a8 8 0 1 1 0 16a8 8 0 1 1 0-16zM33 16a8 8 0 1 1 0 16a8 8 0 1 1 0-16zM24 25a8 8 0 1 1 0 16a8 8 0 1 1 0-16zM15 16a8 8 0 1 1 0 16a8 8 0 1 1 0-16zM24 17a7 7 0 1 1 0 14a7 7 0 1 1 0-14z',
        kind: 'main',
      },
      { d: 'M24 20.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 1 1 0-7z', kind: 'dot' },
    ],
  },
  crown: {
    color: VIOLET,
    parts: [
      { d: 'M8 33 6 14l10.5 8L24 10l7.5 12L42 14l-2 19z', kind: 'main', soft: true },
      { d: 'M10 36.5h28v4H10z', kind: 'main', soft: true },
    ],
  },
  cloud: {
    color: SKY,
    parts: [{ d: 'M14.5 37a8.5 8.5 0 0 1-.9-16.95A11 11 0 0 1 34.6 18.3 9.4 9.4 0 0 1 34 37z', kind: 'main', soft: true }],
  },
  triangle: {
    color: TEAL,
    parts: [{ d: 'M24 7.5 41 37H7z', kind: 'main', soft: true }],
  },
  square: {
    color: BLUE,
    parts: [{ d: 'M15 10h18a5 5 0 0 1 5 5v18a5 5 0 0 1-5 5H15a5 5 0 0 1-5-5V15a5 5 0 0 1 5-5z', kind: 'main' }],
  },
  diamond: {
    color: RUBY,
    parts: [{ d: 'M24 5.5 40 24 24 42.5 8 24z', kind: 'main', soft: true }],
  },
  ring: {
    color: TEAL,
    parts: [
      {
        d: 'M24 7a17 17 0 1 0 0 34a17 17 0 1 0 0-34zM24 16.5a7.5 7.5 0 1 1 0 15a7.5 7.5 0 1 1 0-15z',
        kind: 'main',
        evenodd: true,
      },
    ],
  },
  plus: {
    color: GREEN,
    parts: [{ d: 'M19 8h10v11h11v10H29v11H19V29H8V19h11z', kind: 'main', soft: true }],
  },
}
