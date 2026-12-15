/** 兼容合成结束边界上 isComposing 已复位、仍由输入法处理的按键。 */
export function isImeKey(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === 229 || event.key === 'Process';
}
