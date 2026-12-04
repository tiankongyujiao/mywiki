export interface TocItem {
  text: string
  level: 2 | 3
  // 目录组件只展示 text/level；element 由详情页用于滚动定位
  element: HTMLElement
}
