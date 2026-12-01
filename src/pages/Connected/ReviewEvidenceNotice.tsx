export function ReviewEvidenceNotice({ position, label = `Archivo ${position}` }: { position: number; label?: string }) {
  return <span>{label} · No se puede consultar desde el expediente institucional.</span>
}
