/** VH-02: mẫu thử chỉ tồn tại đến hạn, không tồn tại lại sau khi mất điện. */
export function patternIsActive(deadline: number | null, now: number): boolean {
  return deadline !== null && Number.isFinite(deadline) && Number.isFinite(now) && now < deadline;
}
