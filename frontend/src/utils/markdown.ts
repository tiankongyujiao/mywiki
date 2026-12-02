/**
 * 把 Markdown 源码压成纯文本摘要，供列表页展示。
 * 只做展示层去噪，不参与存储和渲染。
 */
export function toPlainExcerpt(md: string | null | undefined, max = 80): string {
  if (!md) return ''
  const text = md
    .replace(/```[\s\S]*?```/g, ' ') // 代码块整体去掉
    .replace(/`([^`]*)`/g, '$1') // 行内代码保留内容
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1') // 图片保留 alt
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // 链接保留文字
    .replace(/^#{1,6}\s+/gm, '') // 标题标记
    .replace(/^>\s?/gm, '') // 引用标记
    .replace(/^\s*[-*+]\s+/gm, '') // 无序列表标记
    .replace(/^\s*\d+\.\s+/gm, '') // 有序列表标记
    .replace(/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/gm, ' ') // 表格分隔行
    .replace(/\|/g, ' ') // 表格竖线
    .replace(/[*_~]/g, '') // 强调标记
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > max ? `${text.slice(0, max)}…` : text
}
