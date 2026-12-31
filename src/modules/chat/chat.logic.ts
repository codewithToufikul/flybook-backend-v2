export function directKey(a: string, b: string): string {
  return [a, b].sort().join(":");
}
export function canMessage(blockedEitherWay: boolean): boolean {
  return !blockedEitherWay;
}
